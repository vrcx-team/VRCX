import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const mocks = vi.hoisted(() => {
    // stands in for store members these tests don't look at
    const stub = (members = {}) =>
        new Proxy(members, {
            get: (target, key) => {
                if (!(key in target)) {
                    target[key] = vi.fn();
                }
                return target[key];
            }
        });
    return {
        stub,
        rows: [],
        backlog: [],
        updateLocationTime: vi.fn(),
        updateFriendLastSeen: vi.fn(),
        gameStore: {
            isGameRunning: false,
            isSteamVRRunning: false,
            isGameNoVR: true,
            setIsGameRunning(value) {
                this.isGameRunning = value;
            }
        }
    };
});

vi.mock('vue-sonner', () => ({ toast: vi.fn() }));
vi.mock('../../shared/utils', async () => ({
    ...(await import('../../shared/utils/gameLog')),
    ...(await import('../../shared/utils/locationParser')),
    ...(await import('../../shared/utils/instance')),
    findUserByDisplayName: vi.fn(),
    getGroupName: async () => '',
    getWorldName: async () => 'World',
    replaceBioSymbols: (text) => text
}));
vi.mock('../../plugins/i18n', () => ({ i18n: { global: { t: (key) => key } } }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {}, logWebRequest: vi.fn() }));
vi.mock('../../services/config', () => ({ default: { setBool: async () => {}, setString: async () => {} } }));
vi.mock('../../services/watchState', () => ({ watchState: {} }));
vi.mock('../../services/gameLog.js', () => ({
    default: { setDateTill: async () => {}, getAll: async () => mocks.backlog }
}));
vi.mock('../../services/database', () => {
    const insert = (entry) => {
        const isDuplicate = mocks.rows.some(
            (row) =>
                row.created_at === entry.created_at && row.type === entry.type && row.displayName === entry.displayName
        );
        if (isDuplicate) {
            return undefined;
        }
        mocks.rows.push({ ...entry });
        return { ...entry, rowId: mocks.rows.length };
    };
    return {
        database: {
            getLastDateGameLogDatabase: async () => '',
            getGamelogDatabase: async () =>
                mocks.rows.map((row) => ({ ...row })).sort((a, b) => a.created_at.localeCompare(b.created_at)),
            lookupGameLogDatabase: async () => mocks.rows.filter((row) => row.type === 'Location').slice(-1),
            addGamelogLocationToDatabase: async (entry) => insert(entry),
            addGamelogJoinLeaveToDatabase: async (entry) => insert(entry),
            addGamelogJoinLeaveBulk: async (entries) => entries.map(insert).filter(Boolean),
            updateGamelogLocationTimeToDatabase: mocks.updateLocationTime
        }
    };
});
vi.mock('../../api', () => ({ userRequest: { getUser: vi.fn(), getPublicProfile: vi.fn() } }));
vi.mock('../avatarCoordinator', () => ({ addAvatarWearTime: vi.fn() }));
vi.mock('../../stores/settings/advanced', () => ({ useAdvancedSettingsStore: () => ({ gameLogDisabled: false }) }));
vi.mock('../../stores/settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../../stores/avatar', () => ({ useAvatarStore: () => ({}) }));
vi.mock('../../stores/friend', () => ({
    useFriendStore: () => ({
        friends: new Map([['usr_friend', {}]]),
        updateFriendLastSeen: mocks.updateFriendLastSeen
    })
}));
vi.mock('../../stores/gallery', () => ({ useGalleryStore: () => ({}) }));
vi.mock('../../stores/game', () => ({ useGameStore: () => mocks.gameStore }));
vi.mock('../../stores/gameLog', async () => {
    const { database } = await import('../../services/database');
    const store = mocks.stub({
        state: { lastLocationAvatarList: new Map() },
        addGamelogLocationToDatabase: database.addGamelogLocationToDatabase
    });
    return { useGameLogStore: () => store };
});
vi.mock('../../stores/instance', () => ({ useInstanceStore: () => mocks.stub() }));
vi.mock('../../stores/launch', () => ({ useLaunchStore: () => ({}) }));
vi.mock('../../stores/modal', () => ({ useModalStore: () => ({}) }));
vi.mock('../../stores/notification', () => ({ useNotificationStore: () => mocks.stub() }));
vi.mock('../../stores/photon', () => ({
    usePhotonStore: () => mocks.stub({ photonLobbyAvatars: new Map() })
}));
vi.mock('../../stores/sharedFeed', () => ({ useSharedFeedStore: () => mocks.stub() }));
vi.mock('../../stores/updateLoop', () => ({ useUpdateLoopStore: () => mocks.stub() }));
vi.mock('../../stores/user', () => ({
    useUserStore: () =>
        mocks.stub({
            cachedUsers: new Map([['usr_friend', {}]]),
            cachedProfiles: new Map(),
            currentUser: { id: 'usr_me' }
        })
}));
vi.mock('../../stores/vr', () => ({ useVrStore: () => mocks.stub() }));
vi.mock('../../stores/vrcx', () => ({ useVrcxStore: () => ({}) }));
vi.mock('../../stores/world', () => ({ useWorldStore: () => ({}) }));

