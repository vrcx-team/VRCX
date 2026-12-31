import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    getGamelogDatabase: vi.fn(),
    gameStore: { isGameRunning: true },
    locationStore: {
        lastLocation: null,
        setLastLocation: vi.fn()
    },
    runUpdateCurrentUserLocationFlow: vi.fn()
}));

vi.mock('vue-sonner', () => ({ toast: vi.fn() }));
vi.mock('../../shared/utils', () => ({ findUserByDisplayName: vi.fn() }));
vi.mock('../../plugins/i18n', () => ({ i18n: { global: { t: (key) => key } } }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {}, logWebRequest: vi.fn() }));
vi.mock('../../services/database', () => ({
    database: { getGamelogDatabase: mocks.getGamelogDatabase }
}));
vi.mock('../../services/gameLog.js', () => ({ default: {} }));
vi.mock('../../services/watchState', () => ({ watchState: {} }));
vi.mock('../../api', () => ({ userRequest: { getUser: vi.fn(), getPublicProfile: vi.fn() } }));
vi.mock('../locationCoordinator', () => ({
    runLastLocationResetFlow: vi.fn(),
    runUpdateCurrentUserLocationFlow: mocks.runUpdateCurrentUserLocationFlow
}));
vi.mock('../../stores/settings/advanced', () => ({ useAdvancedSettingsStore: () => ({}) }));
vi.mock('../../stores/settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../../stores/friend', () => ({ useFriendStore: () => ({ friends: new Map([['usr_friend', {}]]) }) }));
vi.mock('../../stores/gallery', () => ({ useGalleryStore: () => ({}) }));
vi.mock('../../stores/game', () => ({ useGameStore: () => mocks.gameStore }));
vi.mock('../../stores/gameLog', () => ({ useGameLogStore: () => ({}) }));
vi.mock('../../stores/instance', () => ({
    useInstanceStore: () => ({
        updateCurrentInstanceWorld: vi.fn(),
        getCurrentInstanceUserList: vi.fn(),
        applyWorldDialogInstances: vi.fn(),
        applyGroupDialogInstances: vi.fn()
    })
}));
vi.mock('../../stores/location', () => ({ useLocationStore: () => mocks.locationStore }));
vi.mock('../../stores/modal', () => ({ useModalStore: () => ({}) }));
vi.mock('../../stores/notification', () => ({ useNotificationStore: () => ({}) }));
vi.mock('../../stores/photon', () => ({ usePhotonStore: () => ({}) }));
vi.mock('../../stores/sharedFeed', () => ({ useSharedFeedStore: () => ({}) }));
vi.mock('../../stores/user', () => ({
    useUserStore: () => ({
        cachedUsers: new Map([['usr_friend', {}]]),
        cachedProfiles: new Map([['usr_friend', {}]]),
        applyUserDialogLocation: vi.fn()
    })
}));
vi.mock('../../stores/vr', () => ({ useVrStore: () => ({ updateVRLastLocation: vi.fn() }) }));
vi.mock('../../stores/vrcx', () => ({ useVrcxStore: () => ({}) }));

import { tryLoadPlayerList } from '../gameLogCoordinator';

const location = (minute) => ({
    type: 'Location',
    created_at: `2026-01-01T10:0${minute}:00.000Z`,
    location: `wrld_${minute}:1`,
    worldName: `World ${minute}`
});
const joined = (minute) => ({
    type: 'OnPlayerJoined',
    created_at: `2026-01-01T10:0${minute}:30.000Z`,
    displayName: 'Friend',
    userId: 'usr_friend'
});

describe('tryLoadPlayerList', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.locationStore.setLastLocation.mockImplementation((value) => {
            mocks.locationStore.lastLocation = value;
        });
        mocks.locationStore.lastLocation = null;
    });

    test.each([
        ['is the oldest entry', [location(1), joined(1)]],
        ['follows an earlier instance', [location(0), joined(0), location(1), joined(1)]]
    ])('restores the players when the current instance %s', async (_name, data) => {
        mocks.getGamelogDatabase.mockResolvedValue(data);

        await tryLoadPlayerList();

        expect(mocks.locationStore.lastLocation.location).toBe('wrld_1:1');
        expect([...mocks.locationStore.lastLocation.playerList.keys()]).toEqual(['usr_friend']);
        expect([...mocks.locationStore.lastLocation.friendList.keys()]).toEqual(['usr_friend']);
        expect(mocks.runUpdateCurrentUserLocationFlow).toHaveBeenCalledOnce();
    });

    test('does nothing when there is no instance in the log', async () => {
        mocks.getGamelogDatabase.mockResolvedValue([joined(1)]);

        await tryLoadPlayerList();

        expect(mocks.locationStore.setLastLocation).not.toHaveBeenCalled();
        expect(mocks.runUpdateCurrentUserLocationFlow).not.toHaveBeenCalled();
    });
});
