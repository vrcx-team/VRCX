import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const sqlite = vi.hoisted(() => ({ db: null }));

vi.mock('../../sqlite.js', () => ({
    default: {
        execute: async (callback, sql) => {
            sqlite.db
                .prepare(sql)
                .all()
                .forEach((row) => callback(Object.values(row)));
        },
        executeNonQuery: async (sql) => sqlite.db.exec(sql)
    }
}));
vi.mock('../index.js', () => ({ dbVars: { userPrefix: 'usr_a' } }));

import { avatarFavorites } from '../avatarFavorites.js';

describe('avatarFavorites.clearAvatarHistory', () => {
    beforeEach(() => {
        sqlite.db = new DatabaseSync(':memory:');
        sqlite.db.exec(`
            CREATE TABLE usr_a_avatar_history (avatar_id TEXT PRIMARY KEY, created_at TEXT, time INTEGER);
            CREATE TABLE usr_b_avatar_history (avatar_id TEXT PRIMARY KEY, created_at TEXT, time INTEGER);
            CREATE TABLE favorite_avatar (id INTEGER PRIMARY KEY, created_at TEXT, avatar_id TEXT, group_name TEXT);
            CREATE TABLE cache_avatar (id TEXT PRIMARY KEY, added_at TEXT, author_id TEXT, author_name TEXT, created_at TEXT, description TEXT, image_url TEXT, name TEXT, release_status TEXT, thumbnail_image_url TEXT, updated_at TEXT, version INTEGER);
            INSERT INTO cache_avatar (id, name) VALUES
                ('avtr_history', 'History'),
                ('avtr_worn_favorite', 'Worn favorite'),
                ('avtr_favorite', 'Favorite'),
                ('avtr_other_account', 'Other account');
            INSERT INTO usr_a_avatar_history (avatar_id) VALUES ('avtr_history'), ('avtr_worn_favorite');
            INSERT INTO usr_b_avatar_history (avatar_id) VALUES ('avtr_other_account');
            INSERT INTO favorite_avatar (avatar_id, group_name) VALUES
                ('avtr_worn_favorite', 'Favorites'),
                ('avtr_favorite', 'Favorites');
        `);
    });

    afterEach(() => {
        sqlite.db.close();
    });

    test('keeps the details of local favorites and of other accounts', async () => {
        await avatarFavorites.clearAvatarHistory();

        const cachedNames = (await avatarFavorites.getAvatarCache()).map((avatar) => avatar.name).sort();
        expect(cachedNames).toEqual(['Favorite', 'Other account', 'Worn favorite']);
        expect((await avatarFavorites.getAllAvatarTimeSpent()).size).toBe(0);
    });
});
