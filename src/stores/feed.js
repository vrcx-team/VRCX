import { ref, shallowRef, watch } from 'vue';
import { defineStore } from 'pinia';

import { database } from '../services/database';
import { useFriendStore } from './friend';
import { useVrcxStore } from './vrcx';
import { watchState } from '../services/watchState';

import configRepository from '../services/config';

export const useFeedStore = defineStore('Feed', () => {
    const friendStore = useFriendStore();
    const vrcxStore = useVrcxStore();

    const feedTableData = shallowRef([]);
    const excludedUserNames = new Map();
    let isSearchResult = false; // feedTableData was loaded with searchLimit instead of maxTableSize
    const feedTable = ref({
        search: '',
        dateFrom: '',
        dateTo: '',
        vip: false,
        loading: false,
        filter: [],
        excludedUserIds: [],
        pageSize: 20,
        pageSizeLinked: true
    });

    watch(
        () => watchState.isLoggedIn,
        (isLoggedIn) => {
            feedTableData.value = [];
            if (isLoggedIn) {
                initFeedTable();
            }
        },
        { flush: 'sync' }
    );

    watch(
        () => watchState.isFavoritesLoaded,
        (isFavoritesLoaded) => {
            if (isFavoritesLoaded && feedTable.value.vip) {
                feedTableLookup(); // re-apply VIP filter after friends are loaded
            }
        }
    );

    async function init() {
        feedTable.value.filter = JSON.parse(await configRepository.getString('VRCX_feedTableFilters', '[]'));
        feedTable.value.vip = await configRepository.getBool('VRCX_feedTableVIPFilter', false);
        const excludedUsers = JSON.parse(await configRepository.getString('VRCX_feedTableExcludedUsers', '{}'));
        for (const [id, displayName] of Object.entries(excludedUsers)) {
            excludedUserNames.set(id, displayName);
        }
        feedTable.value.excludedUserIds = Object.keys(excludedUsers);
    }

    async function saveExcludedUsers() {
        const excludedUsers = {};
        for (const id of feedTable.value.excludedUserIds) {
            const displayName = friendStore.friends.get(id)?.ref?.displayName ?? excludedUserNames.get(id) ?? id;
            excludedUserNames.set(id, displayName);
            excludedUsers[id] = displayName;
        }
        await configRepository.setString('VRCX_feedTableExcludedUsers', JSON.stringify(excludedUsers));
    }

    init();

    function feedSearch(row) {
        const value = feedTable.value.search.trim().toUpperCase();
        if (!value) {
            return true;
        }
        if (
            (value.startsWith('wrld_') || value.startsWith('grp_')) &&
            String(row.location).toUpperCase().includes(value)
        ) {
            return true;
        }
        switch (row.type) {
            case 'GPS':
                if (String(row.displayName).toUpperCase().includes(value)) {
                    return true;
                }
                if (String(row.worldName).toUpperCase().includes(value)) {
                    return true;
                }
                return false;
            case 'Online':
                if (String(row.displayName).toUpperCase().includes(value)) {
                    return true;
                }
                if (String(row.worldName).toUpperCase().includes(value)) {
                    return true;
                }
                return false;
            case 'Offline':
                if (String(row.displayName).toUpperCase().includes(value)) {
                    return true;
                }
                if (String(row.worldName).toUpperCase().includes(value)) {
                    return true;
                }
                return false;
            case 'Status':
                if (String(row.displayName).toUpperCase().includes(value)) {
                    return true;
                }
                if (String(row.status).toUpperCase().includes(value)) {
                    return true;
                }
                if (String(row.statusDescription).toUpperCase().includes(value)) {
                    return true;
                }
                return false;
            case 'Avatar':
                if (String(row.displayName).toUpperCase().includes(value)) {
                    return true;
                }
                if (String(row.avatarName).toUpperCase().includes(value)) {
                    return true;
                }
                return false;
            case 'Bio':
                if (String(row.displayName).toUpperCase().includes(value)) {
                    return true;
                }
                if (String(row.bio).toUpperCase().includes(value)) {
                    return true;
                }
                if (String(row.previousBio).toUpperCase().includes(value)) {
                    return true;
                }
                if (row.bioLinks?.some((link) => String(link).toUpperCase().includes(value))) {
                    return true;
                }
                return false;
        }
        return true;
    }

    async function feedTableLookup() {
        await configRepository.setString('VRCX_feedTableFilters', JSON.stringify(feedTable.value.filter));
        await configRepository.setBool('VRCX_feedTableVIPFilter', feedTable.value.vip);
        await saveExcludedUsers();
        feedTable.value.loading = true;
        try {
            let vipList = [];
            if (feedTable.value.vip) {
                vipList = Array.from(friendStore.localFavoriteFriends.values());
            }
            const search = feedTable.value.search.trim();
            const { dateFrom, dateTo, excludedUserIds } = feedTable.value;
            const isSearch = Boolean(search || dateFrom || dateTo);
            const rows = isSearch
                ? await database.searchFeedDatabase(
                      search,
                      feedTable.value.filter,
                      vipList,
                      vrcxStore.searchLimit,
                      dateFrom,
                      dateTo,
                      excludedUserIds
                  )
                : await database.lookupFeedDatabase(feedTable.value.filter, vipList, undefined, excludedUserIds);
            isSearchResult = isSearch;
            feedTableData.value = [];
            feedTableData.value = [...feedTableData.value, ...rows];
        } finally {
            feedTable.value.loading = false;
        }
    }

    /**
     * Appends a feed entry to the local table if it passes filters.
     * Does NOT trigger notifications or shared feed — that is the caller's responsibility.
     *
     * @param {object} feed The feed entry to add.
     */
    function addFeedEntry(feed) {
        if (feedTable.value.filter.length > 0 && !feedTable.value.filter.includes(feed.type)) {
            return;
        }
        if (feedTable.value.vip && !friendStore.localFavoriteFriends.has(feed.userId)) {
            return;
        }
        if (feedTable.value.excludedUserIds.includes(feed.userId)) {
            return;
        }
        if (!feedSearch(feed)) {
            return;
        }
        if (feedTable.value.dateFrom && feed.created_at < feedTable.value.dateFrom) {
            return;
        }
        if (feedTable.value.dateTo && feed.created_at > feedTable.value.dateTo) {
            return;
        }
        feedTableData.value = [feed, ...feedTableData.value];
        sweepFeed();
    }

    function sweepFeed() {
        const j = feedTableData.value.length;
        const limit = isSearchResult ? vrcxStore.searchLimit : vrcxStore.maxTableSize;
        if (j > limit + 50) {
            feedTableData.value = feedTableData.value.slice(0, -50);
        }
    }

    function excludeFeedUser(userId, displayName) {
        if (!userId || feedTable.value.excludedUserIds.includes(userId)) {
            return;
        }
        if (displayName) {
            excludedUserNames.set(userId, displayName);
        }
        feedTable.value.excludedUserIds = [...feedTable.value.excludedUserIds, userId];
        feedTableLookup();
    }

    async function initFeedTable() {
        feedTable.value.loading = true;
        await feedTableLookup();
        feedTable.value.loading = false;
    }

    return {
        feedTable,
        feedTableData,
        excludedUserNames,
        initFeedTable,
        feedTableLookup,
        addFeedEntry,
        excludeFeedUser
    };
});
