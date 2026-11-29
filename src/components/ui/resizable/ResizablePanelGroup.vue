<script setup>
    import { ref, watch } from 'vue';
    import { SplitterGroup, useForwardPropsEmits } from 'reka-ui';
    import { cn } from '@/lib/utils';
    import { reactiveOmit } from '@vueuse/core';
    import configRepository from '@/services/config';

    /** @typedef {import('reka-ui').SplitterGroupProps} SplitterGroupProps */

    const props = defineProps({
        id: { type: [String, null], required: false },
        autoSaveId: { type: [String, null], required: false },
        direction: {
            type: /** @type {import('vue').PropType<SplitterGroupProps['direction']>} */ (String),
            required: true
        },
        keyboardResizeBy: { type: [Number, null], required: false },
        storage: {
            type: /** @type {import('vue').PropType<SplitterGroupProps['storage']>} */ (Object),
            required: false
        },
        saveLayout: { type: Boolean, required: false, default: true },
        asChild: { type: Boolean, required: false },
        as: { type: null, required: false },
        class: { type: null, required: false }
    });
    const emits = defineEmits(['layout']);

    const delegatedProps = reactiveOmit(props, 'class', 'storage', 'saveLayout');

    const forwarded = useForwardPropsEmits(delegatedProps, emits);

    const savedLayouts = {};
    const isLoaded = ref(false);

    const configStorage = {
        getItem: (name) => savedLayouts[name] ?? null,
        setItem: (name, value) => {
            if (props.saveLayout) {
                savedLayouts[name] = value;
                configRepository.setString(name, value);
            }
        }
    };

    watch(
        () => props.autoSaveId,
        async (autoSaveId) => {
            const name = `reka:${autoSaveId}`;
            if (!autoSaveId || props.storage || name in savedLayouts) {
                isLoaded.value = true;
                return;
            }
            isLoaded.value = false;
            savedLayouts[name] = await configRepository.getString(name);
            if (autoSaveId === props.autoSaveId) {
                isLoaded.value = true;
            }
        },
        { immediate: true }
    );
</script>

<template>
    <SplitterGroup
        v-if="isLoaded"
        :key="props.autoSaveId"
        v-slot="slotProps"
        data-slot="resizable-panel-group"
        v-bind="forwarded"
        :storage="props.storage ?? configStorage"
        :direction="props.direction"
        :class="cn('flex h-full w-full data-[orientation=vertical]:flex-col', props.class)">
        <slot v-bind="slotProps" />
    </SplitterGroup>
</template>
