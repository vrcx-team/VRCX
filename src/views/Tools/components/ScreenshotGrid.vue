<template>
    <div ref="gridRef" class="flex-1 min-h-0 overflow-y-auto">
        <div class="grid gap-3 p-1" style="grid-template-columns: repeat(auto-fill, minmax(180px, 1fr))">
            <button
                v-for="(item, index) in items"
                :key="item.filePath"
                :ref="observeTile"
                :data-path="item.filePath"
                :title="getFileName(item.filePath)"
                type="button"
                class="flex flex-col gap-1 min-w-0 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                @click="emit('select', index)">
                <div
                    class="aspect-video w-full rounded-md overflow-hidden bg-muted flex items-center justify-center hover:opacity-80 transition-opacity"
                    :class="{ 'ring-2 ring-primary': item.filePath === currentFilePath }">
                    <img
                        v-if="thumbnails.get(item.filePath)"
                        :src="thumbnails.get(item.filePath)"
                        class="size-full object-cover"
                        draggable="false" />
                    <ImageOff v-else-if="thumbnails.has(item.filePath)" class="size-5 text-muted-foreground" />
                </div>
                <span v-if="item.caption" class="truncate px-0.5 text-xs text-muted-foreground">{{
                    item.caption
                }}</span>
            </button>
        </div>
    </div>
</template>

<script setup>
    import { nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue';
    import { ImageOff } from 'lucide-vue-next';

    const props = defineProps({
        /** @type {import('vue').PropType<{ filePath: string; caption?: string }[]>} */
        items: { type: Array, required: true },
        currentFilePath: { type: String, default: '' }
    });

    const emit = defineEmits(['select']);

    const MAX_CONCURRENT_REQUESTS = 4;

    const gridRef = ref(null);
    const thumbnails = reactive(new Map());
    const requested = new Set();
    const queue = [];
    let activeRequests = 0;

    const observer = new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                if (entry.isIntersecting) {
                    requestThumbnail(entry.target.dataset.path);
                }
            }
        },
        { rootMargin: '200px' }
    );

    function observeTile(el) {
        if (el) {
            observer.observe(el);
        }
    }

    function requestThumbnail(path) {
        if (!path || requested.has(path)) {
            return;
        }
        requested.add(path);
        queue.push(path);
        processQueue();
    }

    function processQueue() {
        while (activeRequests < MAX_CONCURRENT_REQUESTS && queue.length) {
            const path = queue.shift();
            activeRequests++;
            AppApi.GetScreenshotThumbnail(path)
                .catch(() => null)
                .then((dataUrl) => thumbnails.set(path, dataUrl))
                .finally(() => {
                    activeRequests--;
                    processQueue();
                });
        }
    }

    function getFileName(path) {
        return path.split(/[\\/]/).at(-1);
    }

    watch(
        () => props.items,
        async () => {
            await nextTick();
            const path = props.currentFilePath;
            if (!path || !gridRef.value) {
                return;
            }
            gridRef.value.querySelector(`[data-path="${CSS.escape(path)}"]`)?.scrollIntoView({ block: 'center' });
        },
        { immediate: true }
    );

    onBeforeUnmount(() => observer.disconnect());
</script>