import { getGameLogTable, tryLoadPlayerList } from '../gameLogCoordinator';
import { runSetCurrentUserLocationFlow } from '../locationCoordinator';
import { runUpdateIsGameRunningFlow } from '../gameCoordinator';
import { useLocationStore } from '../../stores/location';

const INSTANCE = 'wrld_a:1~region(eu)';
const entered = (dt) => ({ type: 'location', dt, location: INSTANCE, worldName: 'World' });
const joined = (name, dt) => ({ type: 'player-joined', dt, displayName: name, userId: `usr_${name}` });
const leaveRows = () => mocks.rows.filter((row) => row.type === 'OnPlayerLeft');

async function processBacklog(backlog) {
    mocks.backlog = backlog;
    const done = getGameLogTable();
    await vi.advanceTimersByTimeAsync(10000);
    await done;
}

describe('player list when the game running state changes', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime('2026-12-31T20:00:00.000Z');
        vi.clearAllMocks();
        setActivePinia(createPinia());
        mocks.rows.length = 0;
        mocks.gameStore.isGameRunning = false;
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test('does not log players from the backlog as leaving when VRChat is detected', async () => {
        await processBacklog([
            entered('2026-12-31T12:00:00.000Z'),
            joined('friend', '2026-12-31T12:00:10.000Z'),
            joined('other', '2026-12-31T12:00:10.000Z')
        ]);

        await runUpdateIsGameRunningFlow(true, false);

        expect(leaveRows()).toEqual([]);
        expect(mocks.updateFriendLastSeen).not.toHaveBeenCalledWith('usr_other', expect.anything());
    });

    test('restores the current players when login finishes after the backlog', async () => {
        await processBacklog([
            entered('2026-12-31T19:50:00.000Z'),
            joined('friend', '2026-12-31T19:50:10.000Z'),
            joined('other', '2026-12-31T19:50:10.000Z')
        ]);

        await runUpdateIsGameRunningFlow(true, false);
        await tryLoadPlayerList();

        const { lastLocation } = useLocationStore();
        expect(lastLocation.location).toBe(INSTANCE);
        expect([...lastLocation.playerList.keys()]).toEqual(['usr_friend', 'usr_other']);
        expect([...lastLocation.friendList.keys()]).toEqual(['usr_friend']);
    });

    test('still logs players as leaving when VRChat stops', async () => {
        await runUpdateIsGameRunningFlow(true, false);
        await processBacklog([
            entered('2026-12-31T19:50:00.000Z'),
            joined('friend', '2026-12-31T19:55:00.000Z'),
            joined('other', '2026-12-31T20:00:00.000Z')
        ]);
        vi.setSystemTime('2026-12-31T20:05:00.000Z');

        await runUpdateIsGameRunningFlow(false, false);

        expect(leaveRows().map(({ userId, location, time }) => ({ userId, location, time }))).toEqual(
            expect.arrayContaining([
                { userId: 'usr_friend', location: INSTANCE, time: 600000 },
                { userId: 'usr_other', location: INSTANCE, time: 300000 }
            ])
        );
        expect(leaveRows()).toHaveLength(2);
    });

    test('still stores the time spent in an instance on Quest when VRChat starts on PC', async () => {
        await runSetCurrentUserLocationFlow(INSTANCE, '');
        vi.setSystemTime('2026-12-31T20:30:00.000Z');

        await runUpdateIsGameRunningFlow(true, false);

        expect(mocks.updateLocationTime).toHaveBeenCalledExactlyOnceWith({
            created_at: '2026-12-31T20:00:00.000Z',
            time: 1800000
        });
    });
});
