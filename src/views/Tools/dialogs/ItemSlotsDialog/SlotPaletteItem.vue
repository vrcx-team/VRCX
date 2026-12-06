<script setup>
    import { computed, ref } from 'vue';
    import { Feedback } from '@dnd-kit/dom';
    import { useDraggable } from '@dnd-kit/vue';

    import Emoji from '../../../../components/Emoji.vue';

    const props = defineProps({
        item: { type: Object, required: true },
        kind: { type: String, required: true },
        disabled: { type: Boolean, default: false }
    });

    const element = ref(null);

    useDraggable({
        id: computed(() => `palette:${props.item.id}`),
        element,
        type: 'slot-item',
        plugins: [Feedback.configure({ feedback: 'clone' })],
        data: computed(() => ({ itemId: props.item.id })),
        disabled: computed(() => props.disabled)
    });
</script>

<template>
    <div
        ref="element"
        class="flex aspect-square items-center justify-center rounded-md border p-1 select-none"
        :class="disabled ? 'opacity-60' : 'cursor-grab hover:bg-accent active:cursor-grabbing'"
        :title="item.name">
        <Emoji v-if="kind === 'emoji' || item.frames" :imageUrl="item.imageUrl" class="pointer-events-none size-full" />
        <img
            v-else
            :src="item.imageUrl"
            loading="lazy"
            draggable="false"
            class="pointer-events-none size-full rounded object-cover" />
    </div>
</template>
