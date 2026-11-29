<template>
    <div class="flex h-full min-h-0 flex-col gap-2">
        <div class="flex items-center gap-2">
            <Button class="rounded-full" variant="outline" size="icon-sm" :disabled="loading" @click="$emit('refresh')">
                <Spinner v-if="loading" />
                <RefreshCw v-else />
            </Button>
            <span class="text-sm tabular-nums shrink-0">{{ tableData.data.length }}</span>
            <Select v-model="tableData.eventTypes" multiple>
                <SelectTrigger size="sm" class="w-64 shrink-0">
                    <SelectValue :placeholder="t('dialog.group_member_moderation.filter_type')" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem v-for="type in auditLogTypes" :key="type" :value="type">
                        {{ getAuditLogTypeName(type) }}
                    </SelectItem>
                </SelectContent>
            </Select>
            <Popover v-model:open="datePopoverOpen">
                <PopoverTrigger as-child>
                    <Button variant="outline" size="sm" class="h-8 shrink-0 gap-1.5" :disabled="loading">
                        <CalendarRange class="size-4" />
                        {{ t('dialog.group_member_moderation.date_range') }}
                        <Badge
                            v-if="tableData.startDate || tableData.endDate"
                            variant="secondary"
                            class="ml-0.5 h-4.5 min-w-4.5 rounded-full px-1 text-xs">
                            1
                        </Badge>
                    </Button>
                </PopoverTrigger>
                <PopoverContent class="w-auto" side="bottom" align="end">
                    <RangeCalendar
                        v-model="dateRange"
                        v-model:placeholder="calendarPlaceholder"
                        :locale="locale"
                        :min-value="minDate"
                        :max-value="todayDate"
                        :number-of-months="2"
                        :week-starts-on="weekStartsOn" />
                    <div class="flex items-center gap-2 mt-3">
                        <TooltipWrapper side="top" :content="t('dialog.group_member_moderation.date_range_limit')">
                            <Info class="size-4 text-muted-foreground" />
                        </TooltipWrapper>
                        <span class="text-sm tabular-nums">{{ selectedRangeText }}</span>
                        <Button variant="outline" class="ml-auto" size="sm" @click="clearDateFilter">
                            {{ t('common.actions.clear') }}
                        </Button>
                        <Button size="sm" @click="applyDateFilter">
                            {{ t('common.actions.confirm') }}
                        </Button>
                    </div>
                </PopoverContent>
            </Popover>
            <DropdownMenu v-if="!tableData.actorIds.length">
                <DropdownMenuTrigger as-child :disabled="loading || !actors.length">
                    <Button
                        size="sm"
                        variant="outline"
                        class="shrink-0"
                        :disabled="loading || !actors.length"
                        @click.stop>
                        {{ t('dialog.group_member_moderation.moderator') }}
                        <ArrowDown />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                    <DropdownMenuItem
                        v-for="actor in actors"
                        :key="actor.actorId"
                        @click="setActor(actor.actorId, actor.actorDisplayName)">
                        {{ actor.actorDisplayName }}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <Badge v-if="tableData.targetIds.length" variant="secondary" class="h-8 shrink-0 gap-1">
                {{ tableData.targetDisplayName }}
                <button
                    type="button"
                    :disabled="loading"
                    :aria-label="t('dialog.group_member_moderation.clear_user_filter')"
                    @click="clearTargetUser">
                    <X class="size-3" />
                </button>
            </Badge>
            <Badge v-if="tableData.actorIds.length" variant="secondary" class="h-8 shrink-0 gap-1">
                {{ t('dialog.group_member_moderation.moderator_filter', { name: tableData.actorDisplayName }) }}
                <button
                    type="button"
                    :disabled="loading"
                    :aria-label="t('dialog.group_member_moderation.clear_moderator_filter')"
                    @click="clearActor">
                    <X class="size-3" />
                </button>
            </Badge>
            <InputGroupField
                v-model="tableData.filters[0].value"
                clearable
                size="sm"
                class="flex-1"
                :placeholder="t('dialog.group.members.search')" />
            <Button size="sm" variant="outline" @click="$emit('export')">{{
                t('dialog.group_member_moderation.export_logs')
            }}</Button>
        </div>
        <DataTableLayout
            auto-height
            :table="tanstackTable"
            :loading="loading"
            :page-sizes="pageSizes"
            :total-items="totalItems"
            :on-page-change="handlePageChange">
            <template #row-context-menu="{ row }">
                <!-- The base z-50 sits under dialogs (z-10000+); this menu opens inside the moderation dialog. -->
                <ContextMenuContent class="z-12000">
                    <ContextMenuItem
                        :disabled="!row.original.actorId"
                        @click="setActor(row.original.actorId, row.original.actorDisplayName)">
                        <UserSearch class="size-4" />
                        {{ t('dialog.group_member_moderation.show_moderator_actions') }}
                    </ContextMenuItem>
                </ContextMenuContent>
            </template>
        </DataTableLayout>
    </div>
</template>

