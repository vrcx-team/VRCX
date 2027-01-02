import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import { ref } from 'vue';

const MAX_TABLE_SIZE = 100;
const SEARCH_LIMIT = 300;

const mocks = vi.hoisted(() => ({
    database: {
        searchFeedDatabase: vi.fn(),
        lookupFeedDatabase: vi.fn(),
        searchGameLogDatabase: vi.fn(),
        lookupGameLogDatabase: vi.fn()
    }
}));

vi.mock('vue-router', async (importOriginal) => ({
    ...(await importOriginal()),
    useRouter: () => ({ currentRoute: ref({ name: 'charts', params: {} }) })
}));
vi.mock('../../services/database', () => ({ database: mocks.database }));
vi.mock('../../services/config', () => ({
    default: {
        getString: vi.fn(async (_key, defaultValue) => defaultValue),
        setString: vi.fn(),
        getBool: vi.fn(async (_key, defaultValue) => defaultValue),
        setBool: vi.fn()
    }
}));
vi.mock('../../coordinators/gameLogCoordinator', () => ({ tryLoadPlayerList: vi.fn() }));
vi.mock('../friend', () => ({
    useFriendStore: () => ({ friends: new Map(), localFavoriteFriends: new Set(['usr_friend']) })
}));
vi.mock('../vrcx', () => ({
    useVrcxStore: () => ({ maxTableSize: MAX_TABLE_SIZE, searchLimit: SEARCH_LIMIT })
}));
vi.mock('../user', () => ({ useUserStore: () => ({ currentUser: { id: 'usr_me' } }) }));
vi.mock('../notification', () => ({ useNotificationStore: () => ({}) }));
vi.mock('../vr', () => ({ useVrStore: () => ({}) }));
vi.mock('../dashboard', () => ({ useDashboardStore: () => ({ dashboards: [], getDashboard: vi.fn() }) }));
vi.mock('../settings/advanced', () => ({ useAdvancedSettingsStore: () => ({}) }));

import { useFeedStore } from '../feed';
import { useGameLogStore } from '../gameLog';

const START = Date.parse('2027-01-01T00:00:00.000Z');

function createRow(type, index) {
    return {
        rowId: index,
        type,
        userId: 'usr_friend',
        displayName: 'Friend',
        worldName: 'World',
        location: 'wrld_1:1',
        created_at: new Date(START + index * 1000).toISOString()
    };
}

// newest first, like the database
function createRows(type, count) {
    return Array.from({ length: count }, (_, i) => createRow(type, count - i));
}

const tables = [
    {
        name: 'feed',
        type: 'GPS',
        open: () => {
            const store = useFeedStore();
            return {
                state: store.feedTable,
                rows: () => store.feedTableData,
                lookup: store.feedTableLookup,
                add: store.addFeedEntry
            };
        },
        search: mocks.database.searchFeedDatabase,
        latest: mocks.database.lookupFeedDatabase
    },
    {
        name: 'game log',
        type: 'OnPlayerJoined',
        open: () => {
            const store = useGameLogStore();
            return {
                state: store.gameLogTable,
                rows: () => store.gameLogTableData,
                lookup: store.gameLogTableLookup,
                add: store.addGameLog
            };
        },
        search: mocks.database.searchGameLogDatabase,
        latest: mocks.database.lookupGameLogDatabase
    }
];

describe.each(tables)('live $name entries', ({ type, open, search, latest }) => {
    let table;

    function addLive(count) {
        for (let i = 0; i < count; i++) {
            table.add(createRow(type, 1000 + i));
        }
    }

    beforeEach(async () => {
        setActivePinia(createPinia());
        search.mockReset().mockResolvedValue(createRows(type, 250));
        latest.mockReset().mockResolvedValue(createRows(type, MAX_TABLE_SIZE));
        table = open();
        await flushPromises();
    });

    test('keep older search results', async () => {
        table.state.search = 'friend';
        await table.lookup();
        addLive(3);

        expect(table.rows()).toHaveLength(253);
        expect(table.rows()[0].rowId).toBe(1002);
        expect(table.rows().at(-1).rowId).toBe(1);
    });

    test('keep search results while the search text is being cleared', async () => {
        table.state.search = 'friend';
        await table.lookup();
        table.state.search = '';
        addLive(1);

        expect(table.rows()).toHaveLength(251);
    });

    test('keep search results below the search limit', async () => {
        search.mockResolvedValue(createRows(type, SEARCH_LIMIT));
        table.state.search = 'friend';
        await table.lookup();
        addLive(50);
        expect(table.rows()).toHaveLength(SEARCH_LIMIT + 50);

        addLive(1);
        expect(table.rows()).toHaveLength(SEARCH_LIMIT + 1);
    });

    test.each([
        ['no filter', {}],
        ['a type filter', { filter: [type] }],
        ['favorites only', { vip: true }]
    ])('stay below the table size with %s', async (_name, state) => {
        // a previous search must not raise the limit
        table.state.search = 'friend';
        await table.lookup();
        Object.assign(table.state, { search: '', ...state });
        await table.lookup();
        addLive(51);

        expect(latest).toHaveBeenCalled();
        expect(table.rows()).toHaveLength(MAX_TABLE_SIZE + 1);
    });
});

test('live feed entries keep older rows of a date range', async () => {
    setActivePinia(createPinia());
    mocks.database.searchFeedDatabase.mockReset().mockResolvedValue(createRows('GPS', 250));
    const store = useFeedStore();
    await flushPromises();
    store.feedTable.dateFrom = '2027-01-01T00:00:00.000Z';
    await store.feedTableLookup();
    store.addFeedEntry(createRow('GPS', 1000));

    expect(store.feedTableData).toHaveLength(251);
    expect(store.feedTableData.at(-1).rowId).toBe(1);
});
