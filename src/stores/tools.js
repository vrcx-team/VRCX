import { defineStore } from 'pinia';
import { reactive, ref, toRefs } from 'vue';

const initialDialogState = () => ({
    groupCalendar: false,
    blockedGroups: false,
    groupInvites: false,
    groupModeration: false,
    noteExport: false,
    exportDiscordNames: false,
    exportFriendsList: false,
    exportAvatarsList: false,
    editInviteMessages: false,
    autoChangeStatus: false,
    moderationReports: false,
    purchaseHistory: false,
    setAvatarTags: false,
    infoPush: false
});

export const useToolsStore = defineStore('Tools', () => {
    const dialogs = reactive(initialDialogState());
    const setAvatarTagsAvatarId = ref('');

    function setDialogVisible(dialogKey, value) {
        if (!(dialogKey in dialogs)) {
            console.warn(`[toolsStore] Unknown dialog key "${dialogKey}" passed to setDialogVisible`);
            return;
        }
        dialogs[dialogKey] = value;
    }

    function openDialog(dialogKey) {
        setDialogVisible(dialogKey, true);
    }

    function closeDialog(dialogKey) {
        setDialogVisible(dialogKey, false);
    }

    function closeAllDialogs() {
        Object.keys(dialogs).forEach((dialogKey) => {
            dialogs[dialogKey] = false;
        });
        setAvatarTagsAvatarId.value = '';
    }

    function openSetAvatarTagsDialog(avatarId) {
        setAvatarTagsAvatarId.value = avatarId;
        openDialog('setAvatarTags');
    }

    function closeSetAvatarTagsDialog() {
        closeDialog('setAvatarTags');
        setAvatarTagsAvatarId.value = '';
    }

    return {
        ...toRefs(dialogs),
        setAvatarTagsAvatarId,
        setDialogVisible,
        openDialog,
        closeDialog,
        closeAllDialogs,
        openSetAvatarTagsDialog,
        closeSetAvatarTagsDialog
    };
});
