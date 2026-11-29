<template>
    <TooltipWrapper v-if="closedAt" side="top">
        <template #content>
            {{ t('dialog.user.info.instance_closed_at') }}:
            {{ formatDateFilter(closedAt, 'long') }}
        </template>
        <AlertTriangle :class="cn('shrink-0 text-orange-500', props.class)" />
    </TooltipWrapper>
</template>

<script setup>
    import { AlertTriangle } from 'lucide-vue-next';
    import { useI18n } from 'vue-i18n';
    import { cn } from '@/lib/utils';

    import { formatDateFilter } from '../shared/utils';

    const props = defineProps({
        closedAt: {
            type: String,
            default: ''
        },
        class: { type: null, required: false }
    });

    const { t } = useI18n();
</script>
