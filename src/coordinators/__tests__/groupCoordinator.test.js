import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    groupStore: {
        groupMemberModeration: {},
        cachedGroups: new Map(),
        currentUserGroups: new Map(),
        groupInstances: [],
        setGroupInstances(value) {
            this.groupInstances = value;
        }
    },
    getGroup: vi.fn(),
    uiStore: { openDialog: vi.fn(() => true), setDialogCrumbLabel: vi.fn() },
    instanceStore: { applyGroupDialogInstances: vi.fn(), applyInstance: vi.fn() },
    getGroupInstances: vi.fn(),
    getGroupModerationInstances: vi.fn(),
    fetchGroup: vi.fn()
}));

vi.mock('../../stores/group', () => ({ useGroupStore: () => mocks.groupStore }));
vi.mock('../../stores/user', () => ({ useUserStore: () => ({}) }));
vi.mock('../../queries', () => ({ patchGroupFromEvent: vi.fn() }));
vi.mock('../../stores/ui', () => ({ useUiStore: () => mocks.uiStore }));
vi.mock('../../stores/instance', () => ({ useInstanceStore: () => mocks.instanceStore }));
vi.mock('../../api', () => ({
    queryRequest: { fetch: (...args) => mocks.fetchGroup(...args) },
    groupRequest: {
        getGroup: mocks.getGroup,
        getGroupAuditLogTypes: vi.fn(() => new Promise(() => {})),
        getGroupInstances: (...args) => mocks.getGroupInstances(...args),
        getGroupModerationInstances: (...args) => mocks.getGroupModerationInstances(...args)
    }
}));
vi.mock('../../services/database', () => ({ database: {} }));
vi.mock('../../services/config', () => ({ default: {} }));

import { getGroupDialogGroup, handleGroupUserInstances, showGroupMemberModerationDialog } from '../groupCoordinator';
import { watchState } from '../../services/watchState';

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

    test('passes the history user to the dialog and a plain open resets it', () => {
        mocks.fetchGroup.mockReturnValue(new Promise(() => {}));
        const historyUser = { id: 'usr_1', displayName: 'Bob' };
        showGroupMemberModerationDialog('grp_a', '', '', historyUser);
        expect(mocks.groupStore.groupMemberModeration.openWithHistoryUser).toBe(historyUser);

        showGroupMemberModerationDialog('grp_a');
        expect(mocks.groupStore.groupMemberModeration.openWithHistoryUser).toBeNull();
    });

    test('keeps the selection on breadcrumb Back but clears it when switching groups', () => {
        mocks.fetchGroup.mockReturnValue(new Promise(() => {}));
        const dialog = mocks.groupStore.groupMemberModeration;
        const user = { userId: 'usr_1', displayName: 'Alex' };
        dialog.selectedUsers = { [user.userId]: user };
        dialog.selectedUsersArray = [user];

        showGroupMemberModerationDialog('grp_a');
        expect(dialog.selectedUsersArray).toEqual([user]);

        showGroupMemberModerationDialog('grp_b');
        expect(dialog.selectedUsers).toEqual({});
        expect(dialog.selectedUsersArray).toEqual([]);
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
            actorIds: ['usr_2'],
            actorDisplayName: 'Mod',
            requestId: 3
        });

        showGroupMemberModerationDialog('grp_b');

        expect(mocks.groupStore.groupMemberModeration.tables.logs).toMatchObject({
            eventTypes: [],
            startDate: '',
            endDate: '',
            targetIds: [],
            targetDisplayName: '',
            actorIds: [],
            actorDisplayName: '',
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

describe('handleGroupUserInstances', () => {
    const instances = ['grp_a', 'grp_b', 'grp_c'].map((ownerId) => ({ ownerId }));

    beforeEach(() => {
        mocks.groupStore.cachedGroups = new Map([
            ['grp_a', { id: 'grp_a' }],
            ['grp_c', { id: 'grp_c' }]
        ]);
        mocks.groupStore.groupDialog = { visible: false };
        mocks.instanceStore.applyInstance.mockImplementation((instance) => instance);
        mocks.getGroup.mockReset();
    });

    afterEach(() => {
        watchState.isFriendsLoaded = false;
        vi.restoreAllMocks();
    });

    test.each(['loaded', 'pending', 'failed'])('keeps later instances when the missing group is %s', async (status) => {
        watchState.isFriendsLoaded = status !== 'pending';
        if (status === 'failed') {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            mocks.getGroup.mockRejectedValueOnce(new Error('Group unavailable'));
        } else {
            mocks.getGroup.mockResolvedValueOnce({ json: { id: 'grp_b' } });
        }
        await handleGroupUserInstances({ json: { instances } });

        const rows = mocks.groupStore.groupInstances.map(({ group, instance }) => [group.id, instance.ownerId]);
        const expected = status === 'loaded' ? instances : [instances[0], instances[2]];
        expect(rows).toEqual(expected.map(({ ownerId }) => [ownerId, ownerId]));
        expect(mocks.getGroup).toHaveBeenCalledTimes(status === 'pending' ? 0 : 1);
    });
});

describe('getGroupDialogGroup', () => {
    const instance = { location: 'wrld_a:1~group(grp_a)', instanceId: '1', world: { id: 'wrld_a' } };

    beforeEach(() => {
        vi.clearAllMocks();
        mocks.fetchGroup.mockReturnValue(new Promise(() => {}));
        mocks.groupStore.groupDialog = { id: 'grp_a' };
        mocks.groupStore.getAllGroupPosts = vi.fn();
        const resolveWith =
            (json) =>
            ({ groupId }) =>
                Promise.resolve({ json, params: { groupId } });
        mocks.getGroupModerationInstances.mockImplementation(resolveWith([instance]));
        mocks.getGroupInstances.mockImplementation(resolveWith({ instances: [instance] }));
    });

    const open = (permissions) => getGroupDialogGroup('grp_a', { id: 'grp_a', roles: [], myMember: { permissions } });

    test('loads instances from the moderation endpoint with group-instance-manage', async () => {
        await open(['group-instance-manage']);
        await flushPromises();

        expect(mocks.getGroupModerationInstances).toHaveBeenCalledWith({ groupId: 'grp_a' });
        expect(mocks.getGroupInstances).not.toHaveBeenCalled();
        expect(mocks.instanceStore.applyGroupDialogInstances).toHaveBeenCalledWith([instance]);
    });

    test('falls back to the user endpoint without the permission', async () => {
        await open([]);
        await flushPromises();

        expect(mocks.getGroupInstances).toHaveBeenCalledWith({ groupId: 'grp_a' });
        expect(mocks.getGroupModerationInstances).not.toHaveBeenCalled();
        expect(mocks.instanceStore.applyGroupDialogInstances).toHaveBeenCalledWith([instance]);
    });
});
