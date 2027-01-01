import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    config: new Map(),
    prompt: vi.fn(),
    toastError: vi.fn(),
    advancedStore: {
        enablePrimaryPassword: true,
        setEnablePrimaryPassword(value) {
            this.enablePrimaryPassword = value;
        },
        setEnablePrimaryPasswordConfigRepository(value) {
            mocks.config.set('enablePrimaryPassword', value);
        }
    }
}));

vi.mock('vue-sonner', () => ({
    toast: { dismiss: vi.fn(), error: mocks.toastError, success: vi.fn(), warning: vi.fn() }
}));
vi.mock('noty', () => ({ default: vi.fn() }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('../../services/watchState', async () => {
    const { reactive } = await import('vue');
    return { watchState: reactive({ isLoggedIn: false, isFriendsLoaded: false, isFavoritesLoaded: false }) };
});
vi.mock('../../services/config', () => ({
    default: {
        getString: async (key, defaultValue = null) => mocks.config.get(key) ?? defaultValue,
        setString: async (key, value) => void mocks.config.set(key, value),
        getBool: async (key, defaultValue = null) => mocks.config.get(key) ?? defaultValue,
        setBool: async (key, value) => void mocks.config.set(key, value)
    }
}));
vi.mock('../../services/webapi', () => ({ default: { getCookies: async () => 'session cookies' } }));
vi.mock('../../services/request', () => ({ request: vi.fn() }));
vi.mock('../../api', () => ({ authRequest: {} }));
vi.mock('../../coordinators/authCoordinator', () => ({ runLoginSuccessFlow: vi.fn(), runLogoutFlow: vi.fn() }));
vi.mock('../../coordinators/authAutoLoginCoordinator', () => ({ runHandleAutoLoginFlow: vi.fn() }));
vi.mock('../../coordinators/userCoordinator', () => ({ getCurrentUser: vi.fn() }));
vi.mock('../../services/appConfig', () => ({ AppDebug: {} }));
vi.mock('../../shared/utils', () => ({ escapeTag: (value) => value }));
vi.mock('../../shared/utils/base/ui', () => ({ flashWindow: vi.fn() }));
vi.mock('../../services/database', () => ({ database: {} }));
vi.mock('../../services/websocket', () => ({ initWebsocket: vi.fn() }));
vi.mock('../settings/advanced', () => ({ useAdvancedSettingsStore: () => mocks.advancedStore }));
vi.mock('../settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../modal', () => ({ useModalStore: () => ({ prompt: mocks.prompt }) }));
vi.mock('../updateLoop', () => ({ useUpdateLoopStore: () => ({}) }));
vi.mock('../user', () => ({ useUserStore: () => ({ currentUser: {} }) }));
vi.mock('../vrcx', () => ({ useVrcxStore: () => ({}) }));
vi.mock('../activity', () => ({ useActivityStore: () => ({}) }));

import { useAuthStore } from '../auth';
import security from '../../services/security';

function makeSaved(name, password) {
    return {
        user: { id: `usr_${name}`, displayName: name },
        loginParams: { username: name, password, endpoint: `https://${name}`, websocket: `wss://${name}` },
        cookies: `cookies_${name}`
    };
}

function save(...entries) {
    const json = JSON.stringify(Object.fromEntries(entries.map((entry) => [entry.user.id, entry])));
    mocks.config.set('savedCredentials', json);
    return json;
}

function getSaved() {
    return Object.values(JSON.parse(mocks.config.get('savedCredentials')));
}

describe('turning off the primary password', () => {
    let store;

    beforeEach(async () => {
        mocks.config.clear();
        mocks.config.set('enablePrimaryPassword', true);
        mocks.config.set('lastUserLoggedIn', 'usr_b');
        mocks.advancedStore.enablePrimaryPassword = true;
        mocks.toastError.mockReset();
        mocks.prompt.mockReset().mockResolvedValue({ ok: true, value: 'primary' });
        store?.$dispose();
        setActivePinia(createPinia());
        store = useAuthStore();
        await flushPromises();
    });

    async function expectTurnedOff() {
        await vi.waitFor(() => expect(mocks.config.get('enablePrimaryPassword')).toBe(false));
        expect(mocks.advancedStore.enablePrimaryPassword).toBe(false);
        expect(mocks.toastError).not.toHaveBeenCalled();
    }

    test('decrypts the password of every saved account and changes nothing else', async () => {
        save(
            makeSaved('a', await security.encrypt('passwordA', 'primary')),
            makeSaved('b', await security.encrypt('passwordB', 'primary')),
            makeSaved('c', await security.encrypt('passwordC', 'primary'))
        );
        store.enablePrimaryPasswordChange();

        await expectTurnedOff();
        expect(getSaved()).toEqual([
            makeSaved('a', 'passwordA'),
            makeSaved('b', 'passwordB'),
            makeSaved('c', 'passwordC')
        ]);
        expect(mocks.config.get('lastUserLoggedIn')).toBe('usr_b');
    });

    test('keeps everything encrypted when the primary password is wrong', async () => {
        const before = save(
            makeSaved('a', await security.encrypt('passwordA', 'primary')),
            makeSaved('b', await security.encrypt('passwordB', 'primary'))
        );
        mocks.prompt.mockResolvedValue({ ok: true, value: 'wrong' });
        store.enablePrimaryPasswordChange();

        await vi.waitFor(() =>
            expect(mocks.toastError).toHaveBeenCalledWith('message.auth.incorrect_primary_password')
        );
        await flushPromises();
        expect(mocks.advancedStore.enablePrimaryPassword).toBe(true);
        expect(mocks.config.get('enablePrimaryPassword')).toBe(true);
        expect(mocks.config.get('savedCredentials')).toBe(before);
    });

    test('stores nothing when only some passwords can be decrypted', async () => {
        const before = save(
            makeSaved('a', await security.encrypt('passwordA', 'primary')),
            makeSaved('b', await security.encrypt('passwordB', 'other'))
        );
        store.enablePrimaryPasswordChange();

        await vi.waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(1));
        await flushPromises();
        expect(mocks.advancedStore.enablePrimaryPassword).toBe(true);
        expect(mocks.config.get('enablePrimaryPassword')).toBe(true);
        expect(mocks.config.get('savedCredentials')).toBe(before);
    });

    test('keeps passwords that were never encrypted', async () => {
        save(makeSaved('a', 'passwordA'), makeSaved('b', await security.encrypt('passwordB', 'primary')));
        store.enablePrimaryPasswordChange();

        await expectTurnedOff();
        expect(getSaved()).toEqual([makeSaved('a', 'passwordA'), makeSaved('b', 'passwordB')]);
    });

    test('is saved when no account has a password', async () => {
        const before = save(makeSaved('a', ''), makeSaved('b', ''));
        store.enablePrimaryPasswordChange();

        await expectTurnedOff();
        expect(mocks.config.get('savedCredentials')).toBe(before);
    });

    test('stays on when the prompt is cancelled', async () => {
        const before = save(makeSaved('a', await security.encrypt('passwordA', 'primary')));
        mocks.prompt.mockResolvedValue({ ok: false, value: '' });
        store.enablePrimaryPasswordChange();
        await flushPromises();

        expect(mocks.advancedStore.enablePrimaryPassword).toBe(true);
        expect(mocks.config.get('enablePrimaryPassword')).toBe(true);
        expect(mocks.config.get('savedCredentials')).toBe(before);
        expect(mocks.toastError).not.toHaveBeenCalled();
    });
});
