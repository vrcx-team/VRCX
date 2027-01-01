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
vi.mock('../index.js', () => ({ dbVars: { userPrefix: 'usr' } }));

import { mutualGraph } from '../mutualGraph.js';

describe('mutualGraph.saveMutualGraphSnapshot', () => {
    beforeEach(async () => {
        sqlite.db = new DatabaseSync(':memory:');
        sqlite.db.exec(`
            CREATE TABLE usr_mutual_graph_friends (friend_id TEXT PRIMARY KEY);
            CREATE TABLE usr_mutual_graph_links (friend_id TEXT NOT NULL, mutual_id TEXT NOT NULL, PRIMARY KEY(friend_id, mutual_id));
            CREATE TABLE usr_mutual_graph_meta (friend_id TEXT PRIMARY KEY, last_fetched_at TEXT, opted_out INTEGER DEFAULT 0);
        `);
        await mutualGraph.saveMutualGraphSnapshot(
            new Map([
                ['usr_a', ['usr_x']],
                ['usr_b', ['usr_y', 'usr_z']],
                ['usr_removed', ['usr_x']]
            ])
        );
    });

    afterEach(() => {
        sqlite.db.close();
    });

    test('keeps the saved links of friends that could not be fetched', async () => {
        await mutualGraph.saveMutualGraphSnapshot(new Map([['usr_a', ['usr_w']]]), ['usr_b']);

        expect(await mutualGraph.getMutualGraphSnapshot()).toEqual(
            new Map([
                ['usr_a', ['usr_w']],
                ['usr_b', ['usr_y', 'usr_z']]
            ])
        );
    });

    test('keeps the saved graph when every friend failed', async () => {
        await mutualGraph.saveMutualGraphSnapshot(new Map(), ['usr_a', 'usr_b']);

        expect(await mutualGraph.getMutualGraphSnapshot()).toEqual(
            new Map([
                ['usr_a', ['usr_x']],
                ['usr_b', ['usr_y', 'usr_z']]
            ])
        );
    });

    test('replaces the whole graph when nothing failed', async () => {
        await mutualGraph.saveMutualGraphSnapshot(new Map([['usr_a', []]]));

        expect(await mutualGraph.getMutualGraphSnapshot()).toEqual(new Map([['usr_a', []]]));
    });
});
