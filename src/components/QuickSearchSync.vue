<script>
    export default {
        render: () => null
    };
</script>

<script setup>
    /**
     * Renderless bridge component — must live inside the Command context.
     * Watches filterState.search (set by CommandInput) and syncs it
     * to the global search store's query ref.
     * Overrides the built-in Command filter so that visibility is fully
     * controlled by the Worker search results (which handle confusable
     * characters, diacritics, and locale-aware matching).
     */
    import { nextTick, watch } from 'vue';
    import { injectListboxRootContext } from 'reka-ui';
    import { useCommand } from '@/components/ui/command';

    import { useQuickSearchStore } from '../stores/quickSearch';

    const { filterState, allItems, allGroups } = useCommand();
    const { highlightedElement } = injectListboxRootContext();
    const quickSearchStore = useQuickSearchStore();

    // Listbox highlights the first enabled item on mount; with history shown
    // that first highlight is always the automatic one, so undo it
    if (quickSearchStore.historyResults.length > 0) {
        const stop = watch(highlightedElement, (el) => {
            if (!el) return;
            stop();
            highlightedElement.value = null;
        });
    }

    function overrideFilter() {
        for (const id of allItems.value.keys()) {
            filterState.filtered.items.set(id, 1);
        }
        filterState.filtered.count = allItems.value.size;
        for (const groupId of allGroups.value.keys()) {
            filterState.filtered.groups.add(groupId);
        }
    }

    async function syncVisibleResults() {
        if (!filterState.search) return;

        await nextTick();
        overrideFilter();
    }

    watch(
        () => filterState.search,
        async (value) => {
            quickSearchStore.setQuery(value);

            // Override the built-in Command filter for all queries.
            // The Worker already handles confusable-character normalization
            // and locale-aware matching; the Command's built-in useFilter
            // (which uses a plain Intl.Collator) would otherwise hide
            // results that the Worker correctly matched via confusables.
            await syncVisibleResults();
        }
    );

    watch([() => allItems.value.size, () => allGroups.value.size], async () => {
        await syncVisibleResults();
    });
</script>
