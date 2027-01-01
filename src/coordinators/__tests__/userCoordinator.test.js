import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    fetch: vi.fn(() => new Promise(() => {})),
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
vi.mock('../../services/database', () => ({ database: {} }));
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

describe('showUserDialog', () => {
    beforeEach(() => {
        vi.stubGlobal('AppApi', { SendIpc: vi.fn() });
        mocks.friendStore.friends.clear();
    });

    test('does not mark a user who is not a friend as a friend', () => {
        showUserDialog('usr_stranger');

        expect(mocks.userStore.userDialog.isFriend).toBe(false);
    });

    test('marks a friend as a friend', () => {
        const friend = { id: 'usr_friend', state: 'online' };
        mocks.friendStore.friends.set('usr_friend', friend);

        showUserDialog('usr_friend');

        expect(mocks.userStore.userDialog.friend).toBe(friend);
        expect(mocks.userStore.userDialog.isFriend).toBe(true);
    });
});
