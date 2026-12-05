<script setup>
    import { computed, ref } from 'vue';
    import { ImageOff } from 'lucide-vue-next';
    import { useDraggable, useDroppable } from '@dnd-kit/vue';

    import Emoji from '../../../../components/Emoji.vue';

    const props = defineProps({
        groupIndex: { type: Number, required: true },
        index: { type: Number, required: true },
        itemId: { type: String, required: true },
        entry: { type: Object, default: null },
        kind: { type: String, required: true },
        unknownLabel: { type: String, required: true },
        path: { type: String, required: true },
        x: { type: Number, required: true },
        y: { type: Number, required: true },
        ringSize: { type: Number, required: true },
        slotSize: { type: Number, required: true },
        disabled: { type: Boolean, default: false }
    });

    const element = ref(null);
    const handle = ref(null);
    const isHovered = ref(false);
    const data = computed(() => ({ group: props.groupIndex, index: props.index }));

    const { isDragSource } = useDraggable({
        id: computed(() => `slot-item:${props.groupIndex}:${props.itemId}`),
        element,
        handle,
        type: 'slot-item',
        data,
        disabled: computed(() => props.disabled)
    });

    const { isDropTarget } = useDroppable({
        id: computed(() => `slot:${props.groupIndex}:${props.index}`),
        element,
        accept: 'slot-item',
        data
    });

    const fillClass = computed(() => {
        if (isDropTarget.value && !isDragSource.value) {
            return 'fill-primary/30';
        }
        if (!props.disabled && isHovered.value) {
            return 'fill-primary/15';
        }
        return 'fill-muted';
    });

    const slotStyle = computed(() => ({
        left: `${props.x - props.slotSize / 2}px`,
        top: `${props.y - props.slotSize / 2}px`,
        width: `${props.slotSize}px`,
        height: `${props.slotSize}px`
    }));
</script>

<template>
    <svg class="pointer-events-none absolute inset-0 size-full" :viewBox="`0 0 ${ringSize} ${ringSize}`">
        <path
            ref="handle"
            :d="path"
            class="pointer-events-auto stroke-background stroke-2 transition-colors"
            :class="[fillClass, disabled ? '' : 'cursor-grab active:cursor-grabbing']"
            @pointerenter="isHovered = true"
            @pointerleave="isHovered = false">
            <title>{{ entry?.name ?? unknownLabel }}</title>
        </path>
    </svg>
    <div
        ref="element"
        class="pointer-events-none absolute select-none"
        :class="{ 'opacity-60': disabled, 'opacity-50': isDragSource }"
        :style="slotStyle">
        <template v-if="entry?.imageUrl">
            <Emoji v-if="kind === 'emoji' || entry.frames" :imageUrl="entry.imageUrl" :size="slotSize" />
            <img
                v-else
                :src="entry.imageUrl"
                loading="lazy"
                draggable="false"
                class="pointer-events-none size-full rounded object-cover" />
        </template>
        <div v-else class="flex size-full items-center justify-center text-muted-foreground">
            <ImageOff class="size-5" />
        </div>
    </div>
</template>
