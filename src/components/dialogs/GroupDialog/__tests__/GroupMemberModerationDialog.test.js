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

const LogsTabStub = {
    name: 'GroupModerationLogsTab',
    setup(_, { expose }) {
        const targetIds = ref([]);
        expose({
            selectedAuditLogTypes: [],
            startDate: undefined,
            endDate: undefined,
            targetIds,
            setTargetUser: (userId) => (targetIds.value = [userId])
        });
    },
    template: '<div />'
};

function mountDialog() {
    mocks.groupStore.groupDialog = ref({});
    mocks.groupStore.groupMemberModeration = ref({
        id: 'grp_a',
        activeTab: 'members',
        groupRef: {},
        tables: { members: {}, bans: {}, invites: {}, logs: {} },
        selectedUsers: new Map()
    });
    return shallowMount(GroupMemberModerationDialog, {
        global: {
            stubs: {
                TabsUnderline: {
                    template: '<div><slot name="members" /><slot name="logs" /></div>'
                },
                GroupModerationLogsTab: LogsTabStub
            }
        }
    });
}

describe('GroupMemberModerationDialog.vue', () => {
    test('loads invites and join requests when the group arrives on the invites tab', async () => {
        mountDialog();
        const D = mocks.groupStore.groupMemberModeration.value;
        mocks.getAllGroupInvitesAndJoinRequests.mockClear();

        D.activeTab = 'invites';
        D.groupRef = { id: 'grp_a' };
        await flushPromises();

        expect(mocks.getAllGroupInvitesAndJoinRequests).toHaveBeenCalledWith('grp_a');
    });

    test('show-history switches to logs filtered by the user', async () => {
        const wrapper = mountDialog();

        wrapper.findComponent({ name: 'GroupModerationMembersTab' }).vm.$emit('show-history', 'usr_1', 'Bob');
        await flushPromises();

        expect(mocks.groupStore.groupMemberModeration.value.activeTab).toBe('logs');
        expect(mocks.getAllGroupLogs).toHaveBeenCalledWith('grp_a', [], {
            startDate: undefined,
            endDate: undefined,
            targetIds: ['usr_1']
        });
    });
});
