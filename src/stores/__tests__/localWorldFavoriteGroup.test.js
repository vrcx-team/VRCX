import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ref } from 'vue';

const db = vi.hoisted(() => ({ worlds: new Map(), favorites: [] }));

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
vi.mock('../../services/database', () => {
    const tables = {
        getWorldCache: async () => [...db.worlds.values()],
        getWorldFavorites: async () => db.favorites,
        deleteWorldFavoriteGroup: (group) => {
            db.favorites = db.favorites.filter((favorite) => favorite.groupName !== group);
        },
        removeWorldFromCache: (id) => db.worlds.delete(id)
    };
    return { database: new Proxy(tables, { get: (target, key) => target[key] ?? vi.fn().mockResolvedValue(null) }) };
});
vi.mock('../../services/config', () => ({
    default: new Proxy({}, { get: () => vi.fn((_key, defaultValue) => defaultValue) })
}));
vi.mock('../../services/jsonStorage', () => ({ default: vi.fn() }));
vi.mock('../../services/watchState', () => ({ watchState: {} }));
vi.mock('../../views/Feed/Feed.vue', () => ({ default: { template: '<div />' } }));
vi.mock('../../views/Feed/columns.jsx', () => ({ columns: [] }));

import { getLocalWorldFavorites } from '../../coordinators/favoriteCoordinator';
import { useFavoriteStore } from '../favorite';
import { useFriendStore } from '../friend';

async function startVRCX() {
    setActivePinia(createPinia());
    useFriendStore();
    await getLocalWorldFavorites();
    return useFavoriteStore();
}

/**
 * @param {Record<string, string[]>} groups
 */
function saveGroups(groups) {
    for (const [groupName, worldIds] of Object.entries(groups)) {
        for (const worldId of worldIds) {
            db.favorites.push({ worldId, groupName });
            db.worlds.set(worldId, { id: worldId, name: `Name of ${worldId}` });
        }
    }
}

describe('deleting a local world favorite group', () => {
    beforeEach(() => {
        db.worlds.clear();
        db.favorites = [];
    });

    test('keeps the details of every world that is also in another group', async () => {
        saveGroups({ A: ['wrld_1', 'wrld_2', 'wrld_3'], B: ['wrld_1', 'wrld_2', 'wrld_3'] });

        (await startVRCX()).deleteLocalWorldFavoriteGroup('A');

        expect([...db.worlds.keys()]).toEqual(['wrld_1', 'wrld_2', 'wrld_3']);

        const { localWorldFavorites } = await startVRCX();
        expect(Object.keys(localWorldFavorites)).toEqual(['B']);
        expect(localWorldFavorites.B.map((world) => world.name).sort()).toEqual([
            'Name of wrld_1',
            'Name of wrld_2',
            'Name of wrld_3'
        ]);
    });

    test('removes the details of worlds that are in no other group', async () => {
        saveGroups({ A: ['wrld_1', 'wrld_2'], B: ['wrld_3'] });

        (await startVRCX()).deleteLocalWorldFavoriteGroup('A');

        expect([...db.worlds.keys()]).toEqual(['wrld_3']);
    });

    test('keeps only the worlds still used by any of the remaining groups', async () => {
        saveGroups({
            A: ['wrld_1', 'wrld_2', 'wrld_3', 'wrld_4', 'wrld_5'],
            B: ['wrld_1', 'wrld_2'],
            C: ['wrld_2', 'wrld_3', 'wrld_4', 'wrld_6']
        });

        (await startVRCX()).deleteLocalWorldFavoriteGroup('A');

        expect([...db.worlds.keys()].sort()).toEqual(['wrld_1', 'wrld_2', 'wrld_3', 'wrld_4', 'wrld_6']);
    });
});
