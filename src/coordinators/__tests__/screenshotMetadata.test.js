import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const mocks = vi.hoisted(() => {
    // stands in for store members these tests don't look at
    const stub = (members = {}) =>
        new Proxy(members, {
            get: (target, key) => {
                if (!(key in target) && typeof key === 'string' && !key.startsWith('__v')) {
                    target[key] = vi.fn();
                }
                return target[key];
            }
        });
    return {
        stub,
        backlog: [],
        gameStore: { isGameRunning: false },
        addMetadata: vi.fn(),
        copyImage: vi.fn()
    };
});

vi.mock('vue-sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('../../shared/utils', async () => ({
    ...(await import('../../shared/utils/gameLog')),
    ...(await import('../../shared/utils/instance')),
    ...(await import('../../shared/utils/locationParser')),
    debounce: (callback) => callback,
    getGroupName: async () => '',
    getWorldName: async () => 'World',
    replaceBioSymbols: (text) => text
}));
vi.mock('../../shared/utils/base/ui', () => ({ refreshCustomScript: vi.fn() }));
vi.mock('../../plugins/i18n', () => ({ i18n: { global: { t: (key) => key } } }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {}, logWebRequest: vi.fn() }));
vi.mock('../../services/config', () => ({
    default: mocks.stub({
        getInt: async (_key, value) => value,
        getBool: async (_key, value) => value,
        getString: async (_key, value) => value
    })
}));
vi.mock('../../services/watchState', () => ({ watchState: { isLoggedIn: false } }));
vi.mock('../../services/gameLog.js', async (importOriginal) => {
    const { default: gameLogService } = await importOriginal();
    gameLogService.setDateTill = async () => {};
    gameLogService.getAll = async () => mocks.backlog;
    return { default: gameLogService };
});
vi.mock('../../services/database', () => ({
    database: mocks.stub({
        getLastDateGameLogDatabase: async () => '',
        addGamelogJoinLeaveToDatabase: async () => undefined,
        addGamelogJoinLeaveBulk: async () => []
    })
}));
vi.mock('../../api', () => ({
    avatarRequest: {},
    queryRequest: {},
    userRequest: { getUser: vi.fn(), getPublicProfile: vi.fn() }
}));
vi.mock('../avatarCoordinator', () => ({}));
vi.mock('../favoriteCoordinator', () => ({}));
vi.mock('../groupCoordinator', () => ({}));
vi.mock('../searchIndexCoordinator', () => ({ resetSearchIndexOnLogin: vi.fn() }));
vi.mock('../userCoordinator', () => ({}));
vi.mock('../vrcxCoordinator', () => ({ clearVRCXCache: vi.fn() }));
vi.mock('../worldCoordinator', () => ({}));
vi.mock('../../stores/settings/advanced', () => ({
    useAdvancedSettingsStore: () => ({
        gameLogDisabled: false,
        screenshotHelper: true,
        screenshotHelperModifyFilename: true,
        screenshotHelperCopyToClipboard: true
    })
}));
vi.mock('../../stores/settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../../stores/avatarProvider', () => ({ useAvatarProviderStore: () => ({}) }));
vi.mock('../../stores/favorite', () => ({ useFavoriteStore: () => ({}) }));
vi.mock('../../stores/friend', () => ({ useFriendStore: () => mocks.stub({ friends: new Map() }) }));
vi.mock('../../stores/gallery', () => ({ useGalleryStore: () => ({}) }));
vi.mock('../../stores/game', () => ({ useGameStore: () => mocks.gameStore }));
vi.mock('../../stores/gameLog', () => ({
    useGameLogStore: () =>
        mocks.stub({
            state: { lastLocationAvatarList: new Map() },
            addGamelogLocationToDatabase: async () => undefined
        })
}));
vi.mock('../../stores/instance', () => ({ useInstanceStore: () => mocks.stub() }));
vi.mock('../../stores/modal', () => ({ useModalStore: () => ({}) }));
vi.mock('../../stores/notification', () => ({ useNotificationStore: () => mocks.stub() }));
vi.mock('../../stores/photon', () => ({ usePhotonStore: () => mocks.stub({ photonLobbyAvatars: new Map() }) }));
vi.mock('../../stores/search', () => ({ useSearchStore: () => ({}) }));
vi.mock('../../stores/sharedFeed', () => ({ useSharedFeedStore: () => mocks.stub() }));
vi.mock('../../stores/updateLoop', () => ({ useUpdateLoopStore: () => mocks.stub() }));
vi.mock('../../stores/user', () => ({
    useUserStore: () => mocks.stub({ cachedUsers: new Map(), currentUser: { id: 'usr_me', displayName: 'Me' } })
}));
vi.mock('../../stores/vr', () => ({ useVrStore: () => mocks.stub() }));

