import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createTestingPinia } from '@pinia/testing';
import { mount } from '@vue/test-utils';

// ─── Mocks ───────────────────────────────────────────────────────────

vi.mock('vue-i18n', () => ({
    useI18n: () => ({
        t: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
        locale: require('vue').ref('en')
    }),
    createI18n: () => ({
        global: { t: (key) => key, locale: require('vue').ref('en') },
        install: vi.fn()
    })
}));

vi.mock('../../../../plugins/router', () => {
    const { ref } = require('vue');
    return {
        router: {
            beforeEach: vi.fn(),
            push: vi.fn(),
            replace: vi.fn(),
            currentRoute: ref({ path: '/', name: '', meta: {} }),
            isReady: vi.fn().mockResolvedValue(true)
        },
        initRouter: vi.fn()
    };
});
vi.mock('vue-router', async (importOriginal) => {
    const actual = await importOriginal();
    const { ref } = require('vue');
    return {
        ...actual,
        useRouter: vi.fn(() => ({
            push: vi.fn(),
            replace: vi.fn(),
            currentRoute: ref({ path: '/', name: '', meta: {} })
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

import { flushPromises } from '@vue/test-utils';

import UserDialogGroupsTab from '../UserDialogGroupsTab.vue';
import { useGroupStore, useModalStore, useUserStore } from '../../../../stores';
import { userDialogGroupSortingOptions } from '../../../../shared/constants';

// ─── Helpers ─────────────────────────────────────────────────────────

const GROUPS = [
    { id: 'grp_c', name: 'Charlie', memberCount: 3, privacy: 'default', myMember: { visibility: 'hidden' } },
    { id: 'grp_a', name: 'Alpha', memberCount: 1, privacy: 'default', myMember: { visibility: 'visible' } },
    { id: 'grp_b', name: 'Bravo', memberCount: 2, privacy: 'default', myMember: { visibility: 'friends' } }
];
const SAVED_ORDER = ['grp_c', 'grp_a', 'grp_b'];

let setRegistryKey;
const originalAppApi = globalThis.AppApi;

async function mountOwnProfile() {
    const pinia = createTestingPinia({ stubActions: false });
    const userStore = useUserStore(pinia);
    userStore.$patch({
        currentUser: { id: 'usr_me' },
        userDialog: {
            id: 'usr_me',
            groupSorting: userDialogGroupSortingOptions.inGame,
            userGroups: {
                groups: GROUPS,
                ownGroups: [],
                mutualGroups: [],
                remainingGroups: [...GROUPS]
            }
        }
    });
    const groupStore = useGroupStore(pinia);
    GROUPS.forEach((g) => groupStore.currentUserGroups.set(g.id, { ...g, myMember: { ...g.myMember } }));
    const wrapper = mount(UserDialogGroupsTab, { global: { plugins: [pinia] } });
    return { wrapper, userStore, modalStore: useModalStore(pinia) };
}

/**
 * @param wrapper
 * @param text
 */
function buttonWithText(wrapper, text) {
    return wrapper.findAll('button').find((b) => b.text() === text);
}

/**
 * @param wrapper
 */
async function enterEditMode(wrapper) {
    await buttonWithText(wrapper, 'dialog.user.groups.edit_mode').trigger('click');
    await flushPromises();
}

/**
 * @param wrapper
 */
function editRowNames(wrapper) {
    return wrapper.findAll('span.font-medium').map((el) => el.text());
}

/**
 * @param wrapper
 */
function moveButtons(wrapper) {
    return wrapper.findAll('button[aria-label="dialog.vrcx_updater.download"]');
}

// ─── Tests ───────────────────────────────────────────────────────────

describe('UserDialogGroupsTab.vue', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        setRegistryKey = vi.fn().mockResolvedValue(undefined);
        const getRegistryKey = vi.fn().mockResolvedValue(JSON.stringify(SAVED_ORDER));
        globalThis.AppApi = new Proxy(
            {
                SetVRChatRegistryKey: setRegistryKey,
                GetVRChatRegistryKey: getRegistryKey,
                GetVRChatRegistryKeyString: getRegistryKey
            },
            { get: (target, prop) => target[prop] ?? (() => Promise.resolve('')) }
        );
    });

    afterEach(() => {
        globalThis.AppApi = originalAppApi;
    });

    test('edit mode opens in in-game order with search and move buttons', async () => {
        const { wrapper } = await mountOwnProfile();
        await enterEditMode(wrapper);

        expect(wrapper.find('input').exists()).toBe(true);
        expect(editRowNames(wrapper)).toEqual(['Charlie', 'Alpha', 'Bravo']);
        expect(moveButtons(wrapper)).toHaveLength(GROUPS.length * 2);
        expect(buttonWithText(wrapper, 'dialog.user.groups.reset_order')).toBeUndefined();
    });

    test('search filters the edit list, hides move buttons and clears the selection', async () => {
        const { wrapper } = await mountOwnProfile();
        await enterEditMode(wrapper);

        await buttonWithText(wrapper, 'dialog.group.actions.select_all').trigger('click');
        await flushPromises();
        expect(buttonWithText(wrapper, 'dialog.group.actions.deselect_all')).toBeDefined();

        await wrapper.find('input').setValue('al');
        await flushPromises();

        expect(editRowNames(wrapper)).toEqual(['Alpha']);
        expect(moveButtons(wrapper)).toHaveLength(0);
        expect(buttonWithText(wrapper, 'dialog.group.actions.select_all')).toBeDefined();
        expect(buttonWithText(wrapper, 'dialog.user.groups.reset_order')).toBeUndefined();
    });

    test('sorting by name hides move buttons; Reset Order saves the sorted order after confirm', async () => {
        const { wrapper, userStore, modalStore } = await mountOwnProfile();
        await enterEditMode(wrapper);

        userStore.userDialog.groupSorting = userDialogGroupSortingOptions.alphabetical;
        await flushPromises();
        expect(editRowNames(wrapper)).toEqual(['Alpha', 'Bravo', 'Charlie']);
        expect(moveButtons(wrapper)).toHaveLength(0);

        const confirm = vi.spyOn(modalStore, 'confirm').mockResolvedValue({ ok: true });
        await buttonWithText(wrapper, 'dialog.user.groups.reset_order').trigger('click');
        await flushPromises();

        expect(confirm).toHaveBeenCalledOnce();
        expect(setRegistryKey).toHaveBeenCalledWith(
            'VRC_GROUP_ORDER_usr_me',
            JSON.stringify(['grp_a', 'grp_b', 'grp_c']),
            3
        );
        expect(userStore.userDialog.groupSorting.value).toBe('inGame');
        expect(moveButtons(wrapper)).toHaveLength(GROUPS.length * 2);
    });

    test('Reset Order does nothing when the confirm is cancelled', async () => {
        const { wrapper, userStore, modalStore } = await mountOwnProfile();
        await enterEditMode(wrapper);
        userStore.userDialog.groupSorting = userDialogGroupSortingOptions.alphabetical;
        await flushPromises();

        vi.spyOn(modalStore, 'confirm').mockResolvedValue({ ok: false });
        await buttonWithText(wrapper, 'dialog.user.groups.reset_order').trigger('click');
        await flushPromises();

        expect(setRegistryKey).not.toHaveBeenCalled();
        expect(userStore.userDialog.groupSorting.value).toBe('alphabetical');
    });

    test('Group by visibility splits joined groups into sections', async () => {
        const { wrapper } = await mountOwnProfile();
        expect(wrapper.text()).not.toContain('dialog.group.actions.visibility_friends');

        await wrapper.find('label button').trigger('click');
        await flushPromises();

        const text = wrapper.text();
        const everyone = text.indexOf('dialog.group.actions.visibility_everyone');
        const friends = text.indexOf('dialog.group.actions.visibility_friends');
        const hidden = text.indexOf('dialog.group.actions.visibility_hidden');
        expect(everyone).toBeGreaterThan(-1);
        expect(friends).toBeGreaterThan(everyone);
        expect(hidden).toBeGreaterThan(friends);
    });
});
