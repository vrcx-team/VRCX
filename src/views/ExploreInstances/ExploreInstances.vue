<template>
    <div class="x-container flex flex-col overflow-hidden">
        <div class="shrink-0 mb-2 flex min-w-0 items-start gap-2">
            <Tabs
                v-if="shelves.length"
                :model-value="isEventShelfActive ? '' : activeShelfId"
                class="min-w-0 flex-1"
                @update:modelValue="selectShelf">
                <TabsList class="h-auto max-w-full flex-wrap justify-start">
                    <TabsTrigger
                        v-for="entry in instanceShelves"
                        :key="entry.shelf.id"
                        :value="entry.shelf.id"
                        class="flex-none">
                        {{ entry.shelf.data.title }}
                    </TabsTrigger>
                </TabsList>
            </Tabs>
            <span v-else class="header flex-1 ml-2">{{ t('nav_tooltip.explore_instances') }}</span>
            <Button
                v-for="entry in eventShelves"
                :key="entry.shelf.id"
                size="sm"
                :variant="activeShelfId === entry.shelf.id ? 'default' : 'outline'"
                class="shrink-0"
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
    import { computed, onActivated, onMounted } from 'vue';
    import { CalendarClock, RefreshCw } from 'lucide-vue-next';
    import { useI18n } from 'vue-i18n';

    import { Button } from '@/components/ui/button';
    import { DataTableEmpty } from '@/components/ui/data-table';
    import { Spinner } from '@/components/ui/spinner';
    import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
