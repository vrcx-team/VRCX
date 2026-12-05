<script setup>
    import { reactiveOmit } from '@vueuse/core';
    import { ContextMenuSubContent, useForwardPropsEmits } from 'reka-ui';
    import { cn } from '@/lib/utils';

    /** @typedef {import('reka-ui').ContextMenuSubContentProps} ContextMenuSubContentProps */

    const props = defineProps({
        forceMount: { type: Boolean, required: false },
        loop: { type: Boolean, required: false },
        sideOffset: { type: Number, required: false },
        sideFlip: { type: Boolean, required: false },
        alignOffset: { type: Number, required: false },
        alignFlip: { type: Boolean, required: false },
        avoidCollisions: { type: Boolean, required: false },
        collisionBoundary: { type: null, required: false },
        collisionPadding: { type: [Number, Object], required: false },
        arrowPadding: { type: Number, required: false },
        hideShiftedArrow: { type: Boolean, required: false },
        sticky: {
            type: /** @type {import('vue').PropType<ContextMenuSubContentProps['sticky']>} */ (String),
            required: false
        },
        hideWhenDetached: { type: Boolean, required: false },
        positionStrategy: {
            type: /** @type {import('vue').PropType<ContextMenuSubContentProps['positionStrategy']>} */ (String),
            required: false
        },
        updatePositionStrategy: {
            type: /** @type {import('vue').PropType<ContextMenuSubContentProps['updatePositionStrategy']>} */ (String),
            required: false
        },
        disableUpdateOnLayoutShift: { type: Boolean, required: false },
        prioritizePosition: { type: Boolean, required: false },
        reference: { type: null, required: false },
        asChild: { type: Boolean, required: false },
        as: { type: null, required: false },
        class: { type: null, required: false }
    });
    const emits = defineEmits([
        'escapeKeyDown',
        'pointerDownOutside',
        'focusOutside',
        'interactOutside',
        'entryFocus',
        'openAutoFocus',
        'closeAutoFocus'
    ]);

    const delegatedProps = reactiveOmit(props, 'class');

    const forwarded = useForwardPropsEmits(delegatedProps, emits);
</script>

<template>
    <ContextMenuSubContent
        data-slot="context-menu-sub-content"
        v-bind="forwarded"
        :class="
            cn(
                'bg-popover text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 z-12000 min-w-[8rem] origin-(--reka-context-menu-content-transform-origin) overflow-hidden rounded-md border p-1 shadow-lg',
                props.class
            )
        ">
        <slot />
    </ContextMenuSubContent>
</template>
