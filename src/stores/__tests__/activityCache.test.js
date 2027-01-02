import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const DAY = 86400000;
const HOUR = 3600000;
const NOW = Date.parse('2026-06-15T12:00:00.000Z');

const mocks = vi.hoisted(() => ({
    // source rows by user, ordered by created_at
    sourceRows: new Map(),
    syncStates: new Map(),
    sessions: new Map(),
    getActivitySourceSliceV2: vi.fn(),
    getActivitySourceAfterV2: vi.fn(),
    replaceActivitySessionsV2: vi.fn(),
    upsertActivitySyncStateV2: vi.fn()
}));

vi.mock('../../services/database', () => ({
    database: {
        ACTIVITY_VIEW_KIND: { ACTIVITY: 'activity', OVERLAP: 'overlap' },
        getActivitySyncStateV2: async (userId) => mocks.syncStates.get(userId) ?? null,
        getActivitySessionsV2: async (userId) => mocks.sessions.get(userId) ?? [],
        getActivityBucketCacheV2: async () => null,
        upsertActivityBucketCacheV2: async () => {},
        appendActivitySessionsV2: async () => {},
        getActivitySourceSliceV2: mocks.getActivitySourceSliceV2,
        getActivitySourceAfterV2: mocks.getActivitySourceAfterV2,
        replaceActivitySessionsV2: mocks.replaceActivitySessionsV2,
        upsertActivitySyncStateV2: mocks.upsertActivitySyncStateV2
    }
}));
vi.mock('../../workers/activityWorkerRunner', async () => {
    const engine = await import('../../shared/utils/activityEngine');
    return {
        runActivityWorkerTask: async (type, payload) => {
            if (type !== 'computeSessionsSnapshot') {
                return engine[type](payload);
            }
            if (payload.sourceType === 'self_gamelog') {
                return {
                    sessions: engine.buildSessionsFromGamelog(payload.rows, undefined, payload.nowMs),
                    pendingSessionStartAt: null
                };
            }
            return engine.buildSessionsFromEvents(payload.events, payload.initialStart);
        }
    };
});

import { useActivityStore } from '../activity';

const iso = (ms) => new Date(ms).toISOString();

/** The last row before the range is included, like in the real query. */
function getSlice({ userId, fromDays, toDays = 0 }) {
    const rows = mocks.sourceRows.get(userId) ?? [];
    const from = iso(NOW - fromDays * DAY);
    const to = iso(NOW - toDays * DAY);
    const before = rows.filter((row) => row.created_at < from).slice(-1);
    return [...before, ...rows.filter((row) => row.created_at >= from && row.created_at < to)];
}

function getAfter({ userId, afterCreatedAt, inclusive }) {
    const rows = mocks.sourceRows.get(userId) ?? [];
    return rows.filter((row) => row.created_at > afterCreatedAt || (inclusive && row.created_at === afterCreatedAt));
}

function friendSession(daysAgo) {
    const start = NOW - daysAgo * DAY;
    return [
        { created_at: iso(start), type: 'Online' },
        { created_at: iso(start + HOUR), type: 'Offline' }
    ];
}

function syncState(userId, overrides = {}) {
    return {
        userId,
        updatedAt: iso(NOW - 2 * DAY),
        isSelf: false,
        sourceLastCreatedAt: '',
        pendingSessionStartAt: null,
        cachedRangeDays: 90,
        ...overrides
    };
}

const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

describe('activity cache', () => {
    let store;

    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
        setActivePinia(createPinia());
        vi.clearAllMocks();
        mocks.sourceRows.clear();
        mocks.syncStates.clear();
        mocks.sessions.clear();
        mocks.getActivitySourceSliceV2.mockImplementation(async (options) => getSlice(options));
        mocks.getActivitySourceAfterV2.mockImplementation(async (options) => getAfter(options));
        store = useActivityStore();
    });

    afterEach(async () => {
        await vi.runAllTimersAsync();
        vi.useRealTimers();
    });

    test('shows the first events of a friend opened before they had any', async () => {
        const userId = 'usr_new_friend';
        const before = await store.loadActivityView({ userId, dayLabels });
        expect(before.hasAnyData).toBe(false);

        mocks.sourceRows.set(userId, friendSession(1));

        const after = await store.loadActivityView({ userId, dayLabels });
        expect(after.filteredEventCount).toBe(1);
    });

    test('rebuilds an empty own cache saved by an earlier run', async () => {
        const userId = 'usr_self';
        mocks.syncStates.set(userId, syncState(userId, { isSelf: true }));
        const createdAt = iso(NOW - DAY);
        mocks.sourceRows.set(userId, [{ created_at: createdAt, time: HOUR }]);

        await store.startFullCacheBuild(userId);

        expect(store.fullCacheReady).toBe(true);
        const cache = await store.getCache(userId, true);
        expect(cache.sessions).toMatchObject([{ start: NOW - DAY, end: NOW - DAY + HOUR }]);

        await vi.runAllTimersAsync();
        expect(mocks.replaceActivitySessionsV2).toHaveBeenCalledWith(userId, cache.sessions);
        expect(mocks.upsertActivitySyncStateV2).toHaveBeenLastCalledWith(
            expect.objectContaining({ userId, sourceLastCreatedAt: createdAt, cachedRangeDays: 90 })
        );
    });

    test('keeps the cached range when rebuilding an empty cache', async () => {
        const userId = 'usr_wide_range';
        mocks.syncStates.set(userId, syncState(userId, { cachedRangeDays: 180 }));
        mocks.sourceRows.set(userId, [...friendSession(100), ...friendSession(1)]);

        const view = await store.loadActivityView({ userId, rangeDays: 30, dayLabels });

        expect(view.filteredEventCount).toBe(1);
        const cache = await store.getCache(userId);
        expect(cache.cachedRangeDays).toBe(180);
        expect(cache.sessions).toHaveLength(2);
    });

    test('only reads new events once the cache has a cursor', async () => {
        const userId = 'usr_cached';
        const [online, offline] = friendSession(3);
        mocks.syncStates.set(userId, syncState(userId, { sourceLastCreatedAt: offline.created_at }));
        mocks.sessions.set(userId, [{ start: Date.parse(online.created_at), end: Date.parse(offline.created_at) }]);
        mocks.sourceRows.set(userId, [online, offline, ...friendSession(1)]);

        const view = await store.loadActivityView({ userId, dayLabels });

        expect(view.filteredEventCount).toBe(2);
        expect(mocks.getActivitySourceSliceV2).not.toHaveBeenCalled();
        expect(mocks.getActivitySourceAfterV2).toHaveBeenCalledWith(
            expect.objectContaining({ userId, afterCreatedAt: offline.created_at })
        );
    });
});
