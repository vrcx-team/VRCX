import { computed, reactive, ref } from 'vue';

import { miscRequest } from '../../../api';
import { replaceBioSymbols } from '../../../shared/utils';
import { useFriendStore } from '../../../stores';
import { useUserDisplay } from '../../../composables/useUserDisplay';

/**
 * Loads the VRChat explore content shelves and their contents.
 */
export function useExploreInstances() {
    const shelves = ref([]);
    const isLoading = ref(false);
    const hasLoaded = ref(false);
    const activeShelfId = ref('');
    const activeShelf = computed(() => shelves.value.find((entry) => entry.shelf.id === activeShelfId.value));
    const instanceShelves = computed(() => shelves.value.filter(isInstanceShelf));
    const eventShelves = computed(() => shelves.value.filter((entry) => !isInstanceShelf(entry)));
    const friendStore = useFriendStore();
    const { userImage } = useUserDisplay();

    const friendsByLocation = computed(() => {
        const map = new Map();
        for (const ctx of friendStore.friends.values()) {
            const location = ctx.ref?.location;
            if (!location?.startsWith('wrld_')) {
                continue;
            }
            const friends = map.get(location) ?? [];
            friends.push({
                id: ctx.id,
                displayName: ctx.ref.displayName || ctx.name,
                iconUrl: userImage(ctx.ref, true)
            });
            map.set(location, friends);
        }
        return map;
    });

    function isInstanceShelf(entry) {
        return entry.shelf.data.contentSource.kind === 'instanceDiscover';
    }

    async function loadShelves() {
        isLoading.value = true;
        try {
            const { json } = await miscRequest.getInfoPush({
                require: ['content-shelf'],
                include: ['user-all'],
                discover: true
            });
            shelves.value = (json ?? [])
                .filter((item) => item.type === 'ContentShelf' && item.isEnabled)
                .sort((a, b) => a.priority - b.priority)
                .map((shelf) =>
                    reactive({
                        shelf,
                        items: [],
                        nextCursor: null,
                        isLoading: false,
                        hasLoaded: false,
                        error: false
                    })
                );
            hasLoaded.value = true;
            const stillExists = shelves.value.some((entry) => entry.shelf.id === activeShelfId.value);
            const firstShelf = instanceShelves.value[0] ?? shelves.value[0];
            selectShelf(stillExists ? activeShelfId.value : (firstShelf?.shelf.id ?? ''));
        } finally {
            isLoading.value = false;
        }
    }

    function selectShelf(shelfId) {
        activeShelfId.value = shelfId;
        const entry = shelves.value.find((item) => item.shelf.id === shelfId);
        if (entry && !entry.hasLoaded && !entry.isLoading) {
            loadShelfContent(entry);
        }
    }

    async function loadShelfContent(entry, { append = false } = {}) {
        entry.hasLoaded = true;
        entry.isLoading = true;
        entry.error = false;
        try {
            const { json } = await miscRequest.getInfoPushContent({
                entryId: entry.shelf.id,
                n: append ? entry.shelf.data.contentSource.pagination?.pageSize : undefined,
                nextCursor: append ? entry.nextCursor : undefined
            });
            /** @type {any[]} */
            const results = json?.results ?? [];
            if (isInstanceShelf(entry)) {
                for (const instance of results) {
                    instance.displayName = replaceBioSymbols(instance.displayName);
                    instance.description = replaceBioSymbols(instance.description);
                    for (const friend of instance.friendOccupants ?? []) {
                        friend.displayName = replaceBioSymbols(friend.displayName);
                    }
                    if (instance.world) {
                        instance.world.name = replaceBioSymbols(instance.world.name);
                        instance.world.description = replaceBioSymbols(instance.world.description);
                    }
                }
            }
            entry.items = append ? [...entry.items, ...results] : results;
            entry.nextCursor = json?.nextCursor ?? null;
        } catch (error) {
            console.error(`Failed to load explore shelf ${entry.shelf.id}`, error);
            entry.error = true;
        } finally {
            entry.isLoading = false;
        }
    }

    function updateEvent(entry, event) {
        const index = entry.items.findIndex((item) => item.id === event.id);
        if (index !== -1) {
            entry.items[index] = { ...entry.items[index], ...event };
        }
    }

    return {
        shelves,
        instanceShelves,
        eventShelves,
        isLoading,
        hasLoaded,
        activeShelfId,
        activeShelf,
        friendsByLocation,
        loadShelves,
        selectShelf,
        loadShelfContent,
        updateEvent
    };
}
