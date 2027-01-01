import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    fetch: vi.fn(),
    getFriendLogHistoryForUserId: vi.fn(),
    getUserStats: vi.fn(),
    friendStore: { friends: new Map() },
    userStore: {
        applyUserDialogLocation: vi.fn(),
        cachedProfiles: new Map(),
        cachedUsers: new Map(),
        currentUser: { id: 'usr_me', hasSharedConnectionsOptOut: true },
        showUserDialogHistory: new Set(),
        userDialog: {}
    }
}));

vi.mock('vue-sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('../../api', () => ({
    avatarRequest: {},
    queryRequest: { fetch: mocks.fetch },
    userRequest: { getPublicProfile: () => new Promise(() => {}) }
}));
vi.mock('../../plugins/i18n', () => ({ i18n: { global: { t: (key) => key } } }));
vi.mock('../../queries', () => ({ patchUserFromEvent: vi.fn() }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {} }));
vi.mock('../../services/database', () => ({
    database: {
        getFriendLogHistoryForUserId: mocks.getFriendLogHistoryForUserId,
        getUserStats: mocks.getUserStats
    }
}));
vi.mock('../../services/request', () => ({ processBulk: vi.fn(), request: vi.fn() }));
vi.mock('../../services/watchState', () => ({ watchState: { isFriendsLoaded: true } }));
vi.mock('../../shared/utils', () => ({}));
vi.mock('../../stores/auth', () => ({ useAuthStore: () => ({}) }));
vi.mock('../../stores/avatar', () => ({ useAvatarStore: () => ({}) }));
vi.mock('../../stores/favorite', () => ({
    useFavoriteStore: () => ({ getCachedFavoritesByObjectId: vi.fn(), isInAnyLocalFriendGroup: vi.fn() })
}));
vi.mock('../../stores/feed', () => ({ useFeedStore: () => ({}) }));
vi.mock('../../stores/friend', () => ({ useFriendStore: () => mocks.friendStore }));
vi.mock('../../stores/game', () => ({ useGameStore: () => ({}) }));
vi.mock('../../stores/instance', () => ({ useInstanceStore: () => ({}) }));
vi.mock('../../stores/location', () => ({
    useLocationStore: () => ({ lastLocation: { playerList: new Map() } })
}));
vi.mock('../../stores/moderation', () => ({
    useModerationStore: () => ({ cachedPlayerModerations: new Map() })
}));
vi.mock('../../stores/notification', () => ({ useNotificationStore: () => ({}) }));
vi.mock('../../stores/photon', () => ({ usePhotonStore: () => ({}) }));
vi.mock('../../stores/search', () => ({ useSearchStore: () => ({}) }));
vi.mock('../../stores/settings/appearance', () => ({ useAppearanceSettingsStore: () => ({}) }));
vi.mock('../../stores/settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../../stores/sharedFeed', () => ({ useSharedFeedStore: () => ({}) }));
vi.mock('../../stores/ui', () => ({
    useUiStore: () => ({ openDialog: () => false, setDialogCrumbLabel: vi.fn() })
}));
vi.mock('../../stores/user', () => ({ useUserStore: () => mocks.userStore }));
vi.mock('../avatarCoordinator', () => ({}));
vi.mock('../favoriteCoordinator', () => ({}));
vi.mock('../friendPresenceCoordinator', () => ({}));
vi.mock('../friendRelationshipCoordinator', () => ({}));
vi.mock('../groupCoordinator', () => ({ handleGroupRepresented: vi.fn() }));
vi.mock('../locationCoordinator', () => ({}));
vi.mock('../memoCoordinator', () => ({ getUserMemo: async () => ({}) }));
vi.mock('../searchIndexCoordinator', () => ({}));
vi.mock('../userEventCoordinator', () => ({}));
vi.mock('../userSessionCoordinator', () => ({}));

import { showUserDialog } from '../userCoordinator';

function statsFor(userId) {
    return {
        userId,
        lastSeen: '',
        joinCount: 1,
        timeSpent: 1,
        previousDisplayNames: new Map([[`old name of ${userId}`, '2026-01-01T00:00:00.000Z']])
    };
}

const shownNames = () => mocks.userStore.userDialog.previousDisplayNames.map((x) => x.displayName);

describe('previous display names in the user dialog', () => {
    beforeEach(() => {
        vi.stubGlobal('AppApi', { SendIpc: vi.fn(), GetVRChatUserModeration: async () => 0 });
        mocks.userStore.userDialog = {};
        mocks.fetch.mockImplementation(async (_name, { userId }) => ({ ref: { id: userId } }));
        mocks.getUserStats.mockReset().mockImplementation(async (ref) => statsFor(ref.id));
        mocks.getFriendLogHistoryForUserId.mockReset().mockResolvedValue([]);
    });

    test('ignores the stats of a user whose dialog was replaced while they loaded', async () => {
        const slowStats = Promise.withResolvers();
        mocks.getUserStats.mockReturnValueOnce(slowStats.promise);
        showUserDialog('usr_a');
        await vi.waitFor(() => expect(mocks.getUserStats).toHaveBeenCalledTimes(1));

        showUserDialog('usr_b');
        await vi.waitFor(() => expect(shownNames()).toEqual(['old name of usr_b']));
        slowStats.resolve(statsFor('usr_a'));
        await new Promise((resolve) => setTimeout(resolve));

        expect(shownNames()).toEqual(['old name of usr_b']);
    });

    test('ignores the friend log of a user whose dialog was replaced while it loaded', async () => {
        const slowHistory = Promise.withResolvers();
        mocks.getFriendLogHistoryForUserId.mockReturnValueOnce(slowHistory.promise);
        showUserDialog('usr_a');
        await vi.waitFor(() => expect(mocks.getFriendLogHistoryForUserId).toHaveBeenCalledTimes(1));

        showUserDialog('usr_b');
        await vi.waitFor(() => expect(shownNames()).toEqual(['old name of usr_b']));
        slowHistory.resolve([]);
        await new Promise((resolve) => setTimeout(resolve));

        expect(shownNames()).toEqual(['old name of usr_b']);
    });

    test('lists a name once when the same user is reopened while the stats load', async () => {
        const slowStats = Promise.withResolvers();
        mocks.getUserStats.mockReturnValueOnce(slowStats.promise);
        showUserDialog('usr_a');
        await vi.waitFor(() => expect(mocks.getUserStats).toHaveBeenCalledTimes(1));

        showUserDialog('usr_b');
        showUserDialog('usr_a');
        await vi.waitFor(() => expect(shownNames()).toEqual(['old name of usr_a']));
        slowStats.resolve(statsFor('usr_a'));
        await new Promise((resolve) => setTimeout(resolve));

        expect(shownNames()).toEqual(['old name of usr_a']);
    });
});
