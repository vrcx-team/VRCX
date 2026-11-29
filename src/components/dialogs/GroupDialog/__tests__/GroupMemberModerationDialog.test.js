import { describe, expect, test, vi } from 'vitest';
import { flushPromises, shallowMount } from '@vue/test-utils';
import { ref } from 'vue';

const mocks = vi.hoisted(() => ({
    groupStore: {},
    getAllGroupInvitesAndJoinRequests: vi.fn(),
    getAllGroupLogs: vi.fn()
}));

vi.mock('pinia', async (i) => ({ ...(await i()), storeToRefs: (s) => s }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (k) => k }) }));
vi.mock('../../../../stores', () => ({
    useAppearanceSettingsStore: () => ({ randomUserColours: ref(false), tablePageSizes: [10] }),
    useGalleryStore: () => ({}),
    useGroupStore: () => mocks.groupStore,
    useUserStore: () => ({ currentUser: ref({}) })
}));
vi.mock('../../../../coordinators/groupCoordinator', () => ({
    applyGroupMember: vi.fn(),
    handleGroupMember: vi.fn(),
    handleGroupMemberProps: vi.fn()
}));
vi.mock('../../../../coordinators/userCoordinator', () => ({ showUserDialog: vi.fn() }));
vi.mock('../../../../composables/useUserDisplay', () => ({ useUserDisplay: () => ({}) }));
vi.mock('../../../../api', () => ({ groupRequest: {} }));
vi.mock('../useGroupBatchOperations', () => ({ useGroupBatchOperations: () => ({}) }));
vi.mock('../useGroupModerationSelection', () => ({ useGroupModerationSelection: () => ({}) }));
vi.mock('../useGroupModerationData', () => ({
    useGroupModerationData: () => ({
        addGroupMemberToSelection: vi.fn(),
        getAllGroupInvitesAndJoinRequests: mocks.getAllGroupInvitesAndJoinRequests,
        getAllGroupLogs: mocks.getAllGroupLogs
    })
}));

import GroupMemberModerationDialog from '../GroupMemberModerationDialog.vue';

function mountDialog() {
    mocks.groupStore.groupDialog = ref({});
    mocks.groupStore.groupMemberModeration = ref({
        id: 'grp_a',
        activeTab: 'members',
        groupRef: {},
        tables: {
            members: {},
            bans: {},
            invites: {},
            logs: {
                eventTypes: [],
                startDate: '',
                endDate: '',
                targetIds: [],
                targetDisplayName: '',
                actorIds: ['usr_2'],
                actorDisplayName: 'Mod'
            }
        },
        selectedUsers: new Map()
    });
    return shallowMount(GroupMemberModerationDialog, {
        global: {
            stubs: {
                TabsUnderline: {
                    template: '<div><slot name="members" /><slot name="logs" /></div>'
                }
            }
        }
    });
}

describe('GroupMemberModerationDialog.vue', () => {
    test('loads invites once when an explicit invite open arrives on the invites tab', async () => {
        mountDialog();
        const D = mocks.groupStore.groupMemberModeration.value;

        D.groupRef = { id: 'grp_a' };
        await flushPromises();
        expect(mocks.getAllGroupInvitesAndJoinRequests).not.toHaveBeenCalled();

        D.loadInvitesOnOpen = true;
        D.activeTab = 'invites';
        D.groupRef = { id: 'grp_a' };
        await flushPromises();
        expect(mocks.getAllGroupInvitesAndJoinRequests).toHaveBeenCalledWith('grp_a');
        expect(D.loadInvitesOnOpen).toBe(false);

        // Breadcrumb Back: same group, invites tab restored, no explicit invite open.
        D.groupRef = { id: 'grp_a' };
        await flushPromises();
        expect(mocks.getAllGroupInvitesAndJoinRequests).toHaveBeenCalledTimes(1);
    });

    test('show-history switches to logs filtered by the user only', async () => {
        const wrapper = mountDialog();

        wrapper.findComponent({ name: 'GroupModerationMembersTab' }).vm.$emit('show-history', 'usr_1', 'Bob');
        await flushPromises();

        const D = mocks.groupStore.groupMemberModeration.value;
        expect(D.activeTab).toBe('logs');
        expect(D.tables.logs.targetDisplayName).toBe('Bob');
        expect(D.tables.logs.targetIds).toEqual(['usr_1']);
        expect(D.tables.logs.actorIds).toEqual([]);
        expect(D.tables.logs.actorDisplayName).toBe('');
        expect(mocks.getAllGroupLogs).toHaveBeenCalledWith('grp_a');
    });
});
