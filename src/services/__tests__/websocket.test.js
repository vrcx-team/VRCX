import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    request: vi.fn(),
    refreshFriends: vi.fn(),
    refreshNotifications: vi.fn(),
    watchState: { isLoggedIn: true, isFriendsLoaded: true }
}));

vi.mock('vue-sonner', () => ({ toast: { dismiss: vi.fn(), error: vi.fn() } }));
vi.mock('../../stores', () => ({
    useFriendStore: () => ({ refreshFriends: mocks.refreshFriends }),
    useGalleryStore: () => ({}),
    useInstanceStore: () => ({}),
    useNotificationStore: () => ({ refreshNotifications: mocks.refreshNotifications }),
    useSharedFeedStore: () => ({}),
    useUiStore: () => ({}),
    useUserStore: () => ({})
}));
vi.mock('../../coordinators/userCoordinator', () => ({ applyUser: vi.fn(), applyCurrentUser: vi.fn() }));
vi.mock('../../coordinators/groupCoordinator', () => ({
    onGroupLeft: vi.fn(),
    applyGroup: vi.fn(),
    handleGroupMember: vi.fn()
}));
vi.mock('../../coordinators/friendRelationshipCoordinator', () => ({
    handleFriendAdd: vi.fn(),
    handleFriendDelete: vi.fn()
}));
vi.mock('../../coordinators/friendPresenceCoordinator', () => ({ runUpdateFriendFlow: vi.fn() }));
vi.mock('../../coordinators/locationCoordinator', () => ({ runSetCurrentUserLocationFlow: vi.fn() }));
vi.mock('../../shared/utils', () => ({ parseLocation: vi.fn() }));
vi.mock('../../api', () => ({ groupRequest: {} }));
vi.mock('../appConfig', () => ({ AppDebug: { websocketDomain: 'wss://pipeline.test' } }));
vi.mock('../request', () => ({ request: mocks.request }));
vi.mock('../watchState', () => ({ watchState: mocks.watchState }));

const sockets = [];

class FakeWebSocket {
    constructor(url) {
        this.url = url;
        sockets.push(this);
    }

    close() {}
}

describe('websocket reconnect', () => {
    let initWebsocket;

    beforeEach(async () => {
        vi.useFakeTimers();
        vi.stubGlobal('WebSocket', FakeWebSocket);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        sockets.length = 0;
        mocks.request.mockReset();
        mocks.refreshFriends.mockReset();
        mocks.watchState.isLoggedIn = true;
        vi.resetModules();
        ({ initWebsocket } = await import('../websocket'));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    test('keeps retrying while the auth request fails after a disconnect', async () => {
        mocks.request.mockResolvedValue({ ok: true, token: 'token' });
        await initWebsocket();
        sockets[0].onopen();

        mocks.request.mockReset();
        mocks.request
            .mockRejectedValueOnce(new Error('offline'))
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValue({ ok: true, token: 'token' });
        sockets[0].onclose({ code: 1006, reason: '' });

        await vi.advanceTimersByTimeAsync(5000);
        expect(mocks.request).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(5000);
        expect(mocks.request).toHaveBeenCalledTimes(2);
        await vi.advanceTimersByTimeAsync(10000);
        expect(mocks.request).toHaveBeenCalledTimes(3);

        expect(sockets).toHaveLength(2);
        sockets[1].onopen();
        expect(mocks.refreshFriends).toHaveBeenCalledTimes(1);
    });

    test('caps the retry delay at one minute', async () => {
        mocks.request.mockRejectedValue(new Error('offline'));
        await initWebsocket();

        await vi.advanceTimersByTimeAsync(5000 + 10000 + 20000 + 40000);
        expect(mocks.request).toHaveBeenCalledTimes(5);
        await vi.advanceTimersByTimeAsync(60000);
        expect(mocks.request).toHaveBeenCalledTimes(6);
        await vi.advanceTimersByTimeAsync(60000);
        expect(mocks.request).toHaveBeenCalledTimes(7);
    });

    test('schedules a single retry when a socket error is followed by its close event', async () => {
        mocks.request.mockResolvedValue({ ok: true, token: 'token' });
        await initWebsocket();

        mocks.request.mockReset();
        mocks.request.mockRejectedValue(new Error('offline'));
        sockets[0].onerror();
        await vi.advanceTimersByTimeAsync(1000);
        sockets[0].onclose({ code: 1006, reason: '' });

        await vi.advanceTimersByTimeAsync(5000);
        expect(mocks.request).toHaveBeenCalledTimes(1);
    });

    test('stops retrying after logout', async () => {
        mocks.request.mockRejectedValue(new Error('offline'));
        await initWebsocket();
        mocks.watchState.isLoggedIn = false;

        await vi.advanceTimersByTimeAsync(600000);
        expect(mocks.request).toHaveBeenCalledTimes(1);
        expect(sockets).toHaveLength(0);
    });
});
