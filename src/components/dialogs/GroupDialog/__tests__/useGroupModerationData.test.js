import { reactive, ref } from 'vue';
import { describe, expect, test, vi, beforeEach, afterEach } from 'vitest';

vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('vue-i18n', () => ({
    useI18n: () => ({
        t: (key) => key,
        locale: require('vue').ref('en')
    }),
    createI18n: () => ({
        global: { t: (key) => key, locale: require('vue').ref('en') },
        install: vi.fn()
    })
}));
vi.mock('../../../../plugins/router', () => {
    const { ref: vRef } = require('vue');
    return {
        router: {
            beforeEach: vi.fn(),
            push: vi.fn(),
            replace: vi.fn(),
            currentRoute: vRef({ path: '/', name: '', meta: {} }),
            isReady: vi.fn().mockResolvedValue(true)
        },
        initRouter: vi.fn()
    };
});
vi.mock('vue-router', async (importOriginal) => {
    const actual = await importOriginal();
    const { ref: vRef } = require('vue');
    return {
        ...actual,
        useRouter: vi.fn(() => ({
            push: vi.fn(),
            replace: vi.fn(),
            currentRoute: vRef({ path: '/', name: '', meta: {} })
        }))
    };
});
vi.mock('../../../../plugins/interopApi', () => ({ initInteropApi: vi.fn() }));
vi.mock('../../../../services/database', () => ({
    database: new Proxy(
        {},
        {
            get: (_target, prop) => {
                if (prop === '__esModule') return false;
                return vi.fn().mockResolvedValue(null);
            }
        }
    )
}));
vi.mock('../../../../services/config', () => ({
    default: {
        init: vi.fn(),
        getString: vi.fn().mockImplementation((_k, d) => d ?? '{}'),
        setString: vi.fn(),
        getBool: vi.fn().mockImplementation((_k, d) => d ?? false),
        setBool: vi.fn(),
        getInt: vi.fn().mockImplementation((_k, d) => d ?? 0),
        setInt: vi.fn(),
        getFloat: vi.fn().mockImplementation((_k, d) => d ?? 0),
        setFloat: vi.fn(),
        getObject: vi.fn().mockReturnValue(null),
        setObject: vi.fn(),
        getArray: vi.fn().mockReturnValue([]),
        setArray: vi.fn(),
        remove: vi.fn()
    }
}));
vi.mock('../../../../services/jsonStorage', () => ({ default: vi.fn() }));
vi.mock('../../../../services/watchState', () => ({
    watchState: { isLoggedIn: false }
}));
vi.mock('../../../../services/request', () => ({
    request: vi.fn().mockResolvedValue({ json: {} }),
    processBulk: vi.fn(),
    buildRequestInit: vi.fn(),
    parseResponse: vi.fn(),
    shouldIgnoreError: vi.fn(),
    $throw: vi.fn(),
    failedGetRequests: new Map()
}));
vi.mock('../../../../api', () => ({
    groupRequest: {},
    userRequest: {},
    queryRequest: {
        fetch: vi.fn()
    }
}));

vi.mock('worker-timers', () => ({
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (id) => globalThis.clearTimeout(id)
}));

import { useGroupModerationData } from '../useGroupModerationData';
import { queryRequest } from '../../../../api';

function createTables() {
    return {
        members: reactive({ data: [], pageSize: 15 }),
        bans: reactive({
            data: [],
            filters: [{ prop: ['$displayName'], value: '' }],
            pageSize: 15
        }),
        invites: reactive({ data: [], pageSize: 15 }),
        joinRequests: reactive({ data: [], pageSize: 15 }),
        blocked: reactive({ data: [], pageSize: 15 }),
        logs: reactive({
            data: [],
            filters: [{ prop: ['description'], value: '' }],
            eventTypes: [],
            startDate: '',
            endDate: '',
            targetIds: [],
            actorIds: [],
            requestId: 0,
            pageSize: 15
        })
    };
}

