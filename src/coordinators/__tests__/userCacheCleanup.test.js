import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    friendStore: { friends: new Map(), reindexSortedFriend: vi.fn() },
    lastLocation: null,
    userStore: {
        applyUserLanguage: vi.fn(),
        cachedProfiles: new Map(),
        cachedUsers: new Map(),
        currentTravelers: new Map(),
        currentUser: { id: 'usr_me' },
        customUserTags: new Map(),
        rebuildCachedUserDisplayNameIndex: vi.fn(),
        setCachedUser: (ref) => mocks.userStore.cachedUsers.set(ref.id, ref),
        state: { instancePlayerCount: new Map() },
        userDialog: {}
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
vi.mock('../../services/database', () => ({ database: {} }));
vi.mock('../../services/request', () => ({ processBulk: vi.fn(), request: vi.fn() }));
vi.mock('../../services/watchState', () => ({ watchState: { isFriendsLoaded: true } }));
vi.mock('../../shared/utils', async () => ({
    ...(await vi.importActual('../../shared/utils/base/array')),
    ...(await vi.importActual('../../shared/utils/cacheUtils')),
    ...(await vi.importActual('../../shared/utils/instance')),
    ...(await vi.importActual('../../shared/utils/locationParser')),
    ...(await vi.importActual('../../shared/utils/userTransforms'))
}));
vi.mock('../../stores/auth', () => ({ useAuthStore: () => ({}) }));
vi.mock('../../stores/avatar', () => ({ useAvatarStore: () => ({}) }));
vi.mock('../../stores/favorite', () => ({ useFavoriteStore: () => ({}) }));
vi.mock('../../stores/feed', () => ({ useFeedStore: () => ({}) }));
vi.mock('../../stores/friend', () => ({ useFriendStore: () => mocks.friendStore }));
vi.mock('../../stores/game', () => ({ useGameStore: () => ({}) }));
vi.mock('../../stores/instance', () => ({
    useInstanceStore: () => ({ cachedInstances: new Map(), getCurrentInstanceUserList: vi.fn() })
}));
vi.mock('../../stores/location', () => ({ useLocationStore: () => ({ lastLocation: mocks.lastLocation }) }));
vi.mock('../../stores/moderation', () => ({ useModerationStore: () => ({ getUserModerations: () => ({}) }) }));
vi.mock('../../stores/notification', () => ({ useNotificationStore: () => ({}) }));
vi.mock('../../stores/photon', () => ({ usePhotonStore: () => ({ photonLobby: new Map() }) }));
vi.mock('../../stores/search', () => ({ useSearchStore: () => ({}) }));
vi.mock('../../stores/settings/appearance', () => ({
    useAppearanceSettingsStore: () => ({ applyUserTrustLevel: vi.fn() })
}));
vi.mock('../../stores/settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../../stores/sharedFeed', () => ({ useSharedFeedStore: () => ({}) }));
vi.mock('../../stores/ui', () => ({ useUiStore: () => ({}) }));
vi.mock('../../stores/user', () => ({ useUserStore: () => mocks.userStore }));
vi.mock('../avatarCoordinator', () => ({}));
vi.mock('../favoriteCoordinator', () => ({ applyFavorite: vi.fn() }));
vi.mock('../friendPresenceCoordinator', () => ({ runUpdateFriendFlow: vi.fn() }));
vi.mock('../friendRelationshipCoordinator', () => ({ userOnFriend: vi.fn() }));
vi.mock('../groupCoordinator', () => ({}));
vi.mock('../locationCoordinator', () => ({ runUpdateCurrentUserLocationFlow: vi.fn() }));
vi.mock('../memoCoordinator', () => ({ getUserMemo: vi.fn() }));
vi.mock('../searchIndexCoordinator', () => ({ syncFriendSearchIndex: vi.fn() }));
vi.mock('../userEventCoordinator', () => ({}));
vi.mock('../userSessionCoordinator', () => ({}));

import { applyUser } from '../userCoordinator';

const cache = (id) => applyUser({ id, displayName: id });
const isCached = (id) => mocks.userStore.cachedUsers.has(id);

/** Caches more strangers than the cache keeps. */
function cacheStrangers() {
    for (let i = 0; i < 400; i++) {
        cache(`usr_stranger_${i}`);
    }
}

describe('user cache cleanup', () => {
    beforeEach(() => {
        mocks.userStore.cachedUsers.clear();
        mocks.friendStore.friends.clear();
        mocks.lastLocation = { playerList: new Map(), friendList: new Map() };
    });

    test('keeps the current user', () => {
        cache('usr_me');

        cacheStrangers();

        expect(isCached('usr_me')).toBe(true);
    });

    test('keeps a player of the current instance until they leave', () => {
        cache('usr_player');
        mocks.lastLocation.playerList.set('usr_player', { userId: 'usr_player', displayName: 'usr_player' });

        cacheStrangers();
        expect(isCached('usr_player')).toBe(true);

        mocks.lastLocation = { playerList: new Map(), friendList: new Map() };
        cache('usr_last');
        expect(isCached('usr_player')).toBe(false);
    });

    test('keeps friends and still removes the oldest strangers', () => {
        mocks.friendStore.friends.set('usr_friend', { id: 'usr_friend' });
        cache('usr_friend');

        cacheStrangers();

        expect(isCached('usr_friend')).toBe(true);
        expect(isCached('usr_stranger_0')).toBe(false);
        expect(isCached('usr_stranger_399')).toBe(true);
        expect(mocks.userStore.cachedUsers.size).toBeLessThan(310);
    });
});
