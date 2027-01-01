import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    gameLogService: {
        setDateTill: vi.fn(),
        getAll: vi.fn()
    },
    database: {
        getLastDateGameLogDatabase: vi.fn(),
        addGamelogJoinLeaveToDatabase: vi.fn(),
        getGamelogDatabase: vi.fn()
    },
    gameLogStore: {
        lastVideoUrl: '',
        hasNowPlayingProducer: () => false,
        setLastVideoUrl: vi.fn(),
        addGameLogVideo: vi.fn(),
        addGameLog: vi.fn()
    },
    gameStore: { isGameRunning: false },
    locationStore: {
        lastLocation: null,
        setLastLocation: vi.fn()
    },
    runUpdateCurrentUserLocationFlow: vi.fn()
}));

vi.mock('vue-sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('../../shared/utils', () => ({
    createJoinLeaveEntry: (type, created_at, displayName, location, userId) => ({
        type,
        created_at,
        displayName,
        location,
        userId
    }),
    findUserByDisplayName: vi.fn()
}));
vi.mock('../../plugins/i18n', () => ({ i18n: { global: { t: (key) => key } } }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {}, logWebRequest: vi.fn() }));
vi.mock('../../services/config', () => ({ default: {} }));
vi.mock('../../services/database', () => ({ database: mocks.database }));
vi.mock('../../services/gameLog.js', () => ({ default: mocks.gameLogService }));
vi.mock('../../services/watchState', () => ({ watchState: {} }));
vi.mock('../../api', () => ({ userRequest: { getUser: vi.fn(), getPublicProfile: vi.fn() } }));
vi.mock('../locationCoordinator', () => ({
    runLastLocationResetFlow: vi.fn(),
    runUpdateCurrentUserLocationFlow: mocks.runUpdateCurrentUserLocationFlow
}));
vi.mock('../../stores/settings/advanced', () => ({ useAdvancedSettingsStore: () => ({ gameLogDisabled: false }) }));
vi.mock('../../stores/settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../../stores/friend', () => ({
    useFriendStore: () => ({ friends: new Map([['usr_friend', {}]]), updateFriendLastSeen: vi.fn() })
}));
vi.mock('../../stores/gallery', () => ({ useGalleryStore: () => ({}) }));
vi.mock('../../stores/game', () => ({ useGameStore: () => mocks.gameStore }));
vi.mock('../../stores/gameLog', () => ({ useGameLogStore: () => mocks.gameLogStore }));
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
vi.mock('../../stores/notification', () => ({ useNotificationStore: () => ({ queueGameLogNoty: vi.fn() }) }));
vi.mock('../../stores/photon', () => ({ usePhotonStore: () => ({}) }));
vi.mock('../../stores/sharedFeed', () => ({ useSharedFeedStore: () => ({ addEntry: vi.fn() }) }));
vi.mock('../../stores/user', () => ({
    useUserStore: () => ({
        cachedUsers: new Map([['usr_friend', {}]]),
        cachedProfiles: new Map([['usr_friend', {}]]),
        currentUser: { id: 'usr_me' },
        applyUserDialogLocation: vi.fn()
    })
}));
vi.mock('../../stores/vr', () => ({ useVrStore: () => ({ updateVRLastLocation: vi.fn() }) }));
vi.mock('../../stores/vrcx', () => ({ useVrcxStore: () => ({}) }));

import { getGameLogTable, tryLoadPlayerList } from '../gameLogCoordinator';

const videoPlay = (videoUrl) => ({ dt: '2026-12-31T20:00:00.000Z', type: 'video-play', videoUrl, displayName: '' });
const playerJoined = {
    dt: '2026-12-31T20:00:01.000Z',
    type: 'player-joined',
    displayName: 'Friend',
    userId: 'usr_friend'
};

async function processBacklog(entries) {
    mocks.gameLogService.getAll.mockResolvedValue(entries);
    const done = getGameLogTable();
    await vi.advanceTimersByTimeAsync(10000);
    await done;
}

describe('getGameLogTable', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        mocks.gameStore.isGameRunning = false;
        mocks.locationStore.lastLocation = { location: '', playerList: new Map(), friendList: new Map() };
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mocks.gameLogStore.addGameLogVideo.mockReset();
        mocks.database.addGamelogJoinLeaveToDatabase.mockReset().mockResolvedValue(null);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    test('keeps the raw video URL when it has an invalid percent escape and saves later entries', async () => {
        await processBacklog([videoPlay('https://example.com/caf%E9.mp4'), playerJoined]);

        expect(mocks.gameLogStore.addGameLogVideo).toHaveBeenCalledWith(
            expect.objectContaining({ videoUrl: 'https://example.com/caf%E9.mp4' }),
            '',
            ''
        );
        expect(mocks.database.addGamelogJoinLeaveToDatabase).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'OnPlayerJoined', userId: 'usr_friend' })
        );
    });

    test('still decodes valid video URLs', async () => {
        await processBacklog([videoPlay('https://example.com/caf%C3%A9.mp4')]);

        expect(mocks.gameLogStore.addGameLogVideo).toHaveBeenCalledWith(
            expect.objectContaining({ videoUrl: 'https://example.com/café.mp4' }),
            '',
            ''
        );
    });

    test('processes the remaining entries when one of them fails', async () => {
        mocks.gameLogStore.addGameLogVideo.mockRejectedValue(new Error('database is locked'));

        await processBacklog([videoPlay('https://example.com/video.mp4'), playerJoined]);

        expect(mocks.database.addGamelogJoinLeaveToDatabase).toHaveBeenCalledTimes(1);
    });
});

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
        mocks.gameStore.isGameRunning = true;
    });

    test.each([
        ['is the oldest entry', [location(1), joined(1)]],
        ['follows an earlier instance', [location(0), joined(0), location(1), joined(1)]]
    ])('restores the players when the current instance %s', async (_name, data) => {
        mocks.database.getGamelogDatabase.mockResolvedValue(data);

        await tryLoadPlayerList();

        expect(mocks.locationStore.lastLocation.location).toBe('wrld_1:1');
        expect([...mocks.locationStore.lastLocation.playerList.keys()]).toEqual(['usr_friend']);
        expect([...mocks.locationStore.lastLocation.friendList.keys()]).toEqual(['usr_friend']);
        expect(mocks.runUpdateCurrentUserLocationFlow).toHaveBeenCalledOnce();
    });

    test('does nothing when there is no instance in the log', async () => {
        mocks.database.getGamelogDatabase.mockResolvedValue([joined(1)]);

        await tryLoadPlayerList();

        expect(mocks.locationStore.setLastLocation).not.toHaveBeenCalled();
        expect(mocks.runUpdateCurrentUserLocationFlow).not.toHaveBeenCalled();
    });
});
