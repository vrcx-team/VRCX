<script setup>
    import { cn } from '@/lib/utils';

    const props = defineProps({
        class: {
            type: [String, Array, Object],
            default: undefined
        }
    });
</script>

<template>
    <ul
        data-slot="sidebar-menu-sub"
        data-sidebar="menu-badge"
        :class="
            cn(
                'border-sidebar-border ml-4.5 flex min-w-0 flex-col gap-1 border-l pl-1 pt-1 pb-0.5',
                'group-data-[collapsible=icon]:hidden',
                props.class
            )
        ">
        <slot />
    </ul>
</template>
