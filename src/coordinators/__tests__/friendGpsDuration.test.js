import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    addGPSToDatabase: vi.fn(),
    friendStore: { friends: new Map(), reindexSortedFriend: vi.fn() },
    lastLocation: { playerList: new Map(), friendList: new Map() },
    userStore: {
        applyUserLanguage: vi.fn(),
        cachedProfiles: new Map(),
        cachedUsers: new Map(),
        checkNote: vi.fn(),
        currentTravelers: new Map(),
        currentUser: { id: 'usr_me' },
        customUserTags: new Map(),
        setCachedUser: (ref) => mocks.userStore.cachedUsers.set(ref.id, ref),
        state: { instancePlayerCount: new Map() },
        userDialog: { $location: {} }
    }
}));

vi.mock('vue-sonner', () => ({ toast: {} }));
vi.mock('../../api', () => ({
    avatarRequest: {},
    queryRequest: { fetch: vi.fn() },
    userRequest: { getPublicProfile: vi.fn() }
}));
vi.mock('../../plugins/i18n', () => ({ i18n: { global: { t: (key) => key } } }));
vi.mock('../../queries', () => ({ patchUserFromEvent: vi.fn() }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {} }));
vi.mock('../../services/database', () => ({
    database: { addGPSToDatabase: mocks.addGPSToDatabase, getUserProfile: vi.fn() }
}));
vi.mock('../../services/request', () => ({ processBulk: vi.fn(), request: vi.fn() }));
vi.mock('../../services/watchState', () => ({ watchState: { isFriendsLoaded: true } }));
vi.mock('../../shared/utils', async () => ({
    ...(await vi.importActual('../../shared/utils/base/array')),
    ...(await vi.importActual('../../shared/utils/cacheUtils')),
    ...(await vi.importActual('../../shared/utils/instance')),
    ...(await vi.importActual('../../shared/utils/locationParser')),
    ...(await vi.importActual('../../shared/utils/userTransforms')),
    getGroupName: async () => '',
    getWorldName: async () => 'World'
}));
vi.mock('../../stores/auth', () => ({ useAuthStore: () => ({}) }));
vi.mock('../../stores/avatar', () => ({ useAvatarStore: () => ({}) }));
vi.mock('../../stores/favorite', () => ({ useFavoriteStore: () => ({}) }));
vi.mock('../../stores/feed', () => ({ useFeedStore: () => ({ addFeedEntry: vi.fn() }) }));
vi.mock('../../stores/friend', () => ({ useFriendStore: () => mocks.friendStore }));
vi.mock('../../stores/game', () => ({ useGameStore: () => ({}) }));
vi.mock('../../stores/group', () => ({ useGroupStore: () => ({ groupDialog: {} }) }));
vi.mock('../../stores/instance', () => ({
    useInstanceStore: () => ({
        applyGroupDialogInstances: vi.fn(),
        applyWorldDialogInstances: vi.fn(),
        cachedInstances: new Map(),
        getCurrentInstanceUserList: vi.fn()
    })
}));
vi.mock('../../stores/location', () => ({ useLocationStore: () => ({ lastLocation: mocks.lastLocation }) }));
vi.mock('../../stores/moderation', () => ({ useModerationStore: () => ({ getUserModerations: () => ({}) }) }));
vi.mock('../../stores/notification', () => ({ useNotificationStore: () => ({ queueFeedNoty: vi.fn() }) }));
vi.mock('../../stores/photon', () => ({ usePhotonStore: () => ({ photonLobby: new Map() }) }));
vi.mock('../../stores/search', () => ({ useSearchStore: () => ({}) }));
vi.mock('../../stores/settings/appearance', () => ({
    useAppearanceSettingsStore: () => ({ applyUserTrustLevel: vi.fn() })
}));
vi.mock('../../stores/settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../../stores/sharedFeed', () => ({ useSharedFeedStore: () => ({ addEntry: vi.fn() }) }));
vi.mock('../../stores/ui', () => ({ useUiStore: () => ({}) }));
vi.mock('../../stores/user', () => ({ useUserStore: () => mocks.userStore }));
vi.mock('../../stores/world', () => ({ useWorldStore: () => ({ worldDialog: {} }) }));
vi.mock('../avatarCoordinator', () => ({}));
vi.mock('../favoriteCoordinator', () => ({ applyFavorite: vi.fn() }));
vi.mock('../friendPresenceCoordinator', () => ({ runUpdateFriendFlow: vi.fn() }));
vi.mock('../friendRelationshipCoordinator', () => ({ userOnFriend: vi.fn() }));
vi.mock('../groupCoordinator', () => ({}));
vi.mock('../locationCoordinator', () => ({}));
vi.mock('../memoCoordinator', () => ({ getUserMemo: vi.fn() }));
vi.mock('../searchIndexCoordinator', () => ({ syncFriendSearchIndex: vi.fn() }));
vi.mock('../userSessionCoordinator', () => ({}));

