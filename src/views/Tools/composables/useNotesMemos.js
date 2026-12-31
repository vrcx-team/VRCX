import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { toast } from 'vue-sonner';
import { useI18n } from 'vue-i18n';

import removeConfusables from '../../../services/confusables';
import { saveUserMemo } from '../../../coordinators/memoCoordinator';
import { database } from '../../../services/database';
import { localeIncludes, replaceBioSymbols } from '../../../shared/utils';
import { useModalStore, useSearchStore, useUserStore } from '../../../stores';

export const NOTE_MAX_LENGTH = 256;
const NOTE_SAVE_DELAY_MS = 5000;

export const syncStatus = {
    different: 'different',
    noteOnly: 'note_only',
    memoOnly: 'memo_only',
    synced: 'synced'
};

/**
 * @param {string} text
 * @returns {string}
 */
export function toNoteText(text) {
    return replaceBioSymbols(text.replace(/[\r\n]+/g, ' '))
        .trim()
        .slice(0, NOTE_MAX_LENGTH)
        .trim();
}

/**
 * @param {object} row
 * @returns {boolean}
 */
export function hasUnsavedEdits(row) {
    return row.draftNote !== row.note || row.draftMemo !== row.memo;
}

function getSyncStatus({ note, memo }) {
    if (!memo) return syncStatus.noteOnly;
    if (!note) return syncStatus.memoOnly;
    return toNoteText(note) === toNoteText(memo) ? syncStatus.synced : syncStatus.different;
}

function isSynced(row) {
    return getSyncStatus(row) === syncStatus.synced;
}

function canCopyToNote(row) {
    return Boolean(toNoteText(row.memo)) && !isSynced(row);
}

function canCopyToMemo(row) {
    return Boolean(row.note.trim()) && !isSynced(row);
}

function isEditing(row) {
    return row.isSaving || hasUnsavedEdits(row);
}

function setSavedNote(row, note) {
    row.note = note;
    row.draftNote = note;
}

function setSavedMemo(row, memo) {
    row.memo = memo;
    row.draftMemo = memo;
}

