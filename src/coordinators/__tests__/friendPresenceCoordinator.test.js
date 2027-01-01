import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    addOnlineOfflineToDatabase: vi.fn(),
    friendStore: {
        friends: new Map(),
        localFavoriteFriends: new Set(),
        pendingOfflineMap: new Map(),
        pendingOfflineDelay: 170000,
        reindexSortedFriend: vi.fn(),
        updateOnlineFriendCounter: vi.fn()
    },
    getWorldName: vi.fn(),
    userStore: { cachedUsers: new Map() }
}));

vi.mock('../../api', () => ({ userRequest: { getUser: vi.fn() } }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {} }));
vi.mock('../../services/database', () => ({
    database: { addOnlineOfflineToDatabase: mocks.addOnlineOfflineToDatabase }
}));
vi.mock('../../services/watchState', () => ({ watchState: { isFriendsLoaded: true } }));
vi.mock('../../shared/utils', () => ({
    getGroupName: async () => '',
    getWorldName: mocks.getWorldName,
    isRealInstance: () => true
}));
vi.mock('../../stores/feed', () => ({ useFeedStore: () => ({ addFeedEntry: vi.fn() }) }));
vi.mock('../../stores/friend', () => ({ useFriendStore: () => mocks.friendStore }));
vi.mock('../../stores/notification', () => ({ useNotificationStore: () => ({ queueFeedNoty: vi.fn() }) }));
vi.mock('../../stores/sharedFeed', () => ({ useSharedFeedStore: () => ({ addEntry: vi.fn() }) }));
vi.mock('../../stores/user', () => ({ useUserStore: () => mocks.userStore }));
vi.mock('../searchIndexCoordinator', () => ({ syncFriendSearchIndex: vi.fn() }));

import { runPendingOfflineTickFlow, runUpdateFriendFlow } from '../friendPresenceCoordinator';

function addFriend(state) {
    const ref = {
        id: 'usr_a',
        displayName: 'A',
        state,
        location: 'wrld_a:1',
        $lastFetch: Date.now(),
        $location_at: 1000
    };
    const ctx = { id: 'usr_a', name: 'A', state, ref };
    mocks.userStore.cachedUsers.set('usr_a', ref);
    mocks.friendStore.friends.set('usr_a', ctx);
    return ctx;
}

function receive(state) {
    mocks.userStore.cachedUsers.get('usr_a').state = state;
    return runUpdateFriendFlow('usr_a', state);
}

const savedFeed = () => mocks.addOnlineOfflineToDatabase.mock.calls.map(([feed]) => feed);

describe('presence events received while a world name loads', () => {
    let worldName;

    beforeEach(() => {
        vi.clearAllMocks();
        mocks.friendStore.friends.clear();
        mocks.friendStore.pendingOfflineMap.clear();
        worldName = Promise.withResolvers();
        mocks.getWorldName.mockReset().mockReturnValueOnce(worldName.promise).mockResolvedValue('World A');
    });

    test('logs a friend coming online once', async () => {
        const ctx = addFriend('offline');

        const online = receive('online');
        const location = receive('online');
        worldName.resolve('World A');
        await Promise.all([online, location]);

        expect(ctx.state).toBe('online');
        expect(savedFeed()).toEqual([
            expect.objectContaining({ type: 'Online', userId: 'usr_a', worldName: 'World A' })
        ]);
    });

    test('keeps a friend online who comes back while the offline entry is saved', async () => {
        const ctx = addFriend('online');
        mocks.friendStore.pendingOfflineMap.set('usr_a', {
            startTime: 0,
            newState: 'offline',
            previousLocation: 'wrld_a:1',
            previousLocationAt: 1000
        });

        const offline = runPendingOfflineTickFlow();
        const online = receive('online');
        worldName.resolve('World A');
        await Promise.all([offline, online]);

        expect(ctx.state).toBe('online');
        expect(
            savedFeed()
                .map((feed) => feed.type)
                .sort()
        ).toEqual(['Offline', 'Online']);
    });
});
