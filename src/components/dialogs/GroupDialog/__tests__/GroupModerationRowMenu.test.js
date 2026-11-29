import { describe, expect, test, vi } from 'vitest';
import { mount } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    showModerationReportDialog: vi.fn()
}));

vi.mock('@/stores', () => ({
    useModerationStore: () => ({ showModerationReportDialog: mocks.showModerationReportDialog })
}));

vi.mock('vue-i18n', () => ({
    useI18n: () => ({ t: (key) => key })
}));

vi.mock('@/components/ui/context-menu', () => ({
    ContextMenuContent: { template: '<div><slot /></div>' },
    ContextMenuItem: {
        props: ['disabled'],
        emits: ['click'],
        template: '<button class="menu-item" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>'
    }
}));

import GroupModerationRowMenu from '../GroupModerationRowMenu.vue';

function mountMenu(permissions) {
    return mount(GroupModerationRowMenu, {
        props: {
            member: { userId: 'usr_1', user: { displayName: 'Alice' } },
            groupRef: { myMember: { permissions } }
        }
    });
}

describe('GroupModerationRowMenu.vue', () => {
    test('history emits show-history and report opens the report dialog', async () => {
        const wrapper = mountMenu(['group-audit-view']);
        const [history, report] = wrapper.findAll('.menu-item');

        await history.trigger('click');
        expect(wrapper.emitted('show-history')).toEqual([['usr_1', 'Alice']]);

        await report.trigger('click');
        expect(mocks.showModerationReportDialog).toHaveBeenCalledWith({
            type: 'user',
            contentId: 'usr_1',
            contentName: 'Alice'
        });
    });

    test('history is disabled without group-audit-view', () => {
        const wrapper = mountMenu([]);
        expect(wrapper.findAll('.menu-item')[0].attributes('disabled')).toBeDefined();
    });
});
