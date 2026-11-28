<template>
    <ContextMenuContent>
        <ContextMenuItem
            :disabled="!hasGroupPermission(groupRef, 'group-audit-view')"
            @click="emit('show-history', userId, displayName)">
            <History class="size-4" />
            {{ t('dialog.group_member_moderation.group_history') }}
        </ContextMenuItem>
        <ContextMenuItem
            @click="showModerationReportDialog({ type: 'user', contentId: userId, contentName: displayName })">
            <Flag class="size-4" />
            {{ t('dialog.user.actions.report_user') }}
        </ContextMenuItem>
    </ContextMenuContent>
</template>

<script setup>
    import { Flag, History } from 'lucide-vue-next';
    import { useI18n } from 'vue-i18n';
    import { ContextMenuContent, ContextMenuItem } from '@/components/ui/context-menu';
    import { useModerationStore } from '@/stores';
    import { hasGroupPermission } from '@/shared/utils';

    defineProps({
        userId: { type: String, required: true },
        displayName: { type: String, default: '' },
        groupRef: { type: Object, default: () => ({}) }
    });

    const emit = defineEmits(['show-history']);

    const { t } = useI18n();
    const { showModerationReportDialog } = useModerationStore();
</script>
