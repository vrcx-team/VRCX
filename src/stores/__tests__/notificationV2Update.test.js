import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import { ref } from 'vue';

vi.mock('../../services/webapi', () => ({ default: { execute: vi.fn() } }));
vi.mock('../../services/database', () => ({
    database: {
        addNotificationV2ToDatabase: vi.fn(),
        deleteNotificationV2: vi.fn(),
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

const webApi = (await import('../../services/webapi')).default;
const { database } = await import('../../services/database');
const { useNotificationStore } = await import('../notification');
const { useSharedFeedStore } = await import('../sharedFeed');
const { useUiStore } = await import('../ui');

const announcement = {
    id: 'not_announcement',
    version: 2,
    type: 'group.announcement',
    title: 'Announcement',
    message: 'Event tonight',
    senderUserId: 'usr_sender',
    createdAt: '2026-01-01T00:00:00.000Z',
    seen: false
};

describe('V2 notification updates', () => {
    let store;
    let addFeedEntry;
    let notifyMenu;

    beforeEach(() => {
        vi.clearAllMocks();
        setActivePinia(createPinia());
        store = useNotificationStore();
        addFeedEntry = vi.spyOn(useSharedFeedStore(), 'addEntry');
        notifyMenu = vi.spyOn(useUiStore(), 'notifyMenu');
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    function receiveAnnouncement() {
        store.handleNotificationV2({ json: { ...announcement } });
        database.addNotificationV2ToDatabase.mockClear();
        addFeedEntry.mockClear();
        notifyMenu.mockClear();
    }

    function expectNothingAdded() {
        expect(store.notificationTable.data).toHaveLength(0);
        expect(database.addNotificationV2ToDatabase).not.toHaveBeenCalled();
        expect(addFeedEntry).not.toHaveBeenCalled();
        expect(notifyMenu).not.toHaveBeenCalled();
        expect(store.hasUnseenNotifications).toBe(false);
    }

    it('does not bring back a deleted notification when it is marked as seen', async () => {
        webApi.execute.mockResolvedValue({ status: 200, data: JSON.stringify({ ...announcement, seen: true }) });
        receiveAnnouncement();

        store.deleteNotificationLog(store.notificationTable.data[0]);
        store.queueMarkAsSeen(announcement.id, 2);
        await flushPromises();

        expect(webApi.execute).toHaveBeenCalledOnce();
        expectNothingAdded();
    });

    it('does not create a notification from an update for an unknown id', () => {
        store.handleNotificationV2Update({
            params: { notificationId: 'not_unknown' },
            json: { expiresAt: '2026-01-02T00:00:00.000Z' }
        });

        expectNothingAdded();
    });

    it('still saves the seen state of a notification that is not loaded in the table', () => {
        store.handleNotificationV2Update({ params: { notificationId: 'not_old' }, json: { seen: true } });

        expect(database.seenNotificationV2).toHaveBeenCalledExactlyOnceWith('not_old');
        expectNothingAdded();
    });

    it('applies a partial update to an existing notification', () => {
        receiveAnnouncement();

        store.handleNotificationV2Update({
            params: { notificationId: announcement.id },
            json: { message: 'Event tomorrow', seen: true }
        });

        const updated = { ...announcement, message: 'Event tomorrow', seen: true };
        expect(store.notificationTable.data).toEqual([expect.objectContaining(updated)]);
        expect(database.addNotificationV2ToDatabase).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(updated));
        expect(store.hasUnseenNotifications).toBe(false);
    });
});