export function useNotesMemos() {
    const { t } = useI18n();
    const modalStore = useModalStore();
    const userStore = useUserStore();
    const { userDialog } = storeToRefs(userStore);
    const { stringComparer } = storeToRefs(useSearchStore());

    const rows = ref([]);
    const searchText = ref('');
    const statusFilter = ref('all');
    const selectedIds = ref(new Set());
    const errors = ref([]);

    const isLoading = ref(false);
    const isSyncing = ref(false);
    const isCopying = ref(false);
    const progress = ref({ current: 0, total: 0 });

    let isActive = false;
    let isCancelled = false;
    let skipDelay = null;

    const filteredRows = computed(() => {
        const query = searchText.value.trim();
        return rows.value.filter((row) => {
            if (statusFilter.value !== 'all' && getSyncStatus(row) !== statusFilter.value) {
                return false;
            }
            return (
                !query ||
                [row.name, row.searchName, row.note, row.memo].some((text) =>
                    localeIncludes(text, query, stringComparer.value)
                )
            );
        });
    });

    const selectedRows = computed(() => filteredRows.value.filter((row) => selectedIds.value.has(row.id)));
    const rowsToNote = computed(() => selectedRows.value.filter((row) => canCopyToNote(row) && !isEditing(row)));
    const rowsToMemo = computed(() => selectedRows.value.filter((row) => canCopyToMemo(row) && !isEditing(row)));

    const selectAllState = computed(() => {
        if (!selectedRows.value.length) return false;
        return selectedRows.value.length === filteredRows.value.length || 'indeterminate';
    });

    function toggleSelected(userId) {
        if (!selectedIds.value.delete(userId)) {
            selectedIds.value.add(userId);
        }
    }

    function toggleSelectAll() {
        const isSelecting = selectAllState.value !== true;
        for (const row of filteredRows.value) {
            if (isSelecting) {
                selectedIds.value.add(row.id);
            } else {
                selectedIds.value.delete(row.id);
            }
        }
    }

    function createRow(id) {
        return reactive({
            id,
            name: id,
            searchName: '',
            note: '',
            memo: '',
            draftNote: '',
            draftMemo: '',
            isSaving: false
        });
    }

    function updateRow(row, { name, note, memo }) {
        const isNoteEdited = row.draftNote !== row.note;
        const isMemoEdited = row.draftMemo !== row.memo;
        row.name = name;
        row.searchName = removeConfusables(name);
        row.note = note;
        row.memo = memo;
        if (!isNoteEdited) row.draftNote = note;
        if (!isMemoEdited) row.draftMemo = memo;
    }

    async function loadRows() {
        const [notes, memos, memoNames] = await Promise.all([
            database.getAllUserNotes(),
            database.getAllUserMemos(),
            database.getMemoDisplayNames()
        ]);
        const notesById = new Map(notes.filter((item) => item.note).map((item) => [item.userId, item]));
        const memosById = new Map(memos.filter((item) => item.memo).map((item) => [item.userId, item.memo]));
        const rowsById = new Map(rows.value.map((row) => [row.id, row]));
        const editedIds = rows.value.filter(isEditing).map((row) => row.id);

        const userIds = new Set([...notesById.keys(), ...memosById.keys(), ...editedIds]);
        rows.value = Array.from(userIds, (id) => {
            const row = rowsById.get(id) ?? createRow(id);
            const savedName = notesById.get(id)?.displayName;
            updateRow(row, {
                name:
                    userStore.cachedUsers.get(id)?.displayName ||
                    (savedName !== id && savedName) ||
                    memoNames.get(id) ||
                    id,
                note: notesById.get(id)?.note ?? '',
                memo: memosById.get(id) ?? ''
            });
            return row;
        });
    }

    async function refreshRows() {
        isLoading.value = !rows.value.length;
        try {
            await loadRows();
        } catch (err) {
            console.error('Failed to load notes and memos', err);
        } finally {
            isLoading.value = false;
        }
    }

    async function syncNotes() {
        if (isSyncing.value || isCopying.value) return;
        isSyncing.value = true;
        try {
            const isComplete = await userStore.getLatestUserNotes({ fullSync: true });
            await refreshRows();
            if (!isComplete) {
                toast.error(t('view.tools.notes_memos.sync_failed'));
            }
        } catch (err) {
            console.error('Failed to sync notes', err);
            toast.error(t('view.tools.notes_memos.sync_failed'));
        } finally {
            isSyncing.value = false;
        }
    }

    function addError(row, err) {
        console.error(err);
        errors.value.push(`${row.name}: ${err?.message ?? err}`);
    }

    async function saveNote(row, note) {
        await userStore.saveUserNote(row.id, note, row.name);
        setSavedNote(row, userStore.state.notes.get(row.id) ?? '');
    }

    async function saveMemo(row, memo) {
        await saveUserMemo(row.id, memo);
        setSavedMemo(row, memo);
    }

    function removeEmptyRow(row) {
        if (row.note || row.memo || hasUnsavedEdits(row)) return;
        rows.value = rows.value.filter((item) => item.id !== row.id);
        selectedIds.value.delete(row.id);
    }

    async function saveRow(row) {
        if (row.isSaving || isSyncing.value) return;
        row.isSaving = true;
        try {
            if (row.draftMemo !== row.memo) {
                await saveMemo(row, row.draftMemo);
            }
            if (row.draftNote !== row.note) {
                await saveNote(row, toNoteText(row.draftNote));
            }
            removeEmptyRow(row);
        } catch (err) {
            addError(row, err);
        } finally {
            row.isSaving = false;
        }
    }

    function revertRow(row) {
        row.draftNote = row.note;
        row.draftMemo = row.memo;
        removeEmptyRow(row);
    }

    function draftMemoFromNote(row) {
        row.draftMemo = row.draftNote;
    }

    function draftNoteFromMemo(row) {
        row.draftNote = toNoteText(row.draftMemo);
    }

    async function confirmCopy(targets, destinationKey, extraLines = []) {
        const skippedCount = selectedRows.value.filter(isEditing).length;
        const lines = [
            t('view.tools.notes_memos.confirm_overwrite', {
                count: targets.length,
                overwrite: targets.filter((row) => row[destinationKey]).length
            }),
            ...extraLines
        ];
        if (skippedCount) {
            lines.push(t('view.tools.notes_memos.confirm_skipped_unsaved', { count: skippedCount }));
        }
        const { ok } = await modalStore.confirm({
            title: t('confirm.title'),
            description: lines.join('\n\n')
        });
        return ok && !isCopying.value && !isSyncing.value;
    }

    function waitForNextSave() {
        return new Promise((resolve) => {
            const timer = setTimeout(resolve, NOTE_SAVE_DELAY_MS);
            skipDelay = () => {
                clearTimeout(timer);
                resolve();
            };
        });
    }

    function cancelCopy() {
        isCancelled = true;
        skipDelay?.();
    }

    /**
     * @param {object[]} targets
     * @param {object} options
     * @param {(row: object) => boolean} options.canCopy
     * @param {(row: object) => Promise<void>} options.copy
     * @param {() => Promise<void>} [options.wait]
     */
    async function runCopy(targets, { canCopy, copy, wait }) {
        isCopying.value = true;
        isCancelled = false;
        errors.value = [];
        progress.value = { current: 0, total: targets.length };
        let copiedCount = 0;

        for (const [index, row] of targets.entries()) {
            if (isCancelled) break;
            progress.value.current = index + 1;
            // the row may have been edited since the copy started
            if (!canCopy(row) || isEditing(row)) continue;

            row.isSaving = true;
            try {
                await copy(row);
                selectedIds.value.delete(row.id);
                copiedCount++;
            } catch (err) {
                addError(row, err);
                if (err?.status === 401 || err?.status === 429) break;
            } finally {
                row.isSaving = false;
            }
            if (wait && !isCancelled && index < targets.length - 1) {
                await wait();
            }
        }

        isCopying.value = false;
        if (copiedCount) {
            toast.success(t('view.tools.notes_memos.copy_complete', { count: copiedCount }));
        }
    }

    async function copyMemosToNotes() {
        const targets = [...rowsToNote.value];
        if (await confirmCopy(targets, 'note', [t('view.tools.notes_memos.confirm_note_limits')])) {
            await runCopy(targets, {
                canCopy: canCopyToNote,
                copy: (row) => saveNote(row, toNoteText(row.memo)),
                wait: waitForNextSave
            });
        }
    }

    async function copyNotesToMemos() {
        const targets = [...rowsToMemo.value];
        if (await confirmCopy(targets, 'memo')) {
            await runCopy(targets, {
                canCopy: canCopyToMemo,
                copy: (row) => saveMemo(row, row.note)
            });
        }
    }

    watch(
        () => userDialog.value.visible,
        (visible) => {
            if (!visible && isActive) {
                refreshRows();
            }
        }
    );

    onMounted(syncNotes);

    onActivated(() => {
        isActive = true;
        refreshRows();
    });

    onDeactivated(() => {
        isActive = false;
    });

    onBeforeUnmount(cancelCopy);

    return {
        searchText,
        statusFilter,
        filteredRows,
        selectedIds,
        selectAllState,
        rowsToNote,
        rowsToMemo,
        errors,
        isLoading,
        isSyncing,
        isCopying,
        progress,
        toggleSelected,
        toggleSelectAll,
        syncNotes,
        saveRow,
        revertRow,
        draftMemoFromNote,
        draftNoteFromMemo,
        copyMemosToNotes,
        copyNotesToMemos,
        cancelCopy
    };
}
