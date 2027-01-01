import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    config: new Map(),
    cookies: '',
    watchState: null,
    userStore: { currentUser: { id: '', displayName: '' } },
    modalStore: { otpPrompt: vi.fn() },
    request: vi.fn(),
    getCurrentUser: vi.fn(),
    verifyTOTP: vi.fn()
}));

vi.mock('vue-sonner', () => ({ toast: { dismiss: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock('noty', () => ({
    default: vi.fn().mockImplementation(function NotyMock() {
        this.show = vi.fn();
    })
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('../../services/watchState', async () => {
    const { reactive } = await import('vue');
    mocks.watchState = reactive({ isLoggedIn: false, isFriendsLoaded: false, isFavoritesLoaded: false });
    return { watchState: mocks.watchState };
});
vi.mock('../../services/config', () => ({
    default: {
        getString: async (key, defaultValue = null) => mocks.config.get(key) ?? defaultValue,
        setString: async (key, value) => void mocks.config.set(key, value),
        getBool: async (_key, defaultValue = null) => defaultValue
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
vi.mock('../../api', () => ({
    authRequest: {
        getConfig: async () => ({ json: {} }),
        verifyTOTP: (...args) => mocks.verifyTOTP(...args)
    }
}));
vi.mock('../../coordinators/authCoordinator', () => ({
    runLoginSuccessFlow: (json) => {
        mocks.userStore.currentUser = json;
        mocks.watchState.isLoggedIn = true;
    },
    runLogoutFlow: async () => {}
}));
vi.mock('../../coordinators/authAutoLoginCoordinator', () => ({ runHandleAutoLoginFlow: vi.fn() }));
vi.mock('../../coordinators/userCoordinator', () => ({ getCurrentUser: () => mocks.getCurrentUser() }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {} }));
vi.mock('../../shared/utils', () => ({ escapeTag: (value) => value }));
vi.mock('../../shared/utils/base/ui', () => ({ flashWindow: vi.fn() }));
vi.mock('../../services/database', () => ({ database: {} }));
vi.mock('../../services/websocket', () => ({ initWebsocket: vi.fn() }));
vi.mock('../settings/advanced', () => ({ useAdvancedSettingsStore: () => ({ enablePrimaryPassword: false }) }));
vi.mock('../settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../modal', () => ({ useModalStore: () => mocks.modalStore }));
vi.mock('../updateLoop', () => ({ useUpdateLoopStore: () => ({}) }));
vi.mock('../user', () => ({ useUserStore: () => mocks.userStore }));
vi.mock('../vrcx', () => ({ useVrcxStore: () => ({}) }));
vi.mock('../activity', () => ({ useActivityStore: () => ({}) }));

import { useAuthStore } from '../auth';

const savedA = {
    user: { id: 'usr_a', displayName: 'A' },
    loginParams: { username: 'a', password: 'passwordA', endpoint: '', websocket: '' },
    cookies: 'cookiesA'
};

function getSaved() {
    return JSON.parse(mocks.config.get('savedCredentials'));
}

async function typeLogin(store, username, password) {
    store.loginForm.username = username;
    store.loginForm.password = password;
    await store.login().catch(() => {});
    await flushPromises();
}

async function clickSavedLogin(store, user) {
    await store.relogin(user);
    await flushPromises();
}

describe('saved credentials', () => {
    let store;

    beforeEach(async () => {
        mocks.watchState.isLoggedIn = false;
        mocks.userStore.currentUser = { id: '', displayName: '' };
        mocks.cookies = '';
        mocks.config.clear();
        mocks.config.set('savedCredentials', JSON.stringify({ usr_a: savedA }));
        mocks.modalStore.otpPrompt.mockReset().mockResolvedValue({ ok: false, reason: 'dismiss' });
        mocks.verifyTOTP.mockReset().mockResolvedValue({});
        mocks.getCurrentUser.mockReset();
        mocks.request.mockReset().mockImplementation(async (_endpoint, { headers }) => {
            const login = atob(headers.Authorization.replace('Basic ', ''));
            if (login === 'a:passwordA') return savedA.user;
            if (login === 'b:passwordB') return { id: 'usr_b', displayName: 'B' };
            if (login === 'b2fa:passwordB') return { requiresTwoFactorAuth: ['totp'] };
            throw new Error('"Invalid Username/Email or Password"');
        });

        store?.$dispose();
        setActivePinia(createPinia());
        store = useAuthStore();
        await flushPromises();
    });

    test('keeps the saved account when another typed login failed before it', async () => {
        await typeLogin(store, 'b', 'typo');
        await clickSavedLogin(store, savedA);

        expect(getSaved()).toEqual({ usr_a: savedA });
    });

    test('keeps the saved account when a typed login was abandoned at the 2FA prompt', async () => {
        await typeLogin(store, 'b2fa', 'passwordB');
        expect(mocks.modalStore.otpPrompt).toHaveBeenCalledTimes(1);
        await clickSavedLogin(store, savedA);

        expect(getSaved()).toEqual({ usr_a: savedA });
    });

    test('keeps the cookies of the saved account after an abandoned QR login', async () => {
        store.queueSaveCredentials();
        await clickSavedLogin(store, savedA);

        expect(getSaved()).toEqual({ usr_a: savedA });
    });

    test('stores nothing for a typed login without saving after a failed one', async () => {
        await typeLogin(store, 'a', 'typo');
        store.loginForm.saveCredentials = false;
        await typeLogin(store, 'b', 'passwordB');

        expect(mocks.watchState.isLoggedIn).toBe(true);
        expect(getSaved()).toEqual({ usr_a: savedA });
    });

    test('stores nothing for a QR login without saving after a failed typed login', async () => {
        await typeLogin(store, 'a', 'typo');
        store.loginForm.saveCredentials = false;
        store.queueSaveCredentials();
        store.handleCurrentUserUpdate({ id: 'usr_b', displayName: 'B' });
        await flushPromises();

        expect(getSaved()).toEqual({ usr_a: savedA });
    });

    test('saves a typed login', async () => {
        await typeLogin(store, 'b', 'passwordB');

        expect(getSaved().usr_b.loginParams).toMatchObject({ username: 'b', password: 'passwordB' });
        expect(getSaved().usr_a).toEqual(savedA);
    });

    test('saves a typed login once its 2FA code is accepted', async () => {
        mocks.modalStore.otpPrompt.mockResolvedValue({ ok: true, reason: 'ok', value: '123456' });
        mocks.getCurrentUser.mockImplementation(async () =>
            store.handleCurrentUserUpdate({ id: 'usr_b', displayName: 'B' })
        );
        await typeLogin(store, 'b2fa', 'passwordB');

        expect(mocks.verifyTOTP).toHaveBeenCalledWith({ code: '123456' });
        expect(getSaved().usr_b.loginParams).toMatchObject({ username: 'b2fa', password: 'passwordB' });
    });
});
