import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const mocks = vi.hoisted(() => ({
    advancedSettingsStore: { showConfirmationOnSwitchAvatar: false },
    favoriteStore: { setWorldImportDialogInput: vi.fn(), showWorldImportDialog: vi.fn() },
    photonStore: { photonLoggingEnabled: false, setPhotonLoggingEnabled: vi.fn() },
    updateLoopStore: { setIpcTimeout: vi.fn() },
    searchStore: { directAccessWorld: vi.fn(() => true) },
    avatarProviderStore: { addAvatarProvider: vi.fn() },
    showUserDialog: vi.fn(),
    selectAvatarWithoutConfirmation: vi.fn(() => Promise.resolve())
}));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../../api', () => ({ avatarRequest: {}, queryRequest: {} }));
vi.mock('../../shared/utils', () => ({ debounce: (fn) => fn, parseLocation: vi.fn() }));
vi.mock('../../shared/utils/base/ui', () => ({ refreshCustomScript: vi.fn() }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {} }));
vi.mock('../../services/database', () => ({ database: {} }));
// init() never gets past its first read
vi.mock('../../services/config', () => ({ default: { getInt: () => new Promise(() => {}) } }));
vi.mock('../settings/advanced', () => ({ useAdvancedSettingsStore: () => mocks.advancedSettingsStore }));
vi.mock('../avatarProvider', () => ({ useAvatarProviderStore: () => mocks.avatarProviderStore }));
vi.mock('../favorite', () => ({ useFavoriteStore: () => mocks.favoriteStore }));
vi.mock('../gameLog', () => ({ useGameLogStore: () => ({}) }));
vi.mock('../game', () => ({ useGameStore: () => ({ isGameRunning: false }) }));
vi.mock('../location', () => ({ useLocationStore: () => ({}) }));
vi.mock('../modal', () => ({ useModalStore: () => ({}) }));
vi.mock('../notification', () => ({ useNotificationStore: () => ({}) }));
vi.mock('../photon', () => ({ usePhotonStore: () => mocks.photonStore }));
vi.mock('../search', () => ({ useSearchStore: () => mocks.searchStore }));
vi.mock('../updateLoop', () => ({ useUpdateLoopStore: () => mocks.updateLoopStore }));
vi.mock('../user', () => ({ useUserStore: () => ({}) }));
vi.mock('../../coordinators/favoriteCoordinator', () => ({
    addLocalWorldFavorite: vi.fn(),
    addLocalAvatarFavorite: vi.fn()
}));
vi.mock('../../coordinators/groupCoordinator', () => ({ showGroupDialog: vi.fn() }));
vi.mock('../../coordinators/worldCoordinator', () => ({ showWorldDialog: vi.fn() }));
vi.mock('../../coordinators/avatarCoordinator', () => ({
    showAvatarDialog: vi.fn(),
    selectAvatarWithConfirmation: vi.fn(),
    selectAvatarWithoutConfirmation: mocks.selectAvatarWithoutConfirmation
}));
vi.mock('../../coordinators/userCoordinator', () => ({ showUserDialog: mocks.showUserDialog, addCustomTag: vi.fn() }));
vi.mock('../../coordinators/vrcxCoordinator', () => ({ clearVRCXCache: vi.fn() }));
vi.mock('../../coordinators/searchIndexCoordinator', () => ({ resetSearchIndexOnLogin: vi.fn() }));

import { useVrcxStore } from '../vrcx';
import { watchState } from '../../services/watchState';

const SWITCH_AVATAR = 'switchavatar/avtr_00000000-0000-0000-0000-000000000000';
const focusWindow = vi.fn();

// same message StartupArgs.IPCToMain sends from the second process
const launch = (store, command) => store.ipcEvent(`{"type":"LaunchCommand","command":"${command}"}`);

describe('launching VRCX while it is already running', () => {
    let store;

    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubGlobal('AppApi', { FocusWindow: focusWindow, GetLaunchCommand: async () => '' });
        watchState.isLoggedIn = false;
        setActivePinia(createPinia());
        store = useVrcxStore();
    });

    test('shows the window while logged out', async () => {
        await launch(store, '');

        expect(focusWindow).toHaveBeenCalledTimes(1);
    });

    test('a link only shows the window while logged out', async () => {
        await launch(store, 'user/usr_1');
        await launch(store, 'world/wrld_1');
        await launch(store, 'import/world/wrld_1');
        await launch(store, 'addavatardb/https://example.com');

        expect(focusWindow).toHaveBeenCalledTimes(4);
        expect(mocks.showUserDialog).not.toHaveBeenCalled();
        expect(mocks.searchStore.directAccessWorld).not.toHaveBeenCalled();
        expect(mocks.favoriteStore.showWorldImportDialog).not.toHaveBeenCalled();
        expect(mocks.avatarProviderStore.addAvatarProvider).not.toHaveBeenCalled();
    });

    test('opens the link and shows the window while logged in', async () => {
        watchState.isLoggedIn = true;
        await launch(store, 'user/usr_1');

        expect(mocks.showUserDialog).toHaveBeenCalledWith('usr_1');
        expect(focusWindow).toHaveBeenCalledTimes(1);
    });

    test.each([true, false])('switchavatar does not show the window, logged in: %s', async (isLoggedIn) => {
        watchState.isLoggedIn = isLoggedIn;
        await launch(store, SWITCH_AVATAR);

        expect(mocks.selectAvatarWithoutConfirmation).toHaveBeenCalledTimes(isLoggedIn ? 1 : 0);
        expect(focusWindow).not.toHaveBeenCalled();
    });

    test('other IPC messages stay ignored while logged out', async () => {
        await store.ipcEvent('{"type":"Ping"}');
        await store.ipcEvent('{"type":"MsgPing","version":5}');

        expect(store.ipcEnabled).toBe(false);
        expect(mocks.updateLoopStore.setIpcTimeout).not.toHaveBeenCalled();
        expect(store.state.externalNotifierVersion).toBe(0);
        expect(focusWindow).not.toHaveBeenCalled();
    });
});
