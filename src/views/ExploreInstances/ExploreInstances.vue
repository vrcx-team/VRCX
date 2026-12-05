<template>
    <div class="x-container flex flex-col overflow-hidden">
        <div class="shrink-0 mb-2 flex min-w-0 items-center gap-2">
            <div v-if="shelves.length" class="flex min-w-0 flex-1 items-center gap-1">
                <Button
                    v-if="hasShelfOverflow"
                    variant="ghost"
                    size="icon-sm"
                    class="shrink-0 rounded-full text-muted-foreground disabled:text-muted-foreground/30"
                    :aria-label="t('common.tabs.scroll_left')"
                    :disabled="!canScrollLeft"
                    @click="scrollShelves(-1)">
                    <ChevronLeft />
                </Button>
                <div
                    ref="shelfScroller"
                    role="group"
                    class="flex min-w-0 flex-1 gap-1.5 overflow-x-auto scrollbar-none"
                    :style="shelfFadeStyle"
                    @wheel="onShelfWheel"
                    @scroll="updateShelfFades">
                    <Button
                        v-for="entry in instanceShelves"
                        :key="entry.shelf.id"
                        size="sm"
                        :variant="activeShelfId === entry.shelf.id ? 'default' : 'outline'"
                        :aria-pressed="activeShelfId === entry.shelf.id"
                        class="h-7 shrink-0 rounded-full px-3"
                        :class="{ 'border border-transparent': activeShelfId === entry.shelf.id }"
                        @click="selectShelf(entry.shelf.id)">
                        {{ entry.shelf.data.title.trim() }}
                    </Button>
                </div>
                <Button
                    v-if="hasShelfOverflow"
                    variant="ghost"
                    size="icon-sm"
                    class="shrink-0 rounded-full text-muted-foreground disabled:text-muted-foreground/30"
                    :aria-label="t('common.tabs.scroll_right')"
                    :disabled="!canScrollRight"
                    @click="scrollShelves(1)">
                    <ChevronRight />
                </Button>
            </div>
            <span v-else class="header flex-1 ml-2">{{ t('nav_tooltip.explore_instances') }}</span>
            <Button
                v-for="entry in eventShelves"
                :key="entry.shelf.id"
                size="sm"
                :variant="activeShelfId === entry.shelf.id ? 'default' : 'outline'"
                :aria-pressed="activeShelfId === entry.shelf.id"
                class="h-7 shrink-0 rounded-full px-3"
                :class="{ 'border border-transparent': activeShelfId === entry.shelf.id }"
                @click="selectShelf(entry.shelf.id)">
                <CalendarClock />
                {{ entry.shelf.data.title.trim() }}
            </Button>
            <TooltipWrapper side="bottom" :content="t('view.explore_instances.refresh_tooltip')">
                <Button
                    class="shrink-0 rounded-full"
                    size="icon-sm"
                    variant="ghost"
                    :disabled="isLoading || activeShelf?.isLoading"
                    @click="refresh">
                    <Spinner v-if="isLoading || activeShelf?.isLoading" />
                    <RefreshCw v-else />
                </Button>
            </TooltipWrapper>
        </div>

        <div class="flex-1 min-h-0 overflow-x-hidden overflow-y-auto">
            <div v-if="isLoading && !shelves.length" class="flex items-center justify-center h-full">
                <Spinner class="text-2xl" />
            </div>
            <template v-else-if="activeShelf">
                <div
                    v-if="activeShelf.shelf.data.subtitle"
                    class="mb-2 text-sm text-muted-foreground"
                    v-text="activeShelf.shelf.data.subtitle" />

                <div v-if="activeShelf.isLoading && !activeShelf.items.length" class="flex justify-center py-10">
                    <Spinner class="text-2xl" />
                </div>
                <div v-else-if="activeShelf.error" class="text-sm text-muted-foreground">
                    {{ t('view.explore_instances.load_failed') }}
                </div>
                <div v-else-if="!activeShelf.items.length" class="text-sm text-muted-foreground">
                    {{ t('view.explore_instances.no_results') }}
                </div>
                <ExploreEvents
                    v-else-if="isEventShelfActive"
                    :events="activeShelf.items"
                    @update-event="updateEvent(activeShelf, $event)" />
                <div v-else class="grid gap-2" style="grid-template-columns: repeat(auto-fill, minmax(190px, 1fr))">
                    <ExploreInstanceCard
                        v-for="instance in activeShelf.items"
                        :key="instance.id"
                        :instance="instance"
                        :friend-names="friendNamesByLocation.get(instance.location)" />
                </div>

                <div v-if="activeShelf.nextCursor" class="mt-3 flex justify-center">
                    <Button
                        size="sm"
                        variant="outline"
                        :disabled="activeShelf.isLoading"
                        @click="loadShelfContent(activeShelf, { append: true })">
                        <Spinner v-if="activeShelf.isLoading" />
                        {{ t('view.explore_instances.load_more') }}
                    </Button>
                </div>
            </template>
            <DataTableEmpty v-else type="nodata" />
        </div>
    </div>
