import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import { ref } from 'vue';

const saved = vi.hoisted(() => new Map());

vi.mock('../../plugins/router', () => ({
    router: { beforeEach: vi.fn(), currentRoute: ref({ path: '/', name: '', params: {}, meta: {} }) },
    initRouter: vi.fn()
}));
vi.mock('vue-router', async (importOriginal) => ({
    ...(await importOriginal()),
    useRouter: () => ({ currentRoute: ref({ path: '/', name: '', params: {}, meta: {} }) })
}));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal()),
    useI18n: () => ({ t: (key) => key, locale: ref('en') })
}));
vi.mock('../../plugins/interopApi', () => ({ initInteropApi: vi.fn() }));
vi.mock('../../services/database', () => ({
    database: new Proxy({}, { get: () => vi.fn().mockResolvedValue(null) })
}));
vi.mock('../../services/config', () => {
    const config = {
        getString: async (key, defaultValue) => saved.get(key) ?? defaultValue,
        setString: (key, value) => saved.set(key, value)
    };
    return {
        default: new Proxy(config, { get: (target, key) => target[key] ?? ((_key, defaultValue) => defaultValue) })
    };
});
vi.mock('../../services/jsonStorage', () => ({ default: vi.fn() }));
vi.mock('../../services/watchState', () => ({ watchState: {} }));
vi.mock('../../views/Feed/Feed.vue', () => ({ default: { template: '<div />' } }));
vi.mock('../../views/Feed/columns.jsx', () => ({ columns: [] }));

import { userRequest } from '../../api';
import { useFavoriteStore } from '../../stores/favorite';
import { useFriendStore } from '../../stores/friend';
import { useGameStore } from '../../stores/game';
import { useLocationStore } from '../../stores/location';
import { useGeneralSettingsStore } from '../../stores/settings/general';
import { useUserStore } from '../../stores/user';
import { deleteLocalFriendFavoriteGroup, renameLocalFriendFavoriteGroup } from '../favoriteCoordinator';
import { updateAutoStateChange } from '../userCoordinator';

const GROUP_SETTINGS = [
    'VRCX_localFavoriteFriendsGroups',
    'VRCX_autoAcceptInviteGroups',
    'VRCX_autoStateChangeGroups',
    'VRCX_sidebarFavoriteGroups',
    'VRCX_sidebarFavoriteGroupOrder'
];

async function startVRCX() {
    setActivePinia(createPinia());
    useFriendStore();
    await flushPromises();
    useFavoriteStore().localFriendFavorites.Besties = ['usr_a'];
}

function saveSelection(groups) {
    for (const key of GROUP_SETTINGS) {
        saved.set(key, JSON.stringify(groups));
    }
}

function savedSelections() {
    return Object.fromEntries(GROUP_SETTINGS.map((key) => [key, JSON.parse(saved.get(key))]));
}

function everySetting(groups) {
    return Object.fromEntries(GROUP_SETTINGS.map((key) => [key, groups]));
}

async function statusWithFriendInInstance(friendId) {
    const saveCurrentUser = vi.spyOn(userRequest, 'saveCurrentUser').mockResolvedValue({});
    Object.assign(useGeneralSettingsStore(), {
        autoStateChangeEnabled: true,
        autoStateChangeNoFriends: true,
        autoStateChangeInstanceTypes: [],
        autoStateChangeAloneStatus: 'join me',
        autoStateChangeCompanyStatus: 'busy'
    });
    useUserStore().currentUser.status = 'active';
    useGameStore().isGameRunning = true;
    Object.assign(useLocationStore().lastLocation, {
        location: 'wrld_1:1~friends(usr_x)',
        playerList: new Map([['usr_me'], [friendId]]),
        friendList: new Map([[friendId, {}]])
    });
    updateAutoStateChange();
    const [params] = saveCurrentUser.mock.lastCall;
    saveCurrentUser.mockRestore();
    await flushPromises();
    return params.status;
}

describe('settings that select a local friend group', () => {
    beforeEach(() => {
        saved.clear();
    });

    test('keep the group at the same position when it is renamed', async () => {
        saveSelection(['friend:group_0', 'local:Besties', 'local:Other']);
        await startVRCX();

        renameLocalFriendFavoriteGroup('Close friends', 'Besties');

        expect(savedSelections()).toEqual(everySetting(['friend:group_0', 'local:Close friends', 'local:Other']));
    });

    test('still count the friends of a renamed group as company', async () => {
        saveSelection(['local:Besties']);
        await startVRCX();

        renameLocalFriendFavoriteGroup('Close friends', 'Besties');

        expect(await statusWithFriendInInstance('usr_a')).toBe('busy');
    });

    test('drop a deleted group but keep the other groups', async () => {
        saveSelection(['local:Besties', 'friend:group_0']);
        await startVRCX();

        deleteLocalFriendFavoriteGroup('Besties');

        expect(savedSelections()).toEqual(everySetting(['friend:group_0']));
    });

    test('do not count every friend as company when the only selected group is deleted', async () => {
        saveSelection(['local:Besties']);
        await startVRCX();

        deleteLocalFriendFavoriteGroup('Besties');

        expect(savedSelections()).toEqual({ ...everySetting([]), VRCX_autoStateChangeGroups: ['local:Besties'] });
        expect(await statusWithFriendInInstance('usr_b')).toBe('join me');
    });

    test('are left alone when the group is not selected', async () => {
        saveSelection(['friend:group_0']);
        await startVRCX();

        renameLocalFriendFavoriteGroup('Close friends', 'Besties');
        deleteLocalFriendFavoriteGroup('Close friends');

        expect(savedSelections()).toEqual(everySetting(['friend:group_0']));
    });
});
