import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    config: new Map(),
    cookies: '',
    watchState: null,
    userStore: { currentUser: { id: '', displayName: '' }, setUserDialogVisible: vi.fn() },
    request: vi.fn()
}));

vi.mock('vue-sonner', () => ({ toast: { dismiss: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock('noty', () => ({
    default: vi.fn().mockImplementation(function NotyMock() {
        this.show = vi.fn();
    })
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('../../plugins/i18n', () => ({ i18n: { global: { t: (key) => key } } }));
vi.mock('../../services/watchState', async () => {
    const { reactive } = await import('vue');
    mocks.watchState = reactive({ isLoggedIn: false, isFriendsLoaded: false, isFavoritesLoaded: false });
    return { watchState: mocks.watchState };
});
vi.mock('../../services/config', () => ({
    default: {
        getString: async (key, defaultValue = null) => mocks.config.get(key) ?? defaultValue,
        setString: async (key, value) => void mocks.config.set(key, value),
        getBool: async (_key, defaultValue = null) => defaultValue,
        remove: async (key) => void mocks.config.delete(key)
    }
}));
vi.mock('../../services/webapi', () => ({
    default: {
        clearCookies: async () => void (mocks.cookies = ''),
        getCookies: async () => mocks.cookies,
        setCookies: async (cookies) => void (mocks.cookies = cookies)
    }
}));
vi.mock('../../services/request', () => ({ request: (...args) => mocks.request(...args) }));
vi.mock('../../api', () => ({ authRequest: { getConfig: async () => ({ json: {} }), getPermissions: vi.fn() } }));
vi.mock('../authAutoLoginCoordinator', () => ({ runHandleAutoLoginFlow: vi.fn() }));
vi.mock('../userCoordinator', () => ({ applyCurrentUser: vi.fn(), getCurrentUser: vi.fn() }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {} }));
vi.mock('../../shared/utils', () => ({ escapeTag: (value) => value }));
vi.mock('../../shared/utils/base/ui', () => ({ flashWindow: vi.fn() }));
vi.mock('../../services/database', () => ({ database: {} }));
vi.mock('../../services/websocket', () => ({ closeWebSocket: vi.fn(), initWebsocket: vi.fn() }));
vi.mock('../../queries', () => ({ queryClient: { clear: vi.fn() } }));
vi.mock('../../stores/settings/advanced', () => ({
    useAdvancedSettingsStore: () => ({ enablePrimaryPassword: false })
}));
vi.mock('../../stores/settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../../stores/modal', () => ({ useModalStore: () => ({}) }));
vi.mock('../../stores/updateLoop', () => ({ useUpdateLoopStore: () => ({}) }));
vi.mock('../../stores/user', () => ({ useUserStore: () => mocks.userStore }));
vi.mock('../../stores/vrcx', () => ({ useVrcxStore: () => ({}) }));
vi.mock('../../stores/activity', () => ({ useActivityStore: () => ({}) }));
vi.mock('../../stores/instance', () => ({ useInstanceStore: () => ({}) }));
vi.mock('../../stores/notification', () => ({
    useNotificationStore: () => ({ setNotificationInitStatus: vi.fn() })
}));

import { useAuthStore } from '../../stores/auth';

function makeSaved(name) {
    return {
        user: { id: `usr_${name}`, displayName: name },
        loginParams: { username: name, password: `password_${name}`, endpoint: '', websocket: '' },
        cookies: `cookies_${name}`
    };
}

function getSaved() {
    return JSON.parse(mocks.config.get('savedCredentials'));
}

describe('runLogoutFlow', () => {
    let authStore;

    beforeEach(async () => {
        mocks.watchState.isLoggedIn = false;
        mocks.config.clear();
        mocks.config.set('savedCredentials', JSON.stringify({ usr_a: makeSaved('a'), usr_b: makeSaved('b') }));
        mocks.request.mockReset();

        authStore?.$dispose();
        setActivePinia(createPinia());
        authStore = useAuthStore();

        mocks.cookies = 'cookies_a';
        mocks.userStore.currentUser = makeSaved('a').user;
        mocks.watchState.isLoggedIn = true;
        await flushPromises();
    });

    test('stores the current cookies of the user that logs out', async () => {
        mocks.cookies = 'cookies_a_renewed';
        await authStore.handleLogoutEvent();

        expect(getSaved().usr_a).toEqual({ ...makeSaved('a'), cookies: 'cookies_a_renewed' });
        expect(getSaved().usr_b).toEqual(makeSaved('b'));
        expect(mocks.cookies).toBe('');
        expect(mocks.config.has('lastUserLoggedIn')).toBe(false);
    });

    test('keeps the cookies of the previous user when logging in to another account fails', async () => {
        await authStore.handleLogoutEvent();
        mocks.request.mockRejectedValue(new Error('500'));
        await expect(authStore.relogin(getSaved().usr_b)).rejects.toThrow('500');

        expect(getSaved()).toEqual({ usr_a: makeSaved('a'), usr_b: makeSaved('b') });
        expect(mocks.cookies).toBe('');
        expect(authStore.loginForm.lastUserLoggedIn).toBe('');
        expect(mocks.config.has('lastUserLoggedIn')).toBe(false);
    });
});
