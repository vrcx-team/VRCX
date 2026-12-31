<script setup>
    import { cn } from '@/lib/utils';

    const props = defineProps({
        class: { type: null, required: false }
    });
</script>

<template>
    <td
        data-slot="table-cell"
        :class="
            cn(
                'p-2 align-middle whitespace-nowrap truncate in-[.is-compact-table]:py-1! [.is-extra-compact-table_&]:py-0! [.is-extra-compact-table_&]:[&_button.h-6]:h-5 [.is-extra-compact-table_&]:**:data-[slot=badge]:py-0 in-[.is-comfortable-table]:py-1.5! [&:has([role=checkbox])]:pr-0 *:[[role=checkbox]]:translate-y-0.5',
                props.class
            )
        ">
        <slot />
    </td>
</template>
