import { describe, expect, test, vi } from 'vitest';
import { shallowMount } from '@vue/test-utils';
import { ref } from 'vue';
import { CalendarDate } from '@internationalized/date';

vi.mock('pinia', async (i) => ({ ...(await i()), storeToRefs: (s) => s }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (k) => k, locale: ref('en') }) }));
vi.mock('@/stores', () => ({ useAppearanceSettingsStore: () => ({ weekStartsOn: ref(0) }) }));
vi.mock('@/lib/table/useVrcxVueTable', () => ({
    useVrcxVueTable: () => ({ table: { getFilteredRowModel: () => ({ rows: [] }) } })
}));
vi.mock('../groupMemberModerationLogsColumns.jsx', () => ({ createColumns: () => [] }));

import GroupModerationLogsTab from '../GroupModerationLogsTab.vue';

function mountTab(tableData) {
    return shallowMount(GroupModerationLogsTab, {
        props: { tableData, pageSizes: [15], columnContext: {}, handlePageChange: () => {} },
        global: {
            stubs: {
                Button: { emits: ['click'], template: '<button @click="$emit(\'click\')"><slot /></button>' },
                Popover: { name: 'Popover', emits: ['update:open'], template: '<div><slot /></div>' },
                PopoverTrigger: { template: '<div><slot /></div>' },
                PopoverContent: { template: '<div><slot /></div>' },
                Badge: { template: '<span><slot /></span>' },
                DropdownMenu: { template: '<div><slot /></div>' },
                DropdownMenuContent: { template: '<div><slot /></div>' },
                DropdownMenuItem: {
                    emits: ['click'],
                    template: '<div class="dropdown-item" @click="$emit(\'click\')"><slot /></div>'
                },
                DataTableLayout: {
                    template: `<div>
                        <slot name="row-context-menu" :row="{ original: { actorId: 'usr_5', actorDisplayName: 'Dave' } }" />
                        <slot name="row-context-menu" :row="{ original: { actorId: null, actorDisplayName: '' } }" />
                    </div>`
                },
                ContextMenuContent: { template: '<div><slot /></div>' },
                ContextMenuItem: {
                    props: ['disabled'],
                    emits: ['click'],
                    template:
                        '<div class="context-item" :data-disabled="disabled" @click="$emit(\'click\')"><slot /></div>'
                }
            }
        }
    });
}

function createTableData() {
    return {
        data: [],
        filters: [{ value: '' }],
        eventTypes: [],
        startDate: '',
        endDate: '',
        targetIds: ['usr_1'],
        targetDisplayName: 'Bob',
        actorIds: ['usr_2'],
        actorDisplayName: 'Mod'
    };
}

describe('GroupModerationLogsTab.vue', () => {
    test('confirming a date range stores the local start and end of those days', async () => {
        const tableData = createTableData();
        const wrapper = mountTab(tableData);

        wrapper.findComponent({ name: 'RangeCalendar' }).vm.$emit('update:modelValue', {
            start: new CalendarDate(2026, 3, 5),
            end: new CalendarDate(2026, 3, 7)
        });
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'common.actions.confirm')
            .trigger('click');

        expect(new Date(tableData.startDate)).toEqual(new Date(2026, 2, 5, 0, 0, 0, 0));
        expect(new Date(tableData.endDate)).toEqual(new Date(2026, 2, 7, 23, 59, 59, 999));
        expect(wrapper.emitted('refresh')).toHaveLength(1);
    });

    test('opening the date popover loads the stored range, so confirming keeps it', async () => {
        const tableData = createTableData();
        tableData.startDate = new Date(2026, 2, 5).toISOString();
        tableData.endDate = new Date(2026, 2, 7, 23, 59, 59, 999).toISOString();
        const wrapper = mountTab(tableData);

        wrapper.findComponent({ name: 'Popover' }).vm.$emit('update:open', true);
        await wrapper.vm.$nextTick();
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'common.actions.confirm')
            .trigger('click');

        expect(new Date(tableData.startDate)).toEqual(new Date(2026, 2, 5, 0, 0, 0, 0));
        expect(new Date(tableData.endDate)).toEqual(new Date(2026, 2, 7, 23, 59, 59, 999));
    });

    test('clearing the user filter empties it and refreshes', async () => {
        const tableData = createTableData();
        const wrapper = mountTab(tableData);

        await wrapper.find('[aria-label="dialog.group_member_moderation.clear_user_filter"]').trigger('click');

        expect(tableData.targetIds).toEqual([]);
        expect(tableData.targetDisplayName).toBe('');
        expect(wrapper.emitted('refresh')).toHaveLength(1);
    });

    test('clearing the moderator filter empties it and refreshes', async () => {
        const tableData = createTableData();
        const wrapper = mountTab(tableData);

        await wrapper.find('[aria-label="dialog.group_member_moderation.clear_moderator_filter"]').trigger('click');

        expect(tableData.actorIds).toEqual([]);
        expect(tableData.actorDisplayName).toBe('');
        expect(wrapper.emitted('refresh')).toHaveLength(1);
    });

    test('the moderator picker lists each loaded actor once and filters by the picked one', async () => {
        const tableData = createTableData();
        tableData.actorIds = [];
        tableData.data = [
            { id: 'a', actorId: 'usr_3', actorDisplayName: 'Alice' },
            { id: 'b', actorId: 'usr_3', actorDisplayName: 'Alice' },
            { id: 'c', actorId: 'usr_4', actorDisplayName: 'Carol' },
            { id: 'd', actorId: null, actorDisplayName: '' }
        ];
        const wrapper = mountTab(tableData);

        const items = wrapper.findAll('.dropdown-item');
        expect(items.map((i) => i.text())).toEqual(['Alice', 'Carol']);
        await items[1].trigger('click');

        expect(tableData.actorIds).toEqual(['usr_4']);
        expect(tableData.actorDisplayName).toBe('Carol');
        expect(wrapper.emitted('refresh')).toHaveLength(1);
    });

    test('the row menu filters by that row actor and is disabled without one', async () => {
        const tableData = createTableData();
        tableData.actorIds = [];
        const wrapper = mountTab(tableData);

        const items = wrapper.findAll('.context-item');
        expect(items.map((i) => i.attributes('data-disabled'))).toEqual(['false', 'true']);
        await items[0].trigger('click');

        expect(tableData.actorIds).toEqual(['usr_5']);
        expect(tableData.actorDisplayName).toBe('Dave');
        expect(wrapper.emitted('refresh')).toHaveLength(1);
    });
});