import { addGameLogEvent, getGameLogTable } from '../gameLogCoordinator';
import { useLocationStore } from '../../stores/location';

const at = (minute) => `2026-12-31T12:${String(minute).padStart(2, '0')}:00.000Z`;
const destination = (minute, location) => ({ type: 'location-destination', dt: at(minute), location });
const entered = (minute, location, worldName) => ({ type: 'location', dt: at(minute), location, worldName });
const player = (type, minute, name) => ({ type, dt: at(minute), displayName: name, userId: `usr_${name}` });
const joined = (minute, name) => player('player-joined', minute, name);
const left = (minute, name) => player('player-left', minute, name);
const photo = (minute, screenshotPath) => ({ type: 'screenshot', dt: at(minute), screenshotPath });

const severalInstances = [
    photo(0, 'unknown.png'),
    entered(1, 'wrld_a:1', 'Alpha'),
    joined(2, 'early'),
    joined(2, 'stayed'),
    left(3, 'early'),
    photo(4, 'alpha.png'),
    joined(5, 'late'),
    destination(6, 'wrld_b:2'),
    photo(6, 'traveling.png'),
    entered(7, 'wrld_b:2', 'Beta'),
    joined(8, 'other'),
    photo(9, 'beta.png')
];

async function processBacklog(entries) {
    mocks.backlog = entries;
    const done = getGameLogTable();
    await vi.advanceTimersByTimeAsync(10000);
    await done;
}

const writtenMetadata = () =>
    mocks.addMetadata.mock.calls.map(([path, metadata, worldId, changeFilename]) => {
        const { world, players } = JSON.parse(metadata);
        return { path, world, players: players.map(({ displayName }) => displayName), worldId, changeFilename };
    });

describe('screenshot metadata from the game log', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('AppApi', {
            AddScreenshotMetadata: mocks.addMetadata.mockReset().mockImplementation(async (path) => `new_${path}`),
            CopyImageToClipboard: mocks.copyImage.mockReset()
        });
        setActivePinia(createPinia());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    test('leaves photos alone when VRChat was closed before VRCX started', async () => {
        mocks.gameStore.isGameRunning = false;

        await processBacklog(severalInstances);

        expect(mocks.addMetadata).not.toHaveBeenCalled();
        expect(mocks.copyImage).not.toHaveBeenCalled();
    });

    test('does not use the API location for photos while VRChat is not running', async () => {
        mocks.gameStore.isGameRunning = false;
        useLocationStore().setLastLocationLocation('wrld_quest:1');

        await processBacklog(severalInstances);

        expect(mocks.addMetadata).not.toHaveBeenCalled();
    });

    test('adds the world and players at the time of each photo when VRChat is running', async () => {
        mocks.gameStore.isGameRunning = true;

        await processBacklog(severalInstances);

        expect(writtenMetadata()).toEqual([
            {
                path: 'alpha.png',
                world: { name: 'Alpha', id: 'wrld_a', instanceId: 'wrld_a:1' },
                players: ['stayed'],
                worldId: 'wrld_a',
                changeFilename: true
            },
            {
                path: 'beta.png',
                world: { name: 'Beta', id: 'wrld_b', instanceId: 'wrld_b:2' },
                players: ['other'],
                worldId: 'wrld_b',
                changeFilename: true
            }
        ]);
        expect(mocks.copyImage).not.toHaveBeenCalled();
    });

    test('still adds metadata to new photos and copies them to the clipboard', async () => {
        mocks.gameStore.isGameRunning = true;
        await processBacklog([entered(1, 'wrld_a:1', 'Alpha'), joined(2, 'friend')]);

        await addGameLogEvent(JSON.stringify(['log.txt', at(20), 'screenshot', 'live.png']));
        await vi.advanceTimersByTimeAsync(0);

        expect(writtenMetadata()).toMatchObject([
            { path: 'live.png', world: { name: 'Alpha', instanceId: 'wrld_a:1' }, players: ['friend'] }
        ]);
        expect(mocks.copyImage).toHaveBeenCalledExactlyOnceWith('new_live.png');
    });
});
