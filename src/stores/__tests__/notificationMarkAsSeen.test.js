import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import { ref } from 'vue';
import dayjs from 'dayjs';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';

vi.mock('../../services/webapi', () => ({ default: { execute: vi.fn() } }));
vi.mock('../../services/database', () => ({
    database: {
        addNotificationV2ToDatabase: vi.fn(),
        expireNotificationV2: vi.fn(),
        seenNotificationV2: vi.fn()
    },
    dbVars: { maxTableSize: 1000 }
}));
vi.mock('../../services/config', () => ({
    default: {
        getBool: vi.fn((_key, defaultValue) => Promise.resolve(defaultValue)),
        getInt: vi.fn((_key, defaultValue) => Promise.resolve(defaultValue)),
        getFloat: vi.fn((_key, defaultValue) => Promise.resolve(defaultValue)),
        getString: vi.fn((_key, defaultValue) => Promise.resolve(defaultValue)),
        setBool: vi.fn(),
        setInt: vi.fn(),
        setFloat: vi.fn(),
        setString: vi.fn(),
        remove: vi.fn(() => Promise.resolve())
    }
}));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal()),
    useI18n: () => ({ t: (key) => key, locale: ref('en') })
}));
vi.mock('vue-router', () => ({ useRouter: () => ({ currentRoute: ref({ name: 'test' }) }) }));
vi.mock('../../plugins/router', () => ({
    router: { currentRoute: ref({ name: 'test' }), push: vi.fn(), replace: vi.fn() }
}));

dayjs.extend(isSameOrAfter);

const webApi = (await import('../../services/webapi')).default;
const { database } = await import('../../services/database');
const { useNotificationStore } = await import('../notification');

const groupInvite = {
    id: 'not_invite',
    version: 2,
    type: 'group.invite',
    title: 'Group invite',
    message: 'Join us',
    senderUserId: 'usr_sender',
    createdAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2999-01-01T00:00:00.000Z',
    seen: false,
    responses: [{ type: 'accept', data: '', icon: 'check', text: 'Accept' }]
};

const respond = (status, data) => () => Promise.resolve({ status, data: JSON.stringify(data) });
const respondError = (status) => respond(status, { error: { message: 'error', status_code: status } });
const seeCalls = () => webApi.execute.mock.calls.filter(([init]) => init.url.endsWith('/not_invite/see'));

describe('marking notifications as seen', () => {
    let store;

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.clearAllMocks();
        setActivePinia(createPinia());
        store = useNotificationStore();
        store.handleNotificationV2({ json: { ...groupInvite } });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    async function markAllAsSeen() {
        store.markAllAsSeen();
        await vi.advanceTimersByTimeAsync(10_000); // past the 429 backoff
    }

    it.each([
        ['503', respondError(503), 1],
        ['429 after all retries', respondError(429), 4],
        ['401', respondError(401), 1],
        ['network error', () => Promise.reject('connection failed'), 1]
    ])('keeps the notification active and retryable on %s', async (_name, execute, expectedCalls) => {
        webApi.execute.mockImplementation(execute);
        await markAllAsSeen();

        const row = store.notificationTable.data[0];
        expect(seeCalls()).toHaveLength(expectedCalls);
        expect(database.expireNotificationV2).not.toHaveBeenCalled();
        expect(store.isNotificationExpired(row)).toBe(false);
        expect(store.unseenGroupNotifications).toHaveLength(1);

        webApi.execute.mockClear();
        webApi.execute.mockImplementation(respond(200, { ...groupInvite, seen: true }));
        await markAllAsSeen();

        expect(seeCalls()).toHaveLength(1);
        expect(row.seen).toBe(true);
        expect(store.hasUnseenNotifications).toBe(false);
    });

    it('expires the notification when the server no longer has it', async () => {
        webApi.execute.mockImplementation(respondError(404));
        await markAllAsSeen();

        expect(database.expireNotificationV2).toHaveBeenCalledExactlyOnceWith('not_invite');
        expect(store.isNotificationExpired(store.notificationTable.data[0])).toBe(true);
        expect(store.hasUnseenNotifications).toBe(false);

        store.queueMarkAsSeen('not_invite', 2);
        await flushPromises();
        expect(seeCalls()).toHaveLength(1);
    });

    it('does not bring back the unseen badge when the table was cleared meanwhile', async () => {
        webApi.execute.mockImplementation(respondError(401));
        store.markAllAsSeen();
        store.notificationTable.data = [];
        await flushPromises();

        expect(seeCalls()).toHaveLength(1);
        expect(store.hasUnseenNotifications).toBe(false);
    });
});
