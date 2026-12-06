<template>
    <div class="x-container feed x-container--auto-height" ref="feedRef">
        <DataTableLayout
            :table="table"
            :loading="feedTable.loading"
            auto-height
            :page-sizes="pageSizes"
            :total-items="totalItems"
            :on-page-size-change="handlePageSizeChange">
            <template #toolbar>
                <div class="mt-0 mx-0 mb-2" style="display: flex; align-items: center">
                    <div style="flex: none; display: flex; align-items: center" class="mr-2">
                        <TooltipWrapper side="bottom" :content="t('view.feed.date_filter_tooltip')">
                            <div>
                                <Popover v-model:open="popoverOpen">
                                    <PopoverTrigger as-child>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            :aria-label="t('view.feed.date_filter_tooltip')"
                                            :class="[
                                                'mr-2 h-8 gap-1.5',
                                                hasDateFilter &&
                                                    'bg-accent text-accent-foreground dark:bg-accent dark:hover:bg-accent'
                                            ]">
                                            <CalendarDays class="size-4" />
                                            <Badge
                                                v-if="activeFilterCount"
                                                variant="secondary"
                                                class="ml-0.5 h-4.5 min-w-4.5 rounded-full px-1 text-xs">
                                                {{ activeFilterCount }}
                                            </Badge>
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent class="w-auto" side="bottom" align="end">
                                        <RangeCalendar
                                            v-model="dateRange"
                                            :locale="locale"
                                            :max-value="todayDate"
                                            :number-of-months="2"
                                            :week-starts-on="weekStartsOn" />
                                        <div class="flex justify-end gap-2 mt-3">
                                            <Button variant="outline" size="sm" @click="clearDateFilter">
                                                {{ t('common.actions.clear') }}
                                            </Button>
                                            <Button size="sm" @click="applyDateFilter">
                                                {{ t('common.actions.confirm') }}
                                            </Button>
                                        </div>
                                    </PopoverContent>
                                </Popover>
                            </div>
                        </TooltipWrapper>
                        <TooltipWrapper side="bottom" :content="t('view.feed.favorites_only_tooltip')">
                            <div>
                                <Toggle
                                    variant="outline"
                                    size="sm"
                                    :model-value="feedTable.vip"
                                    :ariaLabel="t('view.feed.favorites_only_tooltip')"
                                    @update:modelValue="
                                        (v) => {
                                            feedTable.vip = v;
                                            feedTableLookup();
                                        }
                                    ">
                                    <Star fill="currentColor" v-if="feedTable.vip" />
                                    <Star v-else />
                                </Toggle>
                            </div>
                        </TooltipWrapper>
                        <TooltipWrapper side="bottom" :content="t('view.feed.user_filter_placeholder')">
                            <div class="ml-2">
                                <VirtualCombobox
                                    :model-value="feedTable.excludedUserIds"
                                    @update:open="userPickerOpen = $event"
                                    @update:modelValue="handleUserFilterChange"
                                    :groups="userPickerGroups"
                                    multiple
                                    content-class="w-64"
                                    :placeholder="t('view.feed.user_filter_placeholder')"
                                    :search-placeholder="t('view.feed.user_filter_placeholder')">
                                    <template #button="{ selectedCount }">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            :class="[
                                                'h-8 gap-1.5',
                                                selectedCount &&
                                                    'bg-accent text-accent-foreground dark:bg-accent dark:hover:bg-accent'
                                            ]"
                                            :aria-label="t('view.feed.user_filter_placeholder')">
                                            <UserX class="size-4" />
                                            <Badge
                                                v-if="selectedCount"
                                                variant="secondary"
                                                class="h-4.5 min-w-4.5 rounded-full px-1 text-xs">
                                                {{ selectedCount }}
                                            </Badge>
                                        </Button>
                                    </template>
                                    <template #item="{ item, selected }">
                                        <div class="flex w-full items-center p-1.5 text-[13px]">
                                            <template v-if="item.user">
                                                <div
                                                    class="relative inline-block flex-none size-9 mr-2.5"
                                                    :class="userStatusClass(item.user)">
                                                    <img
                                                        class="size-full rounded-full object-cover"
                                                        :src="userImage(item.user)"
                                                        loading="lazy" />
                                                </div>
                                                <span
                                                    class="flex-1 truncate font-medium"
                                                    :style="{ color: item.user.$userColour }"
                                                    >{{ item.label }}</span
                                                >
                                            </template>
                                            <span v-else class="flex-1 truncate">{{ item.label }}</span>
                                            <CheckIcon
                                                :class="['ml-auto size-4', selected ? 'opacity-100' : 'opacity-0']" />
                                        </div>
                                    </template>
                                </VirtualCombobox>
                            </div>
                        </TooltipWrapper>
                    </div>
                    <ToggleGroup
                        type="multiple"
                        variant="outline"
                        size="sm"
                        :model-value="activeFilterSelection"
                        @update:model-value="handleFeedFilterChange"
                        class="w-full justify-start"
                        style="flex: 1">
                        <ToggleGroupItem value="All">
                            {{ t('view.search.avatar.all') }}
                        </ToggleGroupItem>
                        <ToggleGroupItem v-for="type in feedFilterTypes" :key="type" :value="type">
                            {{ t('view.feed.filters.' + type) }}
                        </ToggleGroupItem>
                    </ToggleGroup>
                    <InputGroupSearch
                        size="sm"
                        class="ml-2"
                        v-model="feedTable.search"
                        :placeholder="t('view.feed.search_placeholder')"
                        clearable
                        style="flex: 0.4"
                        @keyup.enter="feedTableLookup"
                        @change="feedTableLookup" />
                </div>
            </template>
        </DataTableLayout>
    </div>