import { applyUser } from '../userCoordinator';

const MINUTE = 60_000;
const START = Date.parse('2027-01-01T12:00:00.000Z');
const WORLD_A = 'wrld_a:1';
const WORLD_B = 'wrld_b:2';

const minutes = (count) => START + count * MINUTE;

/** Applies a friend-location event received `minute` minutes after the friend entered World A. */
async function receiveLocation(minute, location, travelingToLocation = '') {
    vi.setSystemTime(minutes(minute));
    const ref = applyUser({ id: 'usr_a', location, travelingToLocation });
    await vi.advanceTimersByTimeAsync(0);
    return ref;
}

/** Puts the friend in the player list, as the game log does when they join my instance. */
function joinMyInstance(minute) {
    mocks.lastLocation.playerList.set('usr_a', { userId: 'usr_a', displayName: 'A', joinTime: minutes(minute) });
}

const savedGps = () =>
    mocks.addGPSToDatabase.mock.calls.map(([feed]) => [feed.previousLocation, feed.location, feed.time]);

describe('time a friend spent in the previous instance', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: START });
        mocks.addGPSToDatabase.mockReset();
        mocks.userStore.cachedUsers.clear();
        mocks.userStore.currentTravelers.clear();
        mocks.lastLocation.playerList.clear();
        mocks.lastLocation.friendList.clear();
        mocks.friendStore.friends.clear();
        mocks.friendStore.friends.set('usr_a', { id: 'usr_a' });
        applyUser({ id: 'usr_a', displayName: 'A', state: 'online', location: WORLD_A });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test('is saved when the game log saw the friend join my instance first', async () => {
        await receiveLocation(60, 'traveling', WORLD_B);
        joinMyInstance(61);
        const ref = await receiveLocation(62, WORLD_B);

        expect(savedGps()).toEqual([[WORLD_A, WORLD_B, 60 * MINUTE]]);
        expect(ref.$location_at).toBe(minutes(61));
    });

    test('keeps the instance timer valid when the friend rejoins the same instance', async () => {
        await receiveLocation(60, 'traveling', WORLD_A);
        joinMyInstance(61);
        const ref = await receiveLocation(62, WORLD_A);

        expect(savedGps()).toEqual([]);
        expect(ref.$location_at).toBe(minutes(2));
    });

    test('does not restart the timer of a player whose location becomes known after befriending them', async () => {
        await receiveLocation(10, 'offline');
        joinMyInstance(20);
        const ref = await receiveLocation(60, WORLD_B);

        expect(savedGps()).toEqual([]);
        expect(ref.$location_at).toBe(minutes(20));
    });

    test('is still saved when the friend moves between instances I am not in', async () => {
        await receiveLocation(60, 'traveling', WORLD_B);
        const ref = await receiveLocation(62, WORLD_B);

        expect(savedGps()).toEqual([[WORLD_A, WORLD_B, 60 * MINUTE]]);
        expect(ref.$location_at).toBe(minutes(62));
    });
});
