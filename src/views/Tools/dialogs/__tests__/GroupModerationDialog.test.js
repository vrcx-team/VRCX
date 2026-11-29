import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    groupStore: { currentUserGroups: { __v_isRef: true, value: new Map() } },
    getGroupJoinRequests: vi.fn(),
    showGroupMemberModerationDialog: vi.fn()
}));

vi.mock('pinia', async (i) => ({ ...(await i()), storeToRefs: (s) => s }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (k) => k }) }));
vi.mock('../../../../stores', () => ({ useGroupStore: () => mocks.groupStore }));
vi.mock('../../../../api', () => ({ groupRequest: { getGroupJoinRequests: mocks.getGroupJoinRequests } }));
vi.mock('../../../../coordinators/groupCoordinator', () => ({
    showGroupMemberModerationDialog: mocks.showGroupMemberModerationDialog
}));
vi.mock('@/components/ui/dialog', () => ({
    Dialog: { template: '<div><slot /></div>' },
    DialogContent: { template: '<div><slot /></div>' },
    DialogHeader: { template: '<div><slot /></div>' },
    DialogTitle: { template: '<h2><slot /></h2>' }
}));
vi.mock('@/components/ui/avatar', () => ({
    Avatar: { template: '<div><slot /></div>' },
    AvatarFallback: { template: '<div><slot /></div>' },
    AvatarImage: { template: '<img />' }
}));
vi.mock('@/components/ui/button', () => ({
    Button: { emits: ['click'], template: '<button @click="$emit(\'click\')"><slot /></button>' }
}));
vi.mock('@/components/ui/data-table', () => ({ DataTableEmpty: { template: '<div data-testid="empty" />' } }));
vi.mock('@/components/ui/input-group', () => ({
    InputGroupSearch: {
        props: ['modelValue'],
        emits: ['update:modelValue'],
        template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
    }
}));

import GroupModerationDialog from '../GroupModerationDialog.vue';

const group = (id, permissions) => ({ id, name: id, myMember: { permissions } });

async function mountDialog() {
    const wrapper = mount(GroupModerationDialog, {
        props: { visible: false },
        global: { stubs: { TooltipWrapper: { template: '<div><slot /></div>' } } }
    });
    await wrapper.setProps({ visible: true });
    await flushPromises();
    return wrapper;
}

describe('GroupModerationDialog.vue', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('loads join request counts for groups with invite permission, capped at 100+', async () => {
        mocks.groupStore.currentUserGroups.value = new Map([
            ['grp_full', group('grp_full', ['group-invites-manage'])],
            ['grp_few', group('grp_few', ['*'])],
            ['grp_bans', group('grp_bans', ['group-bans-manage'])],
            ['grp_member', group('grp_member', [])]
        ]);
        mocks.getGroupJoinRequests.mockImplementation(({ groupId }) =>
            Promise.resolve({ json: new Array(groupId === 'grp_full' ? 100 : 3).fill({}) })
        );

        const wrapper = await mountDialog();

        expect(mocks.getGroupJoinRequests.mock.calls.map(([p]) => p.groupId)).toEqual(['grp_full', 'grp_few']);
        expect(wrapper.text()).not.toContain('grp_member');
        const counts = wrapper.findAll('[data-testid="join-request-count"]');
        expect(counts.map((c) => c.text())).toEqual(['100+', '3']);

        await counts[1].trigger('click');
        expect(mocks.showGroupMemberModerationDialog).toHaveBeenCalledWith('grp_few', '', 'join');
    });

    it('filters groups by name without re-fetching counts', async () => {
        mocks.groupStore.currentUserGroups.value = new Map([
            ['grp_alpha', group('grp_alpha', ['*'])],
            ['grp_beta', group('grp_beta', ['*'])]
        ]);
        mocks.getGroupJoinRequests.mockResolvedValue({ json: [] });

        const wrapper = await mountDialog();

        await wrapper.find('input').setValue(' ALP ');
        await flushPromises();

        expect(wrapper.text()).toContain('grp_alpha');
        expect(wrapper.text()).not.toContain('grp_beta');
        expect(mocks.getGroupJoinRequests).toHaveBeenCalledTimes(2);
    });

    it('ignores a load that finishes after the dialog was closed and reopened', async () => {
        mocks.groupStore.currentUserGroups.value = new Map([['grp_a', group('grp_a', ['*'])]]);
        let resolveOld;
        let resolveNew;
        mocks.getGroupJoinRequests
            .mockReturnValueOnce(new Promise((resolve) => (resolveOld = resolve)))
            .mockReturnValueOnce(new Promise((resolve) => (resolveNew = resolve)));

        const wrapper = await mountDialog();
        await wrapper.setProps({ visible: false });
        await wrapper.setProps({ visible: true });
        resolveOld({ json: new Array(5).fill({}) });
        await flushPromises();

        expect(wrapper.find('[data-testid="join-request-count"]').exists()).toBe(false);
        expect(wrapper.find('button').attributes('disabled')).toBeDefined();

        resolveNew({ json: new Array(2).fill({}) });
        await flushPromises();

        expect(wrapper.find('[data-testid="join-request-count"]').text()).toBe('2');
        expect(wrapper.find('button').attributes('disabled')).toBeUndefined();
    });
});
