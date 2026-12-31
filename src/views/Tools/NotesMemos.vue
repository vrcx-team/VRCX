<template>
    <div class="x-container x-container--auto-height">
        <div class="flex items-center gap-2 ml-2 mb-2">
            <Button variant="ghost" size="sm" class="mr-3" @click="goBack">
                <ArrowLeft />
                {{ t('nav_tooltip.tools') }}
            </Button>
            <span class="header">{{ t('view.tools.other.notes_memos') }}</span>
        </div>

        <div v-if="errors.length" class="mb-2 shrink-0 rounded-md border p-2 text-xs">
            <div class="flex items-center justify-between">
                <span class="font-bold">{{ t('view.tools.notes_memos.errors') }}</span>
                <Button size="sm" variant="outline" @click="errors = []">
                    {{ t('view.tools.notes_memos.clear_errors') }}
                </Button>
            </div>
            <pre class="max-h-32 overflow-y-auto whitespace-pre-wrap" v-text="errors.join('\n')"></pre>
        </div>

        <DataTableLayout
            class="min-w-0 w-full"
            :table="table"
            :loading="isLoading"
            auto-height
            :page-sizes="pageSizes"
            :total-items="filteredRows.length"
            :on-page-size-change="handlePageSizeChange">
            <template #toolbar>
                <div class="flex flex-wrap items-center gap-2">
                    <Select v-model="statusFilter">
                        <SelectTrigger size="sm" class="w-37.5">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem v-for="status in statusFilters" :key="status" :value="status">
                                {{ t(`view.tools.notes_memos.filter.${status}`) }}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                    <InputGroupSearch
                        size="sm"
                        v-model="searchText"
                        :placeholder="t('view.tools.notes_memos.search_placeholder')"
                        class="w-[250px]" />

                    <div class="ml-auto flex items-center gap-2">
                        <template v-if="isCopying">
                            <Spinner />
                            <span class="text-xs">{{ t('view.tools.notes_memos.progress', progress) }}</span>
                            <Button size="sm" variant="outline" @click="cancelCopy">
                                {{ t('view.tools.notes_memos.cancel') }}
                            </Button>
                        </template>
                        <template v-else>
                            <Button
                                size="sm"
                                variant="outline"
                                :disabled="isSyncing || !rowsToNote.length"
                                @click="copyMemosToNotes">
                                {{ t('view.tools.notes_memos.copy_memos_to_notes', { count: rowsToNote.length }) }}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                :disabled="isSyncing || !rowsToMemo.length"
                                @click="copyNotesToMemos">
                                {{ t('view.tools.notes_memos.copy_notes_to_memos', { count: rowsToMemo.length }) }}
                            </Button>
                        </template>
                        <TooltipWrapper side="bottom" :content="t('view.tools.notes_memos.refresh_tooltip')">
                            <Button
                                class="rounded-full"
                                size="icon-sm"
                                variant="ghost"
                                :disabled="isSyncing || isCopying"
                                @click="syncNotes">
                                <Spinner v-if="isSyncing" />
                                <RefreshCw v-else />
                            </Button>
                        </TooltipWrapper>
                    </div>
                </div>
            </template>
        </DataTableLayout>
    </div>
</template>

<script setup>
    import { ArrowLeft, RefreshCw } from 'lucide-vue-next';
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { computed, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { DataTableLayout } from '@/components/ui/data-table';
    import { InputGroupSearch } from '@/components/ui/input-group';
    import { Spinner } from '@/components/ui/spinner';
    import { TooltipWrapper } from '@/components/ui/tooltip';
    import { useI18n } from 'vue-i18n';
    import { useRouter } from 'vue-router';

    import { useAppearanceSettingsStore, useUserStore } from '../../stores';
    import { syncStatus, useNotesMemos } from './composables/useNotesMemos';
    import { createColumns } from './notesMemosColumns.jsx';
    import { showUserDialog } from '../../coordinators/userCoordinator';
    import { useUserDisplay } from '../../composables/useUserDisplay';
    import { useVrcxVueTable } from '../../lib/table/useVrcxVueTable';

    const { t } = useI18n();
    const router = useRouter();
    const { cachedUsers } = useUserStore();
    const { userImage } = useUserDisplay();
    const appearanceSettingsStore = useAppearanceSettingsStore();
    const pageSizes = computed(() => appearanceSettingsStore.tablePageSizes);

    const statusFilters = ['all', ...Object.values(syncStatus)];

    const {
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
    } = useNotesMemos();

    const { table, pagination } = useVrcxVueTable({
        persistKey: 'notesMemos',
        get data() {
            return filteredRows.value;
        },
        columns: createColumns({
            selectedIds,
            selectAllState,
            isSyncing,
            getUserImage: (userId) => userImage(cachedUsers.get(userId), true),
            onToggleSelected: toggleSelected,
            onToggleSelectAll: toggleSelectAll,
            onShowUser: showUserDialog,
            onSave: saveRow,
            onRevert: revertRow,
            onDraftMemoFromNote: draftMemoFromNote,
            onDraftNoteFromMemo: draftNoteFromMemo
        }),
        getRowId: (row) => row.id,
        initialSorting: [{ id: 'name', desc: false }],
        initialPagination: {
            pageIndex: 0,
            pageSize: appearanceSettingsStore.tablePageSize
        },
        tableOptions: {
            autoResetPageIndex: false
        }
    });

    watch([searchText, statusFilter], () => table.setPageIndex(0));

    function handlePageSizeChange(pageSize) {
        pagination.value = { pageIndex: 0, pageSize };
    }

    function goBack() {
        router.push({ name: 'tools' });
    }
</script>
