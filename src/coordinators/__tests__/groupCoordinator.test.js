import { beforeEach, describe, expect, test, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    groupStore: { groupMemberModeration: {} },
    uiStore: { openDialog: vi.fn(() => true), setDialogCrumbLabel: vi.fn() },
    fetchGroup: vi.fn()
}));

vi.mock('../../stores/group', () => ({ useGroupStore: () => mocks.groupStore }));
vi.mock('../../stores/ui', () => ({ useUiStore: () => mocks.uiStore }));
vi.mock('../../api', () => ({
    queryRequest: { fetch: (...args) => mocks.fetchGroup(...args) },
    groupRequest: { getGroupAuditLogTypes: vi.fn(() => new Promise(() => {})) }
}));
vi.mock('../../services/database', () => ({ database: {} }));
vi.mock('../../services/config', () => ({ default: {} }));

import { showGroupMemberModerationDialog } from '../groupCoordinator';

const groupRef = (id, permissions) => ({ ref: { id, name: id, myMember: { permissions } } });

describe('showGroupMemberModerationDialog', () => {
    beforeEach(() => {
        const tables = Object.fromEntries(
            ['members', 'bans', 'invites', 'joinRequests', 'blocked', 'logs'].map((k) => [k, {}])
        );
        mocks.groupStore.groupMemberModeration = { id: 'grp_a', activeTab: 'invites', activeInviteTab: 'sent', tables };
    });

    test('opens the requested invite sub-tab when the user can manage invites', async () => {
        mocks.fetchGroup.mockResolvedValue(groupRef('grp_a', ['group-invites-manage']));
        showGroupMemberModerationDialog('grp_a', '', 'join');
        await flushPromises();

        expect(mocks.groupStore.groupMemberModeration).toMatchObject({
            activeTab: 'invites',
            activeInviteTab: 'join',
            loadInvitesOnOpen: true
        });
    });

    test('stays on members without invite permission', async () => {
        mocks.fetchGroup.mockResolvedValue(groupRef('grp_a', []));
        showGroupMemberModerationDialog('grp_a', '', 'join');
        await flushPromises();

        expect(mocks.groupStore.groupMemberModeration).toMatchObject({ activeTab: 'members', activeInviteTab: 'sent' });
    });

    test('reopening the same group without a tab (breadcrumb Back) returns to its invite sub-tab', async () => {
        mocks.fetchGroup.mockResolvedValue(groupRef('grp_a', ['group-invites-manage']));
        showGroupMemberModerationDialog('grp_a');
        await flushPromises();

        expect(mocks.groupStore.groupMemberModeration).toMatchObject({
            activeTab: 'invites',
            activeInviteTab: 'sent',
            loadInvitesOnOpen: false
        });
    });

    test('opening another group resets the log filters and invalidates a running logs load', () => {
        mocks.fetchGroup.mockReturnValue(new Promise(() => {}));
        const { tables } = mocks.groupStore.groupMemberModeration;
        Object.assign(tables.joinRequests, { data: [{ id: 'req_a' }], pageIndex: 2 });
        Object.assign(tables.blocked, { data: [{ id: 'blk_a' }], pageIndex: 1 });
        Object.assign(mocks.groupStore.groupMemberModeration.tables.logs, {
            eventTypes: ['group.member.ban'],
            startDate: '2026-01-01T00:00:00.000Z',
            endDate: '2026-01-31T23:59:59.999Z',
            targetIds: ['usr_1'],
            targetDisplayName: 'Bob',
            requestId: 3
        });

        showGroupMemberModerationDialog('grp_b');

        expect(mocks.groupStore.groupMemberModeration.tables.logs).toMatchObject({
            eventTypes: [],
            startDate: '',
            endDate: '',
            targetIds: [],
            targetDisplayName: '',
            requestId: 4
        });
        expect(tables.joinRequests).toMatchObject({ data: [], pageIndex: 0 });
        expect(tables.blocked).toMatchObject({ data: [], pageIndex: 0 });
    });

    test('ignores a group fetch that finishes after another group was opened', async () => {
        let resolveA;
        mocks.fetchGroup
            .mockReturnValueOnce(new Promise((resolve) => (resolveA = resolve)))
            .mockResolvedValueOnce(groupRef('grp_b', []));
        showGroupMemberModerationDialog('grp_a', '', 'join');
        showGroupMemberModerationDialog('grp_b');
        await flushPromises();
        resolveA(groupRef('grp_a', ['group-invites-manage']));
        await flushPromises();

        expect(mocks.groupStore.groupMemberModeration).toMatchObject({ id: 'grp_b', activeTab: 'members' });
        expect(mocks.groupStore.groupMemberModeration.groupRef.id).toBe('grp_b');
    });

    test('ignores an older fetch when the same group is opened again without a tab', async () => {
        let resolveFirst;
        mocks.fetchGroup
            .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
            .mockReturnValueOnce(new Promise(() => {}));
        showGroupMemberModerationDialog('grp_a', '', 'join');
        showGroupMemberModerationDialog('grp_a');
        resolveFirst(groupRef('grp_a', ['group-invites-manage']));
        await flushPromises();

        expect(mocks.groupStore.groupMemberModeration).toMatchObject({ activeTab: 'members', activeInviteTab: 'sent' });
    });
});
