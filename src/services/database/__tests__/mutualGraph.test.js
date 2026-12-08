import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    execute: vi.fn(),
    executeNonQuery: vi.fn()
}));

vi.mock('../../sqlite.js', () => ({
    default: {
        execute: mocks.execute,
        executeNonQuery: mocks.executeNonQuery
    }
}));
vi.mock('../index.js', () => ({
    dbVars: {
        userPrefix: 'usr1'
    }
}));

import { mutualGraph } from '../mutualGraph.js';

describe('mutualGraph groups', () => {
    beforeEach(() => {
        mocks.execute.mockReset();
        mocks.executeNonQuery.mockReset();
    });

    test('saveMutualGraphSnapshot inserts groups as one JSON param inside the transaction', async () => {
        const rows = [['usr_a', 'grp_1', "O'Brien's Group"]];
        await mutualGraph.saveMutualGraphSnapshot(new Map([['usr_a', ['usr_b']]]), rows);

        const sqls = mocks.executeNonQuery.mock.calls.map((c) => c[0]);
        const insertIdx = sqls.findIndex((s) => s.includes('INSERT OR IGNORE INTO usr1_mutual_graph_groups'));
        expect(sqls[0]).toBe('BEGIN');
        expect(sqls.at(-1)).toBe('COMMIT');
        expect(insertIdx).toBeGreaterThan(sqls.indexOf('DELETE FROM usr1_mutual_graph_groups'));
        expect(mocks.executeNonQuery.mock.calls[insertIdx][1]).toEqual({ '@rows': JSON.stringify(rows) });
    });

    test('getPopularGroups maps rows', async () => {
        mocks.execute.mockImplementation(async (callback) => {
            callback(['grp_1', 'Group One', 7]);
        });

        expect(await mutualGraph.getPopularGroups()).toEqual([
            { groupId: 'grp_1', groupName: 'Group One', uniqueFriends: 7 }
        ]);
        expect(mocks.execute.mock.calls[0][2]).toEqual({ '@limit': 20 });
    });
});
