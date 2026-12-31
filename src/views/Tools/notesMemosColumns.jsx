import { ArrowLeft, ArrowRight, ArrowUpDown, Save, Undo2, User } from 'lucide-vue-next';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InputGroupTextareaField } from '@/components/ui/input-group';
import { TooltipWrapper } from '@/components/ui/tooltip';
import { i18n } from '@/plugins/i18n';

import { hasUnsavedEdits, NOTE_MAX_LENGTH } from './composables/useNotesMemos';

const { t } = i18n.global;

const sortHeader =
    (label) =>
    ({ column }) => (
        <Button
            variant="ghost"
            size="sm"
            class="-ml-2 h-8 px-2"
            onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
            {label()}
            <ArrowUpDown class="ml-1 h-4 w-4" />
        </Button>
    );

const actionButton = ({ label, icon: Icon, disabled, onClick, variant = 'ghost', isHidden = false }) => (
    <TooltipWrapper side="top" content={label}>
        <Button
            size="icon-sm"
            variant={variant}
            class={['disabled:bg-transparent disabled:opacity-40', isHidden && 'invisible']}
            ariaLabel={label}
            disabled={disabled}
            onClick={onClick}
        >
            <Icon />
        </Button>
    </TooltipWrapper>
);

// fills the cell so the note and memo boxes in a row are always the same height
const textField = ({ row, field, maxlength = undefined, inputClass = '' }) => (
    <InputGroupTextareaField
        modelValue={row[field]}
        onUpdate:modelValue={(value) => {
            row[field] = value;
        }}
        maxlength={maxlength}
        autosize
        {...{ disabled: row.isSaving }}
        class="h-full! items-stretch"
        input-class={['h-auto! min-h-12 max-h-42 py-1', inputClass]}
    />
);

const labels = {
    name: () => t('view.tools.notes_memos.table.name'),
    note: () => t('view.tools.notes_memos.table.note'),
    memo: () => t('view.tools.notes_memos.table.memo')
};

export const createColumns = ({
    selectedIds,
    selectAllState,
    isSyncing,
    getUserImage,
    onToggleSelected,
    onToggleSelectAll,
    onShowUser,
    onSave,
    onRevert,
    onDraftMemoFromNote,
    onDraftNoteFromMemo
}) => [
    {
        id: 'select',
        header: () => (
            <div class="flex items-center justify-center">
                <Checkbox
                    modelValue={selectAllState.value}
                    aria-label={t('view.tools.notes_memos.table.select_all')}
                    onUpdate:modelValue={onToggleSelectAll}
                />
            </div>
        ),
        size: 45,
        enableSorting: false,
        enableResizing: false,
        cell: ({ row }) => (
            <div class="flex items-center justify-center">
                <Checkbox
                    modelValue={selectedIds.value.has(row.original.id)}
                    aria-label={row.original.name}
                    onUpdate:modelValue={() => onToggleSelected(row.original.id)}
                />
            </div>
        )
    },
    {
        id: 'name',
        accessorKey: 'name',
        header: sortHeader(labels.name),
        size: 200,
        sortFn: 'text',
        meta: { label: labels.name },
        cell: ({ row }) => (
            <div class="flex cursor-pointer items-center gap-2 min-w-0" onClick={() => onShowUser(row.original.id)}>
                <Avatar class="size-6 shrink-0 rounded-full">
                    <AvatarImage src={getUserImage(row.original.id)} class="object-cover" loading="lazy" />
                    <AvatarFallback>
                        <User class="size-3 text-muted-foreground" />
                    </AvatarFallback>
                </Avatar>
                <span class="truncate" title={row.original.name}>
                    {row.original.name}
                </span>
            </div>
        )
    },
    {
        id: 'note',
        accessorKey: 'note',
        header: sortHeader(labels.note),
        size: 260,
        sortFn: 'text',
        meta: { stretch: true, label: labels.note, tdClass: 'h-px' },
        cell: ({ row }) => (
            <div class="relative h-full">
                {textField({ row: row.original, field: 'draftNote', maxlength: NOTE_MAX_LENGTH, inputClass: 'pr-18' })}
                <span class="pointer-events-none absolute right-3 bottom-1.5 text-xs tabular-nums text-muted-foreground">
                    {row.original.draftNote.length} / {NOTE_MAX_LENGTH}
                </span>
            </div>
        )
    },
    {
        id: 'memo',
        accessorKey: 'memo',
        header: sortHeader(labels.memo),
        size: 260,
        sortFn: 'text',
        meta: { stretch: true, label: labels.memo, tdClass: 'h-px' },
        cell: ({ row }) => textField({ row: row.original, field: 'draftMemo' })
    },
    {
        id: 'actions',
        header: () => null,
        size: 160,
        enableSorting: false,
        enableResizing: false,
        cell: ({ row }) => {
            const item = row.original;
            const isUnchanged = !hasUnsavedEdits(item);
            return (
                <div class="flex items-center justify-end gap-1">
                    {actionButton({
                        label: t('view.tools.notes_memos.table.memo_to_note'),
                        icon: ArrowLeft,
                        disabled: item.isSaving || !item.draftMemo,
                        onClick: () => onDraftNoteFromMemo(item)
                    })}
                    {actionButton({
                        label: t('view.tools.notes_memos.table.note_to_memo'),
                        icon: ArrowRight,
                        disabled: item.isSaving || !item.draftNote,
                        onClick: () => onDraftMemoFromNote(item)
                    })}
                    {actionButton({
                        label: t('view.tools.notes_memos.table.revert'),
                        icon: Undo2,
                        disabled: item.isSaving,
                        isHidden: isUnchanged,
                        onClick: () => onRevert(item)
                    })}
                    {actionButton({
                        label: t('view.tools.notes_memos.table.save'),
                        icon: Save,
                        variant: 'default',
                        disabled: item.isSaving || isSyncing.value,
                        isHidden: isUnchanged,
                        onClick: () => onSave(item)
                    })}
                </div>
            );
        }
    }
];
