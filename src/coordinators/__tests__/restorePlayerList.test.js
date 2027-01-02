import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null, locationStore: { lastLocation: null } }));

vi.mock('vue-sonner', () => ({ toast: vi.fn() }));
vi.mock('../../shared/utils', () => ({ findUserByDisplayName: vi.fn() }));
vi.mock('../../plugins/i18n', () => ({ i18n: { global: { t: (key) => key } } }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {}, logWebRequest: vi.fn() }));
vi.mock('../../services/config', () => ({ default: {} }));
vi.mock('../../services/gameLog.js', () => ({ default: {} }));
vi.mock('../../services/sqlite.js', () => ({
    default: {
        execute: async (callback, sql, args) => {
            mocks.db
                .prepare(sql)
                .all(...(args ? [args] : []))
                .forEach((row) => callback(Object.values(row)));
        },
        executeNonQuery: async (sql) => mocks.db.exec(sql)
    }
}));
vi.mock('../../services/watchState', () => ({ watchState: {} }));
vi.mock('../../api', () => ({ userRequest: { getUser: vi.fn(), getPublicProfile: vi.fn() } }));
vi.mock('../locationCoordinator', () => ({
    runLastLocationResetFlow: vi.fn(),
    runUpdateCurrentUserLocationFlow: vi.fn()
}));
vi.mock('../../stores/settings/advanced', () => ({ useAdvancedSettingsStore: () => ({}) }));
vi.mock('../../stores/settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../../stores/friend', () => ({ useFriendStore: () => ({ friends: new Map([['usr_1', {}]]) }) }));
vi.mock('../../stores/gallery', () => ({ useGalleryStore: () => ({}) }));
vi.mock('../../stores/game', () => ({ useGameStore: () => ({ isGameRunning: true }) }));
vi.mock('../../stores/gameLog', () => ({ useGameLogStore: () => ({}) }));
vi.mock('../../stores/instance', () => ({
    useInstanceStore: () => ({
        updateCurrentInstanceWorld: vi.fn(),
        getCurrentInstanceUserList: vi.fn(),
        applyWorldDialogInstances: vi.fn(),
        applyGroupDialogInstances: vi.fn()
    })
}));
vi.mock('../../stores/location', () => ({
    useLocationStore: () => ({
        ...mocks.locationStore,
        get lastLocation() {
            return mocks.locationStore.lastLocation;
        },
        setLastLocation(value) {
            mocks.locationStore.lastLocation = value;
        }
    })
}));
vi.mock('../../stores/modal', () => ({ useModalStore: () => ({}) }));
vi.mock('../../stores/notification', () => ({ useNotificationStore: () => ({}) }));
vi.mock('../../stores/photon', () => ({ usePhotonStore: () => ({}) }));
vi.mock('../../stores/sharedFeed', () => ({ useSharedFeedStore: () => ({}) }));
vi.mock('../../stores/user', () => ({
    useUserStore: () => ({ cachedUsers: new Map(), cachedProfiles: new Map(), applyUserDialogLocation: vi.fn() })
}));
vi.mock('../../stores/vr', () => ({ useVrStore: () => ({ updateVRLastLocation: vi.fn() }) }));
vi.mock('../../stores/vrcx', () => ({ useVrcxStore: () => ({}) }));

import { database } from '../../services/database';
import { tryLoadPlayerList } from '../gameLogCoordinator';

const at = (second) => new Date(Date.parse('2026-12-31T12:00:00.000Z') + second * 1000).toJSON();

function addLocation(second, location) {
    mocks.db
        .prepare('INSERT INTO gamelog_location (created_at, location, world_name) VALUES (?, ?, ?)')
        .run(at(second), location, 'World');
}

function addPlayer(second, type, id) {
    mocks.db
        .prepare('INSERT INTO gamelog_join_leave (created_at, type, display_name, user_id) VALUES (?, ?, ?, ?)')
        .run(at(second), type, `Player ${id}`, `usr_${id}`);
}

const playerIds = () => [...mocks.locationStore.lastLocation.playerList.keys()];

describe('restoring the player list from the game log', () => {
    beforeEach(async () => {
        vi.useFakeTimers();
        vi.setSystemTime(at(7200));
        mocks.locationStore.lastLocation = null;
        mocks.db = new DatabaseSync(':memory:');
        await database.initTables();
    });

    afterEach(() => {
        mocks.db.close();
        vi.useRealTimers();
    });

    test('keeps everyone still in an instance with more log rows than the table size limit', async () => {
        addLocation(0, 'wrld_busy:1');
        addPlayer(5, 'OnPlayerJoined', 1);
        addPlayer(5, 'OnPlayerJoined', 2);
        for (let id = 100; id < 400; id++) {
            addPlayer(id, 'OnPlayerJoined', id);
            addPlayer(id + 1, 'OnPlayerLeft', id);
        }

        await tryLoadPlayerList();

        const { lastLocation } = mocks.locationStore;
        expect(lastLocation).toMatchObject({ location: 'wrld_busy:1', date: Date.parse(at(0)) });
        expect(playerIds()).toEqual(['usr_1', 'usr_2']);
        expect([...lastLocation.friendList.keys()]).toEqual(['usr_1']);
    });

    test('ignores players of the previous instance', async () => {
        addLocation(0, 'wrld_previous:1');
        addPlayer(5, 'OnPlayerJoined', 1);
        addPlayer(5, 'OnPlayerJoined', 2);
        addPlayer(60, 'OnPlayerLeft', 1);
        addLocation(60, 'wrld_current:1');
        addPlayer(61, 'OnPlayerJoined', 3);

        await tryLoadPlayerList();

        expect(mocks.locationStore.lastLocation.location).toBe('wrld_current:1');
        expect(playerIds()).toEqual(['usr_3']);
    });

    test('keeps a player who left and rejoined within the same second', async () => {
        addLocation(0, 'wrld_current:1');
        addPlayer(5, 'OnPlayerJoined', 1);
        addPlayer(60, 'OnPlayerLeft', 1);
        addPlayer(60, 'OnPlayerJoined', 1);

        await tryLoadPlayerList();

        expect(playerIds()).toEqual(['usr_1']);
    });

    test('does not restore an instance from days ago', async () => {
        addLocation(-3 * 86400, 'wrld_old:1');
        addPlayer(-3 * 86400 + 5, 'OnPlayerJoined', 1);

        await tryLoadPlayerList();

        expect(mocks.locationStore.lastLocation).toBeNull();
    });
});