</template>

<script setup>
    import { computed, ref } from 'vue';
    import { CalendarDays, Check as CheckIcon, Star, UserX } from 'lucide-vue-next';
    import { getLocalTimeZone, today } from '@internationalized/date';
    import { storeToRefs } from 'pinia';
    import { useI18n } from 'vue-i18n';

    import dayjs from 'dayjs';

    import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
    import { useAppearanceSettingsStore, useFeedStore, useFriendStore, useVrcxStore } from '../../stores';
    import { ToggleGroup, ToggleGroupItem } from '../../components/ui/toggle-group';
    import { Badge } from '../../components/ui/badge';
    import { Button } from '../../components/ui/button';
    import { DataTableLayout } from '../../components/ui/data-table';
    import { InputGroupSearch } from '../../components/ui/input-group';
    import { RangeCalendar } from '../../components/ui/range-calendar';
    import { Toggle } from '../../components/ui/toggle';
    import { VirtualCombobox } from '../../components/ui/virtual-combobox';
    import { columns as baseColumns } from './columns.jsx';
    import { useUserDisplay } from '../../composables/useUserDisplay';
    import { useVrcxVueTable } from '../../lib/table/useVrcxVueTable';

    const { feedTable, feedTableData } = storeToRefs(useFeedStore());
    const { feedTableLookup, excludedUserNames } = useFeedStore();
    const appearanceSettingsStore = useAppearanceSettingsStore();
    const { weekStartsOn } = storeToRefs(appearanceSettingsStore);
    const vrcxStore = useVrcxStore();
    const { friends, vipFriends, onlineFriends, activeFriends, offlineFriends } = storeToRefs(useFriendStore());
    const { userImage, userStatusClass } = useUserDisplay();

    const { t, locale } = useI18n();
    const feedFilterTypes = ['GPS', 'Online', 'Offline', 'Status', 'Avatar', 'Bio'];

    const popoverOpen = ref(false);
    const todayDate = today(getLocalTimeZone());
    const dateRange = ref(undefined);
    const hasDateFilter = computed(() => !!(feedTable.value.dateFrom || feedTable.value.dateTo));
    const activeFilterCount = computed(() => (hasDateFilter.value ? 1 : 0));

    function applyDateFilter() {
        if (dateRange.value?.start) {
            const s = dateRange.value.start;
            feedTable.value.dateFrom = dayjs(`${s.year}-${s.month}-${s.day}`).startOf('day').toISOString();
        } else {
            feedTable.value.dateFrom = '';
        }
        if (dateRange.value?.end) {
            const e = dateRange.value.end;
            feedTable.value.dateTo = dayjs(`${e.year}-${e.month}-${e.day}`).endOf('day').toISOString();
        } else {
            feedTable.value.dateTo = '';
        }
        popoverOpen.value = false;
        feedTableLookup();
    }

    function clearDateFilter() {
        dateRange.value = undefined;
        feedTable.value.dateFrom = '';
        feedTable.value.dateTo = '';
        popoverOpen.value = false;
        feedTableLookup();
    }

    const userPickerOpen = ref(false);

    const userPickerGroups = computed(() => {
        if (!userPickerOpen.value) {
            return [];
        }
        const excludedIds = feedTable.value.excludedUserIds;
        const groups = [];
        if (excludedIds.length) {
            groups.push({
                key: 'excluded',
                label: t('view.feed.user_filter_selected'),
                items: excludedIds.map((id) => {
                    const ref = friends.value.get(id)?.ref ?? null;
                    const label = ref?.displayName ?? excludedUserNames.get(id) ?? id;
                    return { value: id, label, search: label, user: ref };
                })
            });
        }
        const excludedSet = new Set(excludedIds);
        const sections = [
            { key: 'vip', label: t('side_panel.favorite'), friends: vipFriends.value },
            { key: 'online', label: t('side_panel.online'), friends: onlineFriends.value },
            { key: 'active', label: t('side_panel.active'), friends: activeFriends.value },
            { key: 'offline', label: t('side_panel.offline'), friends: offlineFriends.value }
        ];
        for (const section of sections) {
            const items = section.friends
                .filter((friend) => !excludedSet.has(friend.id))
                .map((friend) => {
                    const label = friend.ref?.displayName ?? friend.name ?? friend.id;
                    return { value: String(friend.id), label, search: label, user: friend.ref ?? null };
                });
            if (items.length) {
                groups.push({ key: section.key, label: section.label, items });
            }
        }
        return groups;
    });

    function handleUserFilterChange(value) {
        feedTable.value.excludedUserIds = Array.isArray(value) ? value.map(String).filter(Boolean) : [];
        feedTableLookup();
    }

    const feedRef = ref(null);

    const pageSizes = computed(() => appearanceSettingsStore.tablePageSizes);

    /**
     * @param row
     */
    function getFeedRowId(row) {
        return `row:${row.rowId}:${row?.type ?? ''}`;
    }

    const { table, pagination } = useVrcxVueTable({
        get data() {
            return feedTableData.value;
        },
        persistKey: 'feed',
        columns: baseColumns,
        getRowId: getFeedRowId,
        enableExpanded: true,
        getRowCanExpand: () => true,
        initialSorting: [],
        initialExpanded: {},
        initialPagination: {
            pageIndex: 0,
            pageSize: appearanceSettingsStore.tablePageSize
        },
        tableOptions: {
            autoResetExpanded: false,
            autoResetPageIndex: false
        }
    });

    const totalItems = computed(() => {
        const length = table.getFilteredRowModel().rows.length;
        const max = vrcxStore.maxTableSize;
        return length > max && length < max + 51 ? max : length;
    });

    const handlePageSizeChange = (size) => {
        pagination.value = {
            ...pagination.value,
            pageIndex: 0,
            pageSize: size
        };
    };

    const activeFilterSelection = computed(() => {
        const filter = feedTable.value.filter;
        if (!Array.isArray(filter) || filter.length === 0) {
            return ['All'];
        }
        return filter;
    });

    /**
     * @param value
     */
    function handleFeedFilterChange(value) {
        const selected = Array.isArray(value) ? value : [];
        const wasAll = activeFilterSelection.value.includes('All');
        const hasAll = selected.includes('All');
        const types = selected.filter((v) => v !== 'All');

        if (hasAll && !wasAll) {
            feedTable.value.filter = [];
        } else if (wasAll && types.length) {
            feedTable.value.filter = types;
        } else {
            feedTable.value.filter = types.length === feedFilterTypes.length ? [] : types.length ? types : [];
        }
        feedTableLookup();
    }
</script>

<style scoped>
    .feed :deep(.x-text-removed) {
        text-decoration: line-through;
        color: #ff0000;
        background-color: rgba(255, 0, 0, 0.2);
        padding: 2px 2px;
        border-radius: 4px;
    }

    .feed :deep(.x-text-added) {
        color: rgb(35, 188, 35);
        background-color: rgba(76, 255, 80, 0.2);
        padding: 2px 2px;
        border-radius: 4px;
    }
</style>
