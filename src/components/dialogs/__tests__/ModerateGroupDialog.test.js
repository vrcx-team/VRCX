import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    showGroupMemberModerationDialog: vi.fn(),
    currentUserGroups: { __v_isRef: true, value: new Map() },
    moderateGroupDialog: { __v_isRef: true, value: {} }
}));

vi.mock('pinia', async (i) => ({ ...(await i()), storeToRefs: (s) => s }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (k) => k }) }));
vi.mock('../../../composables/useUserDisplay', () => ({ useUserDisplay: () => ({ userImage: () => '' }) }));
vi.mock('../../../stores', () => ({
    useGroupStore: () => ({
        currentUserGroups: mocks.currentUserGroups,
        moderateGroupDialog: mocks.moderateGroupDialog
    })
}));
vi.mock('../../../api', () => ({ queryRequest: { fetch: vi.fn(async () => ({ ref: {} })) } }));
vi.mock('../../../coordinators/groupCoordinator', () => ({
    showGroupMemberModerationDialog: (...a) => mocks.showGroupMemberModerationDialog(...a)
}));
vi.mock('@/components/ui/dialog', () => ({
    Dialog: { template: '<div><slot /></div>' },
    DialogContent: { template: '<div><slot /></div>' },
    DialogHeader: { template: '<div><slot /></div>' },
    DialogTitle: { template: '<div><slot /></div>' },
    DialogFooter: { template: '<div><slot /></div>' }
}));
vi.mock('@/components/ui/button', () => ({
    Button: {
        props: ['disabled'],
        emits: ['click'],
        template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>'
    }
}));
vi.mock('../../ui/virtual-combobox', () => ({ VirtualCombobox: { template: '<div />' } }));

import ModerateGroupDialog from '../ModerateGroupDialog.vue';

function mountDialog(permissions) {
    mocks.showGroupMemberModerationDialog.mockClear();
    mocks.currentUserGroups.value = new Map([['grp_a', { id: 'grp_a', myMember: { permissions } }]]);
    mocks.moderateGroupDialog.value = {
        visible: true,
        groupId: 'grp_a',
        userId: 'usr_1',
        userObject: { id: 'usr_1', displayName: 'Bob' }
    };
    const wrapper = mount(ModerateGroupDialog);
    const historyButton = wrapper
        .findAll('button')
        .find((b) => b.text() === 'dialog.group_member_moderation.group_history');
    return { wrapper, historyButton };
}

describe('ModerateGroupDialog.vue', () => {
    it('opens the group history for the user and closes itself', async () => {
        const { historyButton } = mountDialog(['group-audit-view']);

        expect(historyButton.attributes('disabled')).toBeUndefined();
        await historyButton.trigger('click');

        expect(mocks.showGroupMemberModerationDialog).toHaveBeenCalledWith('grp_a', '', '', {
            id: 'usr_1',
            displayName: 'Bob'
        });
        expect(mocks.moderateGroupDialog.value.visible).toBe(false);
    });

    it('disables group history without group-audit-view', () => {
        const { historyButton } = mountDialog(['group-members-manage']);

        expect(historyButton.attributes('disabled')).toBeDefined();
    });
});
