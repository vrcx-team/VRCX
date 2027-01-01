import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    isAgeGatedInstancesVisible: { value: true },
    groupInstances: {
        value: [
            {
                group: {
                    groupId: 'grp_1',
                    name: 'Group One',
                    iconUrl: 'https://example.com/icon.png'
                },
                instance: {
                    id: 'inst_1',
                    ownerId: 'usr_owner',
                    userCount: 1,
                    capacity: 16,
                    location: 'wrld_1:123'
                }
            }
        ]
    },
    sortGroupInstancesByInGame: (a, b) => a[0].group.name.localeCompare(b[0].group.name),
    showLaunchDialog: vi.fn(),
    checkCanInviteSelf: vi.fn(() => true),
    selfInvite: vi.fn().mockResolvedValue({}),
    showGroupDialog: vi.fn(),
    toastSuccess: vi.fn()
}));

vi.mock('pinia', async (i) => ({ ...(await i()), storeToRefs: (s) => s }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (k) => k }) }));

vi.mock('@tanstack/vue-virtual', () => ({
    useVirtualizer: (optionsRef) => ({
        value: {
            getVirtualItems: () =>
                Array.from({ length: optionsRef.value.count }, (_, index) => ({
                    index,
                    key: optionsRef.value.getItemKey(index),
                    start: index * 52
                })),
            getTotalSize: () => optionsRef.value.count * 52,
            measure: vi.fn(),
            measureElement: vi.fn()
        }
    })
}));

vi.mock('../../../../stores', () => ({
    useAppearanceSettingsStore: () => ({
        isAgeGatedInstancesVisible: mocks.isAgeGatedInstancesVisible
    }),
    useGroupStore: () => ({
        sortGroupInstancesByInGame: mocks.sortGroupInstancesByInGame,
        groupInstances: mocks.groupInstances
    }),
    useLaunchStore: () => ({
        showLaunchDialog: (...a) => mocks.showLaunchDialog(...a)
    })
}));

vi.mock('../../../../composables/useInviteChecks', () => ({
    useInviteChecks: () => ({
        checkCanInviteSelf: (...a) => mocks.checkCanInviteSelf(...a)
    })
}));

vi.mock('../../../../shared/utils', () => ({
    convertFileUrlToImageUrl: (url) => `${url}?small`,
    parseLocation: (location) => ({
        isRealInstance: !!location,
        worldId: location.split(':')[0],
        instanceId: location.split(':')[1]
    })
}));

vi.mock('../../../../coordinators/groupCoordinator', () => ({
    showGroupDialog: (...a) => mocks.showGroupDialog(...a)
}));

vi.mock('../../../../api', () => ({
    instanceRequest: {
        selfInvite: (...a) => mocks.selfInvite(...a)
    }
}));

vi.mock('vue-sonner', () => ({
    toast: {
        success: (...a) => mocks.toastSuccess(...a)
    }
}));

vi.mock('../../../../components/ui/context-menu', () => ({
    ContextMenu: { template: '<div><slot /></div>' },
    ContextMenuTrigger: { template: '<div><slot /></div>' },
    ContextMenuContent: { template: '<div><slot /></div>' },
    ContextMenuItem: {
        emits: ['click'],
        props: ['disabled'],
        template: '<button data-testid="ctx-item" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>'
    }
}));

vi.mock('../../../../components/BackToTop.vue', () => ({
    default: { template: '<div data-testid="back-to-top" />' }
}));

vi.mock('../../../../components/Location.vue', () => ({
    default: {
        props: ['location'],
        template: '<span data-testid="location">{{ location }}</span>'
    }
}));

vi.mock('lucide-vue-next', () => ({
    ChevronDown: { template: '<i />' },
    Users: { template: '<i />' }
}));

import GroupsSidebar from '../GroupsSidebar.vue';

describe('GroupsSidebar.vue', () => {
    beforeEach(() => {
        mocks.showLaunchDialog.mockClear();
        mocks.selfInvite.mockClear();
        mocks.showGroupDialog.mockClear();
        mocks.toastSuccess.mockClear();
    });

    it.each([false, true])('filters instances before counting rows (show age-gated: %s)', (visible) => {
        const original = mocks.groupInstances.value;
        const { group, instance } = original[0];
        mocks.isAgeGatedInstancesVisible.value = visible;
        mocks.groupInstances.value = [
            ...original,
            { group, instance: { ...instance, id: 'inst_2', ageGate: true, location: 'wrld_2:456' } },
            {
                group: { groupId: 'grp_2', name: 'Group Two' },
                instance: { ...instance, id: 'inst_3', location: 'wrld_3:789~ageGate' }
            }
        ];
        try {
            const wrapper = mount(GroupsSidebar);
            const locations = wrapper.findAll('[data-testid="location"]').map((row) => row.text());
            expect(locations).toEqual(visible ? ['wrld_1:123', 'wrld_2:456', 'wrld_3:789~ageGate'] : ['wrld_1:123']);
            expect(wrapper.text()).toContain(`Group One – ${visible ? 2 : 1}`);
            expect(wrapper.text().includes('Group Two')).toBe(visible);
            expect(wrapper.findAll('[data-testid="ctx-item"]')).toHaveLength(visible ? 6 : 2);
        } finally {
            mocks.groupInstances.value = original;
            mocks.isAgeGatedInstancesVisible.value = true;
        }
    });

    it('renders group rows and handles launch/self-invite actions', async () => {
        const wrapper = mount(GroupsSidebar);

        expect(wrapper.text()).toContain('Group One');

        await wrapper.get('[data-testid="location"]').trigger('click');
        expect(mocks.showGroupDialog).toHaveBeenCalledWith('usr_owner');

        const items = wrapper.findAll('[data-testid="ctx-item"]');
        await items[0].trigger('click');
        expect(mocks.showLaunchDialog).toHaveBeenCalledWith('wrld_1:123');

        await items[1].trigger('click');
        await Promise.resolve();
        expect(mocks.selfInvite).toHaveBeenCalledWith({
            worldId: 'wrld_1',
            instanceId: '123'
        });
        expect(mocks.toastSuccess).toHaveBeenCalledWith('message.invite.self_sent');
    });
});