</template>

<script setup>
    import { computed, nextTick, onActivated, onMounted, onUpdated, ref, watch } from 'vue';
    import { useResizeObserver } from '@vueuse/core';
    import { CalendarClock, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-vue-next';
    import { useI18n } from 'vue-i18n';

    import { Button } from '@/components/ui/button';
    import { DataTableEmpty } from '@/components/ui/data-table';
    import { Spinner } from '@/components/ui/spinner';
    import { TooltipWrapper } from '@/components/ui/tooltip';
    import ExploreEvents from './components/ExploreEvents.vue';
    import ExploreInstanceCard from './components/ExploreInstanceCard.vue';
    import { useExploreInstances } from './composables/useExploreInstances';

    const { t } = useI18n();

    const {
        shelves,
        instanceShelves,
        eventShelves,
        isLoading,
        hasLoaded,
        activeShelfId,
        activeShelf,
        friendNamesByLocation,
        loadShelves,
        selectShelf,
        loadShelfContent,
        updateEvent
    } = useExploreInstances();

    const isEventShelfActive = computed(() => eventShelves.value.some((entry) => entry === activeShelf.value));

    const shelfScroller = ref(null);
    const canScrollLeft = ref(false);
    const canScrollRight = ref(false);
    const hasShelfOverflow = computed(() => canScrollLeft.value || canScrollRight.value);

    const shelfFadeStyle = computed(() => {
        if (!hasShelfOverflow.value) {
            return null;
        }
        const left = canScrollLeft.value ? 'transparent, black 2rem' : 'black';
        const right = canScrollRight.value ? 'black calc(100% - 2rem), transparent' : 'black';
        return { maskImage: `linear-gradient(to right, ${left}, ${right})` };
    });

    function updateShelfFades() {
        const el = shelfScroller.value;
        if (!el) {
            return;
        }
        canScrollLeft.value = el.scrollLeft > 0;
        canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    }

    function onShelfWheel(event) {
        const el = shelfScroller.value;
        if (!el || el.scrollWidth <= el.clientWidth || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
            return;
        }
        event.preventDefault();
        el.scrollLeft += event.deltaY;
    }

    function scrollShelves(direction) {
        const el = shelfScroller.value;
        el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' });
    }

    function scrollActiveShelfIntoView() {
        shelfScroller.value
            ?.querySelector('[aria-pressed="true"]')
            ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }

    useResizeObserver(shelfScroller, updateShelfFades);
    onUpdated(updateShelfFades);

    watch(
        () => shelves.value.length,
        () => nextTick(updateShelfFades)
    );

    watch(activeShelfId, () => nextTick(scrollActiveShelfIntoView));

    function ensureLoaded() {
        if (!hasLoaded.value && !isLoading.value) {
            loadShelves();
        }
    }

    function refresh() {
        if (activeShelf.value) {
            loadShelfContent(activeShelf.value);
        } else {
            loadShelves();
        }
    }

    onMounted(ensureLoaded);
    onActivated(ensureLoaded);
</script>
