import { ref } from 'vue';
import { storeToRefs } from 'pinia';

import { replaceBioSymbols } from '../../../shared/utils';
import { useAuthStore, useSearchStore, useWorldStore } from '../../../stores';
import { worldRequest } from '../../../api';

/** @returns {import('vrchat').SearchWorlds['query']} */
function createDefaultSearchWorldParams() {
    return {
        n: 60,
        offset: 0
    };
}

/**
 * World search composable for Search view.
 * Manages world search state, category selection, and pagination.
 */
export function useSearchWorld() {
    const { cachedWorlds } = useWorldStore();
    const { searchText } = storeToRefs(useSearchStore());
    const { cachedConfig } = storeToRefs(useAuthStore());

    const searchWorldOption = ref('');
    const searchWorldIncludeTags = ref([]);
    const searchWorldExcludeTags = ref([]);
    const searchWorldParams = ref(createDefaultSearchWorldParams());
    const searchWorldCategoryIndex = ref(null);
    const searchWorldResults = ref([]);
    const isSearchWorldLoading = ref(false);
    let searchWorldTagsChanged = false;

    /**
     * @param {string[]} tags
     */
    function setSearchWorldIncludeTags(tags) {
        searchWorldTagsChanged = true;
        searchWorldIncludeTags.value = tags;
        searchWorldExcludeTags.value = searchWorldExcludeTags.value.filter((tag) => !tags.includes(tag));
    }

    /**
     * @param {string[]} tags
     */
    function setSearchWorldExcludeTags(tags) {
        searchWorldTagsChanged = true;
        searchWorldExcludeTags.value = tags;
        searchWorldIncludeTags.value = searchWorldIncludeTags.value.filter((tag) => !tags.includes(tag));
    }

    /**
     * @param ref
     */
    function searchWorld(ref) {
        searchWorldOption.value = '';
        searchWorldCategoryIndex.value = ref?.index ?? null;
        const params = createDefaultSearchWorldParams();
        switch (ref.sortHeading) {
            case 'featured':
                params.sort = 'order';
                params.featured = true;
                break;
            case 'trending':
                params.sort = 'popularity';
                params.featured = false;
                break;
            case 'updated':
                params.sort = 'updated';
                break;
            case 'created':
                params.sort = 'created';
                break;
            case 'publication':
                params.sort = 'publicationDate';
                break;
            case 'shuffle':
                params.sort = 'shuffle';
                break;
            case 'active':
                searchWorldOption.value = 'active';
                break;
            case 'recent':
                searchWorldOption.value = 'recent';
                break;
            case 'favorite':
                searchWorldOption.value = 'favorites';
                break;
            case 'labs':
                params.sort = 'labsPublicationDate';
                break;
            case 'heat':
                params.sort = 'heat';
                params.featured = false;
                break;
            default:
                params.sort = 'relevance';
                params.search = replaceBioSymbols(searchText.value);
                break;
        }
        params.order = ref.sortOrder || 'descending';
        if (ref.sortOwnership === 'mine') {
            params.user = 'me';
            params.releaseStatus = 'all';
        }
        const categoryTags = ref.tag ? ref.tag.split(',') : [];
        const includeTags = new Set([...categoryTags, ...searchWorldIncludeTags.value]);
        if (includeTags.size) {
            params.tag = Array.from(includeTags).join(',');
        }
        const excludeTags = searchWorldExcludeTags.value.filter((tag) => !includeTags.has(tag));
        // labs worlds are hidden unless explicitly included
        if (ref.sortHeading !== 'labs' && !includeTags.has('system_labs')) {
            excludeTags.push('system_labs');
        }
        if (excludeTags.length) {
            params.notag = excludeTags.join(',');
        }
        // TODO: option.platform
        searchWorldParams.value = params;
        moreSearchWorld();
    }

    /**
     * @param index
     */
    function handleSearchWorldCategorySelect(index) {
        searchWorldCategoryIndex.value = index;
        const row = cachedConfig.value?.dynamicWorldRows?.find((r) => r.index === index);
        searchWorld(row || {});
    }

    /**
     * @param {boolean} isOpen
     */
    function handleSearchWorldTagsOpenChange(isOpen) {
        if (isOpen || !searchWorldTagsChanged) {
            return;
        }
        searchWorldTagsChanged = false;
        handleSearchWorldCategorySelect(searchWorldCategoryIndex.value);
    }

    /**
     * @param go
     */
    function moreSearchWorld(go) {
        const params = searchWorldParams.value;
        if (go) {
            params.offset += params.n * go;
            if (params.offset < 0) {
                params.offset = 0;
            }
        }
        isSearchWorldLoading.value = true;
        worldRequest
            .getWorlds(params, searchWorldOption.value)
            .finally(() => {
                isSearchWorldLoading.value = false;
            })
            .then((args) => {
                const map = new Map();
                for (const json of args.json) {
                    const ref = cachedWorlds.get(json.id);
                    if (typeof ref !== 'undefined') {
                        map.set(ref.id, ref);
                    }
                }
                searchWorldResults.value = Array.from(map.values());
                return args;
            });
    }

    function clearWorldSearch() {
        searchWorldParams.value = createDefaultSearchWorldParams();
        searchWorldResults.value = [];
    }

    return {
        searchWorldOption,
        searchWorldIncludeTags,
        searchWorldExcludeTags,
        setSearchWorldIncludeTags,
        setSearchWorldExcludeTags,
        searchWorldParams,
        searchWorldCategoryIndex,
        searchWorldResults,
        isSearchWorldLoading,
        searchWorld,
        moreSearchWorld,
        handleSearchWorldCategorySelect,
        handleSearchWorldTagsOpenChange,
        clearWorldSearch
    };
}