function createDeps(overrides = {}) {
    const tables = createTables();
    return {
        groupMemberModeration: ref({
            id: 'grp_test',
            visible: true,
            groupRef: { memberCount: 10, roles: [] }
        }),
        currentUser: ref({ id: 'usr_self' }),
        applyGroupMember: vi.fn((json) => json),
        handleGroupMember: vi.fn(),
        tables,
        selection: {
            selectedUsers: {},
            setSelectedUsers: vi.fn()
        },
        groupRequest: {
            getGroupBans: vi.fn(),
            getGroupLogs: vi.fn(),
            getGroupInvites: vi.fn(),
            getGroupJoinRequests: vi.fn(),
            getGroupMember: vi.fn(),
            getGroupMembers: vi.fn(),
            getGroupMembersSearch: vi.fn()
        },
        ...overrides
    };
}

describe('useGroupModerationData', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        queryRequest.fetch.mockReset();
    });

    describe('getAllGroupBans', () => {
        test('populates bans table with fetched data', async () => {
            const deps = createDeps();
            const bans = [
                { userId: 'usr_1', user: { displayName: 'Alice' } },
                { userId: 'usr_2', user: { displayName: 'Bob' } }
            ];
            deps.groupRequest.getGroupBans.mockResolvedValue({
                json: bans,
                params: { groupId: 'grp_test' }
            });

            const { getAllGroupBans } = useGroupModerationData(deps);
            await getAllGroupBans('grp_test');

            expect(deps.tables.bans.data).toHaveLength(2);
            expect(deps.groupRequest.getGroupBans).toHaveBeenCalledWith({
                groupId: 'grp_test',
                n: 100,
                offset: 0
            });
        });

        test('paginates through multiple pages', async () => {
            const deps = createDeps();
            const page1 = Array.from({ length: 100 }, (_, i) => ({
                userId: `usr_${i}`,
                user: { displayName: `User${i}` }
            }));
            const page2 = [{ userId: 'usr_100', user: { displayName: 'User100' } }];

            deps.groupRequest.getGroupBans
                .mockResolvedValueOnce({
                    json: page1,
                    params: { groupId: 'grp_test' }
                })
                .mockResolvedValueOnce({
                    json: page2,
                    params: { groupId: 'grp_test' }
                });

            const { getAllGroupBans } = useGroupModerationData(deps);
            await getAllGroupBans('grp_test');

            expect(deps.tables.bans.data).toHaveLength(101);
            expect(deps.groupRequest.getGroupBans).toHaveBeenCalledTimes(2);
        });

        test('stops without touching the table when the group changes mid-load', async () => {
            const deps = createDeps();
            deps.groupRequest.getGroupBans.mockImplementation(async (params) => {
                deps.groupMemberModeration.value.id = 'grp_other';
                deps.tables.bans.data = [{ userId: 'usr_other_group' }];
                return { json: [{ userId: 'usr_old' }], params };
            });

            const { getAllGroupBans } = useGroupModerationData(deps);
            await getAllGroupBans('grp_test');

            expect(deps.groupRequest.getGroupBans).toHaveBeenCalledTimes(1);
            expect(deps.tables.bans.data.map((b) => b.userId)).toEqual(['usr_other_group']);
        });

        test('skips data from wrong group', async () => {
            const deps = createDeps();
            deps.groupRequest.getGroupBans.mockResolvedValue({
                json: [{ userId: 'usr_1' }],
                params: { groupId: 'grp_other' }
            });

            const { getAllGroupBans } = useGroupModerationData(deps);
            await getAllGroupBans('grp_test');

            // Should have continued past the mismatched group and eventually exhausted pages
            // The data won't contain the mismatched entry because it was skipped
            expect(deps.tables.bans.data).toHaveLength(0);
        });

        test('handles API error gracefully', async () => {
            const { toast } = await import('vue-sonner');
            const deps = createDeps();
            deps.groupRequest.getGroupBans.mockRejectedValue(new Error('Network error'));

            const { getAllGroupBans, isGroupMembersLoading } = useGroupModerationData(deps);
            await getAllGroupBans('grp_test');

            expect(toast.error).toHaveBeenCalledWith('Failed to get group bans');
            expect(isGroupMembersLoading.value).toBe(false);
        });

        test('stops when dialog is no longer visible', async () => {
            const deps = createDeps();
            const page1 = Array.from({ length: 100 }, (_, i) => ({
                userId: `usr_${i}`
            }));
            deps.groupRequest.getGroupBans
                .mockResolvedValueOnce({
                    json: page1,
                    params: { groupId: 'grp_test' }
                })
                .mockImplementation(() => {
                    deps.groupMemberModeration.value.visible = false;
                    return Promise.resolve({
                        json: [{ userId: 'usr_extra' }],
                        params: { groupId: 'grp_test' }
                    });
                });

            const { getAllGroupBans } = useGroupModerationData(deps);
            await getAllGroupBans('grp_test');

            // Should stop after detecting visible=false
            expect(deps.groupRequest.getGroupBans).toHaveBeenCalledTimes(2);
        });
    });

    describe('getAllGroupLogs', () => {
        test('populates logs table and deduplicates', async () => {
            const deps = createDeps();
            const logs = [
                { id: 'log_1', description: 'event 1' },
                { id: 'log_2', description: 'event 2' },
                { id: 'log_1', description: 'event 1 dup' }
            ];
            deps.groupRequest.getGroupLogs.mockResolvedValue({
                json: { results: logs, hasNext: false },
                params: { groupId: 'grp_test' }
            });

            const { getAllGroupLogs } = useGroupModerationData(deps);
            await getAllGroupLogs('grp_test');

            expect(deps.tables.logs.data).toHaveLength(2);
        });

        test('passes eventTypes filter when provided', async () => {
            const deps = createDeps();
            deps.groupRequest.getGroupLogs.mockResolvedValue({
                json: { results: [], hasNext: false },
                params: { groupId: 'grp_test' }
            });

            deps.tables.logs.eventTypes = ['group.member.ban', 'group.member.kick'];
            const { getAllGroupLogs } = useGroupModerationData(deps);
            await getAllGroupLogs('grp_test');

            expect(deps.groupRequest.getGroupLogs).toHaveBeenCalledWith(
                expect.objectContaining({
                    eventTypes: ['group.member.ban', 'group.member.kick']
                })
            );
        });

        test('passes date range, targetIds and actorIds only when set', async () => {
            const deps = createDeps();
            deps.groupRequest.getGroupLogs.mockResolvedValue({
                json: { results: [], hasNext: false },
                params: { groupId: 'grp_test' }
            });

            const { getAllGroupLogs } = useGroupModerationData(deps);
            await getAllGroupLogs('grp_test');
            expect(Object.keys(deps.groupRequest.getGroupLogs.mock.calls[0][0]).sort()).toEqual([
                'groupId',
                'n',
                'offset'
            ]);

            Object.assign(deps.tables.logs, {
                startDate: '2026-01-01T00:00:00.000Z',
                endDate: '2026-01-31T23:59:59.999Z',
                targetIds: ['usr_1'],
                actorIds: ['usr_2']
            });
            await getAllGroupLogs('grp_test');
            expect(deps.groupRequest.getGroupLogs.mock.calls[1][0]).toEqual(
                expect.objectContaining({
                    startDate: '2026-01-01T00:00:00.000Z',
                    endDate: '2026-01-31T23:59:59.999Z',
                    targetIds: ['usr_1'],
                    actorIds: ['usr_2']
                })
            );
        });

        test('a newer load wins over an older one that finishes later, even from a remounted dialog', async () => {
            const deps = createDeps();
            let resolveOld;
            deps.groupRequest.getGroupLogs
                .mockReturnValueOnce(new Promise((resolve) => (resolveOld = resolve)))
                .mockResolvedValueOnce({
                    json: { results: [{ id: 'log_new' }], hasNext: false },
                    params: { groupId: 'grp_test' }
                });

            const oldLoad = useGroupModerationData(deps).getAllGroupLogs('grp_test');
            const { getAllGroupLogs, isGroupMembersLoading } = useGroupModerationData(deps);
            deps.tables.logs.targetIds = ['usr_1'];
            await getAllGroupLogs('grp_test');
            resolveOld({ json: { results: [{ id: 'log_old' }], hasNext: false }, params: { groupId: 'grp_test' } });
            await oldLoad;

            expect(deps.tables.logs.data.map((l) => l.id)).toEqual(['log_new']);
            expect(isGroupMembersLoading.value).toBe(false);
        });

        test('a load invalidated by the dialog being cleared leaves the table alone', async () => {
            const deps = createDeps();
            let resolveOld;
            deps.groupRequest.getGroupLogs.mockReturnValueOnce(new Promise((resolve) => (resolveOld = resolve)));

            const { getAllGroupLogs, isGroupMembersLoading } = useGroupModerationData(deps);
            const oldLoad = getAllGroupLogs('grp_test');
            deps.tables.logs.requestId++;
            resolveOld({ json: { results: [{ id: 'log_old' }], hasNext: true }, params: { groupId: 'grp_test' } });
            await oldLoad;

            expect(deps.groupRequest.getGroupLogs).toHaveBeenCalledTimes(1);
            expect(deps.tables.logs.data).toEqual([]);
            expect(isGroupMembersLoading.value).toBe(false);
        });

        test('a replaced load that fails shows no error toast', async () => {
            const { toast } = await import('vue-sonner');
            const deps = createDeps();
            let rejectOld;
            deps.groupRequest.getGroupLogs
                .mockReturnValueOnce(new Promise((_, reject) => (rejectOld = reject)))
                .mockResolvedValueOnce({ json: { results: [], hasNext: false }, params: { groupId: 'grp_test' } });

            const { getAllGroupLogs } = useGroupModerationData(deps);
            const oldLoad = getAllGroupLogs('grp_test');
            await getAllGroupLogs('grp_test');
            rejectOld(new Error('Network error'));
            await oldLoad;

            expect(toast.error).not.toHaveBeenCalled();
        });

        test('stops without touching the table when the group changes mid-load', async () => {
            const deps = createDeps();
            deps.groupRequest.getGroupLogs.mockImplementation(async (params) => {
                deps.groupMemberModeration.value.id = 'grp_other';
                deps.tables.logs.data = [{ id: 'log_other_group' }];
                return { json: { results: [{ id: 'log_old' }], hasNext: true }, params };
            });

            const { getAllGroupLogs } = useGroupModerationData(deps);
            await getAllGroupLogs('grp_test');

            expect(deps.groupRequest.getGroupLogs).toHaveBeenCalledTimes(1);
            expect(deps.tables.logs.data.map((l) => l.id)).toEqual(['log_other_group']);
        });
    });

    describe('getAllGroupInvitesAndJoinRequests', () => {
        test('fetches invites, join requests, and blocked in parallel', async () => {
            const deps = createDeps();
            deps.groupRequest.getGroupInvites.mockResolvedValue({
                json: [{ userId: 'usr_inv' }],
                params: { groupId: 'grp_test' }
            });
            deps.groupRequest.getGroupJoinRequests
                .mockResolvedValueOnce({
                    json: [{ userId: 'usr_join' }],
                    params: { groupId: 'grp_test' }
                })
                .mockResolvedValueOnce({
                    json: [{ userId: 'usr_block' }],
                    params: { groupId: 'grp_test' }
                });

            const { getAllGroupInvitesAndJoinRequests } = useGroupModerationData(deps);
            await getAllGroupInvitesAndJoinRequests('grp_test');

            expect(deps.tables.invites.data).toHaveLength(1);
            expect(deps.tables.joinRequests.data).toHaveLength(1);
            expect(deps.tables.blocked.data).toHaveLength(1);
        });
    });

    describe('selectGroupMemberUserId', () => {
        test('parses multiple user IDs from input', async () => {
            const deps = createDeps();
            deps.groupRequest.getGroupMember.mockResolvedValue({
                json: {
                    userId: 'usr_aaaa1111-2222-3333-4444-555566667777',
                    user: { displayName: 'A' }
                },
                params: {}
            });

            const { selectGroupMemberUserId } = useGroupModerationData(deps);
            await selectGroupMemberUserId(
                'usr_aaaa1111-2222-3333-4444-555566667777 usr_bbbb1111-2222-3333-4444-555566667777'
            );

            expect(deps.groupRequest.getGroupMember).toHaveBeenCalledTimes(2);
        });

        test('falls back to raw input when no usr_ pattern found', async () => {
            const deps = createDeps();
            deps.groupRequest.getGroupMember.mockResolvedValue({
                json: { userId: 'some_input', user: { displayName: 'Test' } },
                params: {}
            });

            const { selectGroupMemberUserId } = useGroupModerationData(deps);
            await selectGroupMemberUserId('some_input');

            expect(deps.groupRequest.getGroupMember).toHaveBeenCalledWith({
                groupId: 'grp_test',
                userId: 'some_input'
            });
        });

        test('does nothing with empty input', async () => {
            const deps = createDeps();
            const { selectGroupMemberUserId } = useGroupModerationData(deps);
            await selectGroupMemberUserId('');

            expect(deps.groupRequest.getGroupMember).not.toHaveBeenCalled();
        });
    });

    describe('addGroupMemberToSelection', () => {
        test('uses group member data when available', async () => {
            const deps = createDeps();
            const member = { userId: 'usr_1', user: { displayName: 'Alice' } };
            deps.groupRequest.getGroupMember.mockResolvedValue({
                json: member,
                params: {}
            });
            deps.applyGroupMember.mockReturnValue(member);

            const { addGroupMemberToSelection } = useGroupModerationData(deps);
            await addGroupMemberToSelection('usr_1');

            expect(deps.selection.setSelectedUsers).toHaveBeenCalledWith('usr_1', member);
            expect(queryRequest.fetch).not.toHaveBeenCalled();
        });

        test('falls back to user API when member has no user object', async () => {
            const deps = createDeps();
            deps.groupRequest.getGroupMember.mockResolvedValue({
                json: { userId: 'usr_1' },
                params: {}
            });
            deps.applyGroupMember.mockReturnValue({ userId: 'usr_1' });
            queryRequest.fetch.mockResolvedValue({
                json: { id: 'usr_1', displayName: 'Alice' }
            });

            const { addGroupMemberToSelection } = useGroupModerationData(deps);
            await addGroupMemberToSelection('usr_1');

            expect(queryRequest.fetch).toHaveBeenCalledWith('user.dialog', {
                userId: 'usr_1'
            });
            expect(deps.selection.setSelectedUsers).toHaveBeenCalledWith(
                'usr_1',
                expect.objectContaining({
                    userId: 'usr_1',
                    displayName: 'Alice'
                })
            );
        });
    });

    describe('resetData', () => {
        test('clears all table data and search state', () => {
            const deps = createDeps();
            deps.tables.members.data = [{ userId: 'usr_1' }];
            deps.tables.bans.data = [{ userId: 'usr_2' }];

            const { resetData, memberSearch } = useGroupModerationData(deps);
            memberSearch.value = 'test';
            resetData();

            expect(deps.tables.members.data).toHaveLength(0);
            expect(deps.tables.bans.data).toHaveLength(0);
            expect(deps.tables.invites.data).toHaveLength(0);
            expect(deps.tables.joinRequests.data).toHaveLength(0);
            expect(deps.tables.blocked.data).toHaveLength(0);
            expect(deps.tables.logs.data).toHaveLength(0);
            expect(memberSearch.value).toBe('');
        });
    });

    describe('member search / sort / filter', () => {
        afterEach(() => {
            vi.useRealTimers();
        });

        test('groupMembersSearch clears table when search is too short', () => {
            const deps = createDeps();
            deps.tables.members.data = [{ userId: 'usr_1' }];

            const { groupMembersSearch, memberSearch, isGroupMembersLoading } = useGroupModerationData(deps);
            memberSearch.value = 'ab';
            groupMembersSearch();

            expect(deps.tables.members.data).toHaveLength(0);
            expect(isGroupMembersLoading.value).toBe(false);
        });

        test('collapses rapid input into a single API call with the latest query', async () => {
            vi.useFakeTimers();
            const deps = createDeps();
            deps.groupRequest.getGroupMembersSearch.mockResolvedValue({
                json: { results: [{ userId: 'usr_1' }] },
                params: { groupId: 'grp_test' }
            });

            const { groupMembersSearch, memberSearch } = useGroupModerationData(deps);
            memberSearch.value = 'joh';
            groupMembersSearch();
            memberSearch.value = 'john';
            groupMembersSearch();
            memberSearch.value = 'johnny';
            groupMembersSearch();

            expect(deps.groupRequest.getGroupMembersSearch).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(200);

            expect(deps.groupRequest.getGroupMembersSearch).toHaveBeenCalledTimes(1);
            expect(deps.groupRequest.getGroupMembersSearch).toHaveBeenCalledWith({
                groupId: 'grp_test',
                query: 'johnny',
                n: 100,
                offset: 0
            });
        });

        test('ignores stale responses after the query changed', async () => {
            vi.useFakeTimers();
            const deps = createDeps();
            let resolveFirst;
            deps.groupRequest.getGroupMembersSearch
                .mockImplementationOnce(
                    () =>
                        new Promise((resolve) => {
                            resolveFirst = resolve;
                        })
                )
                .mockResolvedValueOnce({
                    json: { results: [{ userId: 'usr_new' }] },
                    params: { groupId: 'grp_test' }
                });

            const { groupMembersSearch, memberSearch } = useGroupModerationData(deps);
            memberSearch.value = 'john';
            groupMembersSearch();
            await vi.advanceTimersByTimeAsync(200); // first request for "john" stays pending

            memberSearch.value = 'johnny';
            groupMembersSearch();
            await vi.advanceTimersByTimeAsync(200); // second request for "johnny" resolves

            expect(deps.tables.members.data).toEqual([{ userId: 'usr_new', $selected: false }]);

            resolveFirst({
                json: { results: [{ userId: 'usr_stale' }] },
                params: { groupId: 'grp_test' }
            });
            await vi.advanceTimersByTimeAsync(0);

            expect(deps.tables.members.data).toEqual([{ userId: 'usr_new', $selected: false }]);
        });

        test('loads remaining member pages when search finds no matches', async () => {
            vi.useFakeTimers();
            const deps = createDeps();
            deps.groupRequest.getGroupMember.mockResolvedValue({
                json: null,
                params: {}
            });
            const firstPage = Array.from({ length: 100 }, (_, i) => ({
                userId: `usr_page1_${i}`,
                user: { displayName: `Test User ${i}` }
            }));
            deps.groupRequest.getGroupMembers
                .mockResolvedValueOnce({
                    json: firstPage,
                    params: { groupId: 'grp_test', n: 100, offset: 0 }
                })
                .mockResolvedValue({
                    json: [{ userId: 'usr_1', user: { displayName: 'Jamie Doe' } }],
                    params: { groupId: 'grp_test', n: 100, offset: 100 }
                });

            const { setGroupMemberSortOrder, groupMembersSearch, memberSearch } = useGroupModerationData(deps);
            await setGroupMemberSortOrder({ id: 'x', name: 'sort', value: 'joinedAt:asc' }); // loads first page

            memberSearch.value = 'jam';
            deps.groupRequest.getGroupMembersSearch.mockResolvedValue({
                json: { results: [] },
                params: { groupId: 'grp_test' }
            });
            groupMembersSearch();
            await vi.advanceTimersByTimeAsync(200); // debounced search fires, no matches anywhere
            await vi.advanceTimersByTimeAsync(1000); // next member page loads and finds a match

            expect(deps.tables.members.data).toEqual([
                { userId: 'usr_1', user: { displayName: 'Jamie Doe' }, $selected: false }
            ]);
            expect(memberSearch.value).toBe('jam');
            expect(deps.groupRequest.getGroupMembers).toHaveBeenCalledTimes(2);
        });

        test('setGroupMemberSortOrder does nothing when sort is the same', async () => {
            const deps = createDeps();
            deps.groupRequest.getGroupMember.mockResolvedValue({
                json: null,
                params: {}
            });

            const { setGroupMemberSortOrder, memberSortOrder } = useGroupModerationData(deps);
            const currentSort = memberSortOrder.value;
            await setGroupMemberSortOrder(currentSort);

            // getGroupMember should not have been called since sort didn't change
            expect(deps.groupRequest.getGroupMember).not.toHaveBeenCalled();
        });

        test('setGroupMemberFilter does nothing when filter is the same', async () => {
            const deps = createDeps();

            const { setGroupMemberFilter, memberFilter } = useGroupModerationData(deps);
            const currentFilter = memberFilter.value;
            await setGroupMemberFilter(currentFilter);

            expect(deps.groupRequest.getGroupMember).not.toHaveBeenCalled();
        });
    });

    describe('loadAllGroupMembers', () => {
        test('does nothing when already loading', async () => {
            const deps = createDeps();
            const { loadAllGroupMembers, isGroupMembersLoading } = useGroupModerationData(deps);
            isGroupMembersLoading.value = true;

            await loadAllGroupMembers();

            expect(deps.groupRequest.getGroupMember).not.toHaveBeenCalled();
        });
    });
});
