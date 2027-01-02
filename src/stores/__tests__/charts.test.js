import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import { nextTick, reactive } from 'vue';

const mocks = vi.hoisted(() => ({
    friendStore: null,
    userStore: null,
    getMutualFriends: vi.fn(),
    toast: Object.assign(vi.fn(), { success: vi.fn(), info: vi.fn(), warning: vi.fn() }),
    database: {
        bulkUpsertMutualGraphMeta: vi.fn(),
        saveMutualGraphSnapshot: vi.fn(),
        updateMutualsForFriend: vi.fn(),
        upsertMutualGraphMeta: vi.fn()
    }
}));

vi.mock('vue-sonner', () => ({ toast: mocks.toast }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../shared/utils', () => ({
    createRateLimiter: () => ({ wait: async () => {} }),
    executeWithBackoff: (fn) => fn()
}));
vi.mock('../../services/database', () => ({ database: mocks.database }));
vi.mock('../../api', () => ({ userRequest: { getMutualFriends: mocks.getMutualFriends } }));
vi.mock('../friend', () => ({ useFriendStore: () => mocks.friendStore }));
vi.mock('../user', () => ({ useUserStore: () => mocks.userStore }));

import { useChartsStore } from '../charts';
import { watchState } from '../../services/watchState';

function setFriends(...ids) {
    mocks.friendStore.friends.clear();
    for (const id of ids) {
        mocks.friendStore.friends.set(id, { id });
    }
}

function logout() {
    watchState.isLoggedIn = false;
    setFriends();
}

function login(...friendIds) {
    watchState.isLoggedIn = true;
    setFriends(...friendIds);
}

function holdNextRequest() {
    const request = Promise.withResolvers();
    mocks.getMutualFriends.mockReturnValueOnce(request.promise);
    return request;
}

describe('useChartsStore mutual graph', () => {
    let store;

    beforeEach(() => {
        setActivePinia(createPinia());
        vi.clearAllMocks();
        mocks.getMutualFriends.mockReset().mockResolvedValue({ json: [] });
        mocks.database.bulkUpsertMutualGraphMeta.mockReset();
        mocks.friendStore = { friends: reactive(new Map()) };
        mocks.userStore = reactive({ currentUser: {} });
        watchState.isLoggedIn = false;
        store = useChartsStore();
        login('usr_a1', 'usr_a2', 'usr_a3');
    });

    test('saves and announces a completed fetch', async () => {
        await store.fetchMutualGraph();
        await nextTick();

        expect(mocks.getMutualFriends).toHaveBeenCalledTimes(3);
        expect(mocks.database.saveMutualGraphSnapshot).toHaveBeenCalledTimes(1);
        expect(store.mutualGraphStatus).toMatchObject({ hasFetched: true, isFetching: false });
        expect(mocks.toast.success).toHaveBeenCalledTimes(1);
    });

    test('stopping a fetch still reports the cancellation', async () => {
        const request = holdNextRequest();
        const fetching = store.fetchMutualGraph();
        await flushPromises();
        store.requestMutualGraphCancel();
        request.resolve({ json: [] });

        expect(await fetching).toBeNull();
        expect(mocks.toast.warning).toHaveBeenCalledTimes(1);
        expect(mocks.database.saveMutualGraphSnapshot).not.toHaveBeenCalled();
        expect(store.mutualGraphStatus).toMatchObject({ isFetching: false, cancelRequested: false });
    });

    test('logout stops the fetch without saving', async () => {
        const request = holdNextRequest();
        const fetching = store.fetchMutualGraph();
        await flushPromises();
        logout();
        request.resolve({ json: [] });

        expect(await fetching).toBeNull();
        expect(mocks.getMutualFriends).toHaveBeenCalledTimes(1);
        expect(mocks.database.bulkUpsertMutualGraphMeta).not.toHaveBeenCalled();
        expect(mocks.database.saveMutualGraphSnapshot).not.toHaveBeenCalled();
        expect(mocks.toast.warning).not.toHaveBeenCalled();
    });

    test('an old fetch leaves the fetch of the next account alone', async () => {
        const requestA = holdNextRequest();
        const fetchingA = store.fetchMutualGraph();
        await flushPromises();
        logout();
        login('usr_b1');

        const requestB = holdNextRequest();
        const fetchingB = store.fetchMutualGraph();
        await flushPromises();
        requestA.resolve({ json: [] });
        expect(await fetchingA).toBeNull();
        expect(store.mutualGraphStatus.isFetching).toBe(true);

        requestB.resolve({ json: [{ id: 'usr_x' }] });
        await fetchingB;
        expect(mocks.database.saveMutualGraphSnapshot).toHaveBeenCalledTimes(1);
        expect(mocks.database.saveMutualGraphSnapshot).toHaveBeenCalledWith(new Map([['usr_b1', ['usr_x']]]), [
            'usr_b1'
        ]);
        expect(store.mutualGraphStatus).toMatchObject({ hasFetched: true, isFetching: false });
    });

    test('does not save the graph when the account changes while saving the fetch times', async () => {
        mocks.database.bulkUpsertMutualGraphMeta.mockImplementationOnce(async () => {
            logout();
            login('usr_b1');
        });

        expect(await store.fetchMutualGraph()).toBeNull();
        expect(mocks.database.saveMutualGraphSnapshot).not.toHaveBeenCalled();
        expect(store.mutualGraphStatus.hasFetched).toBe(false);
    });

    test('logout clears the loaded graph without a friend list warning', async () => {
        store.markMutualGraphLoaded({ notify: false });
        store.mutualGraphStatus.friendSignature = 3;
        await nextTick();
        logout();
        await nextTick();

        expect(store.mutualGraphStatus).toMatchObject({ hasFetched: false, friendSignature: 0, needsRefetch: false });
        expect(mocks.toast.warning).not.toHaveBeenCalled();
    });

    test.each([
        ['succeeds', (request) => request.resolve({ json: [{ id: 'usr_x' }] })],
        ['is forbidden', (request) => request.reject(Object.assign(new Error('403'), { status: 403 }))]
    ])('does not save a single refresh that %s after logout', async (_name, settle) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const request = holdNextRequest();
        const refreshing = store.fetchSingleFriendMutuals('usr_a1');
        logout();
        login('usr_b1');
        settle(request);

        expect(await refreshing).toEqual({ success: false, mutuals: [], optedOut: false });
        expect(mocks.database.updateMutualsForFriend).not.toHaveBeenCalled();
        expect(mocks.database.upsertMutualGraphMeta).not.toHaveBeenCalled();
    });
});
