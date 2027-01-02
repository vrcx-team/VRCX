import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ref } from 'vue';

const sqlite = vi.hoisted(() => ({ db: null }));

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
vi.mock('../../services/sqlite.js', () => {
    const bind = (args) => (args ? [args] : []);
    return {
        default: {
            execute: async (callback, sql, args) => {
                const statement = sqlite.db.prepare(sql);
                statement.setReturnArrays(true);
                statement.all(...bind(args)).forEach((row) => callback(row));
            },
            executeNonQuery: async (sql, args) => sqlite.db.prepare(sql).run(...bind(args))
        }
    };
});
vi.mock('../../services/database', () => ({
    dbVars: { userPrefix: 'usr_me' },
    database: new Proxy({}, { get: (target, key) => target[key] ?? vi.fn().mockResolvedValue(null) })
}));
vi.mock('../../services/config', () => ({
    default: new Proxy({}, { get: () => vi.fn(async (_key, defaultValue) => defaultValue) })
}));
vi.mock('../../services/jsonStorage', () => ({ default: vi.fn() }));
vi.mock('../../services/watchState', () => ({ watchState: {} }));
vi.mock('../../views/Feed/Feed.vue', () => ({ default: { template: '<div />' } }));
vi.mock('../../views/Feed/columns.jsx', () => ({ columns: [] }));

import { useAvatarStore } from '../../stores/avatar';
import { useFavoriteStore } from '../../stores/favorite';
import { useFriendStore } from '../../stores/friend';
import { useUserStore } from '../../stores/user';
import { database } from '../../services/database';
import { avatarFavorites } from '../../services/database/avatarFavorites';
import { applyAvatar, getAvatarHistory } from '../avatarCoordinator';
import {
    deleteLocalAvatarFavoriteGroup,
    getLocalAvatarFavorites,
    removeLocalAvatarFavorite
} from '../favoriteCoordinator';
import { clearVRCXCache } from '../vrcxCoordinator';

Object.assign(database, avatarFavorites);

async function startVRCX() {
    setActivePinia(createPinia());
    useFriendStore();
    useUserStore().currentUser.id = 'usr_me';
    await getAvatarHistory();
    await getLocalAvatarFavorites();
}

async function localHistoryAfterRestart() {
    await startVRCX();
    return useAvatarStore().avatarHistory.map((avatar) => avatar.name);
}

function cachedAvatarIds() {
    return sqlite.db
        .prepare('SELECT id FROM cache_avatar ORDER BY id')
        .all()
        .map((row) => row.id);
}

describe('avatars in Local History', () => {
    beforeEach(async () => {
        sqlite.db = new DatabaseSync(':memory:');
        sqlite.db.exec(`
            CREATE TABLE usr_me_avatar_history (avatar_id TEXT PRIMARY KEY, created_at TEXT, time INTEGER);
            CREATE TABLE favorite_avatar (id INTEGER PRIMARY KEY, created_at TEXT, avatar_id TEXT, group_name TEXT);
            CREATE TABLE cache_avatar (id TEXT PRIMARY KEY, added_at TEXT, author_id TEXT, author_name TEXT, created_at TEXT, description TEXT, image_url TEXT, name TEXT, release_status TEXT, thumbnail_image_url TEXT, updated_at TEXT, version INTEGER);
            INSERT INTO cache_avatar (id, author_id, name) VALUES
                ('avtr_favorite', 'usr_author', 'Favorite'),
                ('avtr_worn', 'usr_author', 'Worn');
            INSERT INTO usr_me_avatar_history (avatar_id) VALUES ('avtr_worn');
            INSERT INTO favorite_avatar (avatar_id, group_name) VALUES
                ('avtr_favorite', 'Favorites'),
                ('avtr_worn', 'Favorites');
        `);
        await startVRCX();
    });

    afterEach(() => {
        sqlite.db.close();
    });

    test('stay there after being removed from a local favorite group', async () => {
        removeLocalAvatarFavorite('avtr_worn', 'Favorites');
        removeLocalAvatarFavorite('avtr_favorite', 'Favorites');

        expect(cachedAvatarIds()).toEqual(['avtr_worn']);
        expect(await localHistoryAfterRestart()).toEqual(['Worn']);
    });

    test('stay there after their local favorite group is deleted', async () => {
        deleteLocalAvatarFavoriteGroup('Favorites');

        expect(cachedAvatarIds()).toEqual(['avtr_worn']);
        expect(await localHistoryAfterRestart()).toEqual(['Worn']);
    });

    test('stay in memory when the VRCX cache is cleared', () => {
        useFavoriteStore().localAvatarFavorites.Favorites = [];
        applyAvatar({ id: 'avtr_seen', authorId: 'usr_author', name: 'Seen' });

        clearVRCXCache();

        expect([...useAvatarStore().cachedAvatars.keys()]).toEqual(['avtr_worn']);
    });
});
