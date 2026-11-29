<template>
    <!-- The base z-50 sits under dialogs (z-10000+); this menu opens inside the moderation dialog. -->
    <ContextMenuContent class="z-12000">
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
    import { computed } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { ContextMenuContent, ContextMenuItem } from '@/components/ui/context-menu';
    import { useModerationStore } from '@/stores';
    import { hasGroupPermission } from '@/shared/utils';

    const props = defineProps({
        member: { type: Object, required: true },
        groupRef: { type: Object, required: true }
    });

    const emit = defineEmits(['show-history']);

    const { t } = useI18n();
    const { showModerationReportDialog } = useModerationStore();
    const userId = computed(() => props.member.userId);
    const displayName = computed(() => props.member.user?.displayName ?? props.member.$displayName);
</script>
