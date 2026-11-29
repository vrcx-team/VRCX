<template>
    <GroupCalendarDialog :visible="groupCalendar" @close="closeDialog('groupCalendar')" />
    <BlockedGroupsDialog :isBlockedGroupsDialogVisible="blockedGroups" @close="closeDialog('blockedGroups')" />
    <GroupInvitesDialog :isGroupInvitesDialogVisible="groupInvites" @close="closeDialog('groupInvites')" />
    <GroupModerationDialog :visible="groupModeration" @close="closeDialog('groupModeration')" />
    <NoteExportDialog :isNoteExportDialogVisible="noteExport" @close="closeDialog('noteExport')" />
    <ExportDiscordNamesDialog v-model:discordNamesDialogVisible="exportDiscordNames" :friends="friends" />
    <ExportFriendsListDialog v-model:isExportFriendsListDialogVisible="exportFriendsList" :friends="friends" />
    <ExportAvatarsListDialog v-model:isExportAvatarsListDialogVisible="exportAvatarsList" />
    <EditInviteMessageDialog
        v-model:isEditInviteMessagesDialogVisible="editInviteMessages"
        @close="closeDialog('editInviteMessages')" />
    <RegistryBackupDialog />
    <AutoChangeStatusDialog
        :isAutoChangeStatusDialogVisible="autoChangeStatus"
        @close="closeDialog('autoChangeStatus')" />
    <ModerationReportsDialog
        :isModerationReportsDialogVisible="moderationReports"
        @close="closeDialog('moderationReports')" />
    <PurchaseHistoryDialog :isPurchaseHistoryDialogVisible="purchaseHistory" @close="closeDialog('purchaseHistory')" />
    <InfoPushDialog :isInfoPushDialogVisible="infoPush" @close="closeDialog('infoPush')" />
    <SetAvatarTagsDialog
        :setAvatarTagsDialog="{ visible: setAvatarTags, avatarId: setAvatarTagsAvatarId }"
        @update:setAvatarTagsDialog="closeSetAvatarTagsDialog" />
</template>

<script setup>
    import { storeToRefs } from 'pinia';

    import { useFriendStore, useToolsStore } from '../../../stores';

    import AutoChangeStatusDialog from '../dialogs/AutoChangeStatusDialog.vue';
    import RegistryBackupDialog from '../dialogs/RegistryBackupDialog.vue';

    import BlockedGroupsDialog from '../dialogs/BlockedGroupsDialog.vue';
    import EditInviteMessageDialog from '../dialogs/EditInviteMessagesDialog.vue';
    import ExportAvatarsListDialog from '../dialogs/ExportAvatarsListDialog.vue';
    import ExportDiscordNamesDialog from '../dialogs/ExportDiscordNamesDialog.vue';
    import ExportFriendsListDialog from '../dialogs/ExportFriendsListDialog.vue';
    import GroupCalendarDialog from '../dialogs/GroupCalendarDialog.vue';
    import GroupInvitesDialog from '../dialogs/GroupInvitesDialog.vue';
    import GroupModerationDialog from '../dialogs/GroupModerationDialog.vue';
    import InfoPushDialog from '../dialogs/InfoPushDialog.vue';
    import ModerationReportsDialog from '../dialogs/ModerationReportsDialog.vue';
    import PurchaseHistoryDialog from '../dialogs/PurchaseHistoryDialog.vue';
    import NoteExportDialog from '../dialogs/NoteExportDialog.vue';
    import SetAvatarTagsDialog from '../../../components/dialogs/AvatarDialog/SetAvatarTagsDialog.vue';

    const { friends } = storeToRefs(useFriendStore());
    const toolsStore = useToolsStore();
    const {
        autoChangeStatus,
        blockedGroups,
        editInviteMessages,
        exportAvatarsList,
        exportDiscordNames,
        exportFriendsList,
        groupCalendar,
        groupInvites,
        groupModeration,
        infoPush,
        moderationReports,
        purchaseHistory,
        noteExport,
        setAvatarTags,
        setAvatarTagsAvatarId
    } = storeToRefs(toolsStore);

    const { closeDialog, closeSetAvatarTagsDialog } = toolsStore;
</script>
