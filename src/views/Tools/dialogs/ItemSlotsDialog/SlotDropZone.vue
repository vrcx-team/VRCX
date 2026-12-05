<script setup>
    import { ref } from 'vue';
    import { useDroppable } from '@dnd-kit/vue';

    const props = defineProps({
        id: { type: String, required: true },
        data: { type: Object, default: undefined }
    });

    const element = ref(null);

    const { isDropTarget } = useDroppable({
        id: props.id,
        element,
        accept: 'slot-item',
        data: () => props.data
    });
</script>

<template>
    <div ref="element" :data-drop-target="isDropTarget || undefined">
        <slot />
    </div>
</template>
