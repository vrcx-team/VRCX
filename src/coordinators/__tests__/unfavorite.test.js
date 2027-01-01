import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ref } from 'vue';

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
vi.mock('../../services/config', () => ({
    default: new Proxy({}, { get: () => vi.fn((_key, defaultValue) => defaultValue) })
}));
vi.mock('../../services/jsonStorage', () => ({ default: vi.fn() }));
vi.mock('../../services/watchState', () => ({ watchState: {} }));
vi.mock('../../views/Feed/Feed.vue', () => ({ default: { template: '<div />' } }));
vi.mock('../../views/Feed/columns.jsx', () => ({ columns: [] }));

import { useAvatarStore } from '../../stores/avatar';
import { useFavoriteStore } from '../../stores/favorite';
import { useFriendStore } from '../../stores/friend';
import { useGeneralSettingsStore } from '../../stores/settings/general';
import { useUserStore } from '../../stores/user';
import { applyFavoriteCached, handleFavoriteDelete } from '../favoriteCoordinator';

describe('removing a VRChat favorite', () => {
    let friendStore;

    beforeEach(() => {
        setActivePinia(createPinia());
        friendStore = useFriendStore();
        friendStore.addFriend('usr_a', 'online');
        applyFavoriteCached({ id: 'fvrt_a', type: 'friend', favoriteId: 'usr_a', tags: ['group_0'] });
        Object.assign(useUserStore().userDialog, { visible: true, id: 'usr_a', isFavorite: true });
    });

    test('keeps a friend who is also in a local favorite group', () => {
        useFavoriteStore().localFriendFavorites.Local = ['usr_a'];

        handleFavoriteDelete('usr_a');

        expect(friendStore.localFavoriteFriends.has('usr_a')).toBe(true);
        expect(friendStore.vipFriends.map((friend) => friend.id)).toEqual(['usr_a']);
        expect(useUserStore().userDialog.isFavorite).toBe(true);
    });

    test('removes a friend who is in no other favorite group', () => {
        handleFavoriteDelete('usr_a');

        expect(friendStore.localFavoriteFriends.has('usr_a')).toBe(false);
        expect(friendStore.vipFriends).toEqual([]);
        expect(useUserStore().userDialog.isFavorite).toBe(false);
    });

    test('removes a friend whose local group is not used for favorite friends', () => {
        useFavoriteStore().localFriendFavorites.Local = ['usr_a'];
        useGeneralSettingsStore().localFavoriteFriendsGroups = ['friend:group_0'];

        handleFavoriteDelete('usr_a');

        expect(friendStore.localFavoriteFriends.has('usr_a')).toBe(false);
    });

    test('keeps the star of an avatar that is also a local favorite', () => {
        applyFavoriteCached({ id: 'fvrt_b', type: 'avatar', favoriteId: 'avtr_b', tags: ['avatars1'] });
        useFavoriteStore().localAvatarFavorites.Local = [{ id: 'avtr_b' }];
        Object.assign(useAvatarStore().avatarDialog, { visible: true, id: 'avtr_b', isFavorite: true });

        handleFavoriteDelete('avtr_b');

        expect(useAvatarStore().avatarDialog.isFavorite).toBe(true);
    });
});