<script setup>
    import { ArrowDown, CalendarRange, Info, RefreshCw, UserSearch, X } from 'lucide-vue-next';
    import { computed, ref, watch } from 'vue';
    import { getLocalTimeZone, parseDate, today } from '@internationalized/date';
    import { storeToRefs } from 'pinia';
    import { useI18n } from 'vue-i18n';
    import { useAppearanceSettingsStore } from '@/stores';
    import { Badge } from '@/components/ui/badge';
    import { Button } from '@/components/ui/button';
    import { ContextMenuContent, ContextMenuItem } from '@/components/ui/context-menu';
    import {
        DropdownMenu,
        DropdownMenuContent,
        DropdownMenuItem,
        DropdownMenuTrigger
    } from '@/components/ui/dropdown-menu';
    import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
    import { RangeCalendar } from '@/components/ui/range-calendar';
    import { Spinner } from '@/components/ui/spinner';
    import { TooltipWrapper } from '@/components/ui/tooltip';
    import { formatDateFilter } from '@/coordinators/dateCoordinator';
    import { InputGroupField } from '@/components/ui/input-group';
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { DataTableLayout } from '@/components/ui/data-table';
    import { AUDIT_LOG_MAX_DAYS, getAuditLogTypeName } from './groupModerationUtils';
    import { createColumns } from './groupMemberModerationLogsColumns.jsx';
    import { useVrcxVueTable } from '@/lib/table/useVrcxVueTable';

    import dayjs from 'dayjs';

    const props = defineProps({
        loading: { type: Boolean, default: false },
        tableData: { type: Object, required: true },
        auditLogTypes: { type: /** @type {import('vue').PropType<string[]>} */ (Array), default: () => [] },
        pageSizes: { type: /** @type {import('vue').PropType<number[]>} */ (Array), required: true },
        columnContext: {
            type: /** @type {import('vue').PropType<Parameters<typeof createColumns>[0]>} */ (Object),
            required: true
        },
        handlePageChange: { type: Function, required: true }
    });

    const emit = defineEmits(['refresh', 'export']);

    const { t, locale } = useI18n();
    const { weekStartsOn } = storeToRefs(useAppearanceSettingsStore());

    const datePopoverOpen = ref(false);
    const todayDate = today(getLocalTimeZone());
    const minDate = todayDate.subtract({ days: AUDIT_LOG_MAX_DAYS });
    const dateRange = ref(undefined);
    const calendarPlaceholder = ref(todayDate);

    // tableData outlives this tab (back-nav remount, group switch), so load the calendar from it on open.
    watch(datePopoverOpen, (open) => {
        if (open) {
            const { startDate, endDate } = props.tableData;
            const end = endDate ? parseDate(dayjs(endDate).format('YYYY-MM-DD')) : undefined;
            dateRange.value = {
                start: startDate ? parseDate(dayjs(startDate).format('YYYY-MM-DD')) : undefined,
                end
            };
            calendarPlaceholder.value = (end ?? todayDate).subtract({ months: 1 });
        }
    });

    const selectedRangeText = computed(() => {
        const { start, end } = dateRange.value ?? {};
        if (!start && !end) {
            return t('dialog.group_member_moderation.date_range_none');
        }
        const format = (date) => (date ? formatDateFilter(date.toDate(getLocalTimeZone()).getTime(), 'date') : '…');
        return `${format(start)} – ${format(end)}`;
    });

    function applyDateFilter() {
        const s = dateRange.value?.start;
        const e = dateRange.value?.end;
        props.tableData.startDate = s ? dayjs(`${s.year}-${s.month}-${s.day}`).startOf('day').toISOString() : '';
        props.tableData.endDate = e ? dayjs(`${e.year}-${e.month}-${e.day}`).endOf('day').toISOString() : '';
        datePopoverOpen.value = false;
        emit('refresh');
    }

    function clearDateFilter() {
        props.tableData.startDate = '';
        props.tableData.endDate = '';
        datePopoverOpen.value = false;
        emit('refresh');
    }

    function clearTargetUser() {
        props.tableData.targetIds = [];
        props.tableData.targetDisplayName = '';
        emit('refresh');
    }

    function setActor(id, name) {
        props.tableData.actorIds = [id];
        props.tableData.actorDisplayName = name;
        emit('refresh');
    }

    function clearActor() {
        props.tableData.actorIds = [];
        props.tableData.actorDisplayName = '';
        emit('refresh');
    }

    // Lists only actors in the loaded rows (no extra request), so other filters narrow it.
    const actors = computed(() => {
        const byId = new Map();
        for (const row of props.tableData.data ?? []) {
            if (row?.actorId && !byId.has(row.actorId)) {
                byId.set(row.actorId, row);
            }
        }
        return [...byId.values()];
    });

    const logsSearch = computed(() =>
        String(props.tableData.filters?.[0]?.value ?? '')
            .trim()
            .toLowerCase()
    );

    const filteredRows = computed(() => {
        const rows = Array.isArray(props.tableData.data) ? props.tableData.data : [];
        const q = logsSearch.value;
        if (!q) {
            return rows;
        }
        return rows.filter((r) => {
            const desc = (r?.description ?? '').toString().toLowerCase();
            return desc.includes(q);
        });
    });

    const columns = computed(() => createColumns(props.columnContext));

    const { table: tanstackTable } = useVrcxVueTable({
        persistKey: 'group-moderation:logs',
        get data() {
            return filteredRows.value;
        },
        columns,
        getRowId: (row) => String(row?.id ?? `${row?.created_at ?? ''}:${row?.eventType ?? ''}`),
        initialPagination: { pageIndex: props.tableData.pageIndex ?? 0, pageSize: props.tableData.pageSize ?? 15 },
        tableOptions: {
            autoResetPageIndex: false
        }
    });

    const totalItems = computed(() => tanstackTable.getFilteredRowModel().rows.length);
</script>
