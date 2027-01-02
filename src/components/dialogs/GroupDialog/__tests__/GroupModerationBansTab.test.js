import { describe, expect, test, vi } from 'vitest';
import { shallowMount } from '@vue/test-utils';

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('@/lib/table/useVrcxVueTable', () => ({
    useVrcxVueTable: () => ({ table: { getFilteredRowModel: () => ({ rows: [] }) } })
}));
vi.mock('../groupMemberModerationBansColumns.jsx', () => ({ createColumns: () => [] }));

import GroupModerationBansTab from '../GroupModerationBansTab.vue';

const bans = [
    { userId: 'usr_1', $displayName: 'Bob' },
    { userId: 'usr_2', $displayName: 'Alice' },
    { userId: 'usr_3', user: { displayName: 'bobby' } }
];

async function selectAll(search) {
    const wrapper = shallowMount(GroupModerationBansTab, {
        props: {
            tableData: { data: bans, filters: [{ prop: ['$displayName'], value: search }], pageSize: 1, pageIndex: 0 },
            pageSizes: [1],
            columnContext: {},
            handlePageChange: vi.fn()
        },
        global: { renderStubDefaultSlot: true }
    });
    await wrapper
        .findAllComponents({ name: 'Button' })
        .find((button) => button.text() === 'dialog.group_member_moderation.select_all')
        .trigger('click');
    return wrapper.emitted('select-all')[0][0].map((row) => row.userId);
}

describe('GroupModerationBansTab.vue select all', () => {
    test('selects only the bans matching the search', async () => {
        expect(await selectAll(' bob ')).toEqual(['usr_1', 'usr_3']);
    });

    test('selects nothing when the search has no match', async () => {
        expect(await selectAll('carol')).toEqual([]);
    });

    test('selects the bans of every page without a search', async () => {
        expect(await selectAll('')).toEqual(['usr_1', 'usr_2', 'usr_3']);
    });
});
