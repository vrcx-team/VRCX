import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const mocks = vi.hoisted(() => ({
    friends: new Map(),
    getMutualFriends: vi.fn(),
    database: {
        bulkUpsertMutualGraphMeta: vi.fn(),
        saveMutualGraphSnapshot: vi.fn()
    }
}));

vi.mock('vue-sonner', () => ({
    toast: Object.assign(vi.fn(), { info: vi.fn(), success: vi.fn(), warning: vi.fn() })
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../shared/utils', () => ({
    createRateLimiter: () => ({ wait: async () => {} }),
    executeWithBackoff: async (fn) => fn()
}));
vi.mock('../../services/database', () => ({ database: mocks.database }));
vi.mock('../friend', () => ({ useFriendStore: () => ({ friends: mocks.friends }) }));
vi.mock('../user', () => ({ useUserStore: () => ({ currentUser: { id: 'usr_me' } }) }));
vi.mock('../../api', () => ({ userRequest: { getMutualFriends: mocks.getMutualFriends } }));

import { useChartsStore } from '../charts';

describe('useChartsStore fetchMutualGraph', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
        vi.clearAllMocks();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        mocks.friends.clear();
        for (const id of ['usr_ok', 'usr_offline', 'usr_private']) {
            mocks.friends.set(id, { id });
        }
    });

    test('reports friends with a transient error so their saved data is kept', async () => {
        const statusByUserId = { usr_offline: 0, usr_private: 403 };
        mocks.getMutualFriends.mockImplementation(async ({ userId }) => {
            if (userId in statusByUserId) {
                throw Object.assign(new Error('failed'), { status: statusByUserId[userId] });
            }
            return { json: [{ id: 'usr_mutual' }] };
        });

        await useChartsStore().fetchMutualGraph();

        expect(mocks.database.saveMutualGraphSnapshot).toHaveBeenCalledWith(new Map([['usr_ok', ['usr_mutual']]]), [
            'usr_offline'
        ]);
        expect(mocks.database.bulkUpsertMutualGraphMeta).toHaveBeenCalledWith(
            new Map([
                ['usr_ok', { optedOut: false }],
                ['usr_private', { optedOut: true }]
            ])
        );
    });
});
