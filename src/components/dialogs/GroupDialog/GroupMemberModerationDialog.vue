<template>
    <div class="flex-1 min-h-0 flex flex-col">
        <DialogHeader class="sr-only">
            <DialogTitle>{{ t('dialog.group_member_moderation.header') }}</DialogTitle>
        </DialogHeader>

        <div class="flex flex-1 min-h-0 gap-4">
            <div class="flex flex-1 min-w-0 min-h-0 flex-col">
                <div class="flex items-baseline gap-2 mb-1">
                    <h3 class="m-0 truncate">{{ groupMemberModeration.groupRef.name }}</h3>
                    <span class="text-sm text-muted-foreground shrink-0">
                        {{ groupMemberModeration.groupRef.memberCount }}
                        {{ t('dialog.group_member_moderation.members') }}
                    </span>
                </div>
                <TabsUnderline
                    v-model="groupMemberModeration.activeTab"
                    @update:modelValue="tabClick"
                    default-value="members"
                    fill
                    class="flex-1"
                    :items="groupModerationTabs"
                    :unmount-on-hide="false">
                    <template #members>
                        <GroupModerationMembersTab
                            :loading="isGroupMembersLoading"
                            :load-all-active="isLoadingAllGroupMembers"
                            :table-data="tables.members"
                            :group-ref="groupMemberModeration.groupRef"
                            :member-sort-order="memberSortOrder"
                            :member-filter="memberFilter"
                            :member-search="memberSearch"
                            :sorting-options="groupDialogSortingOptions"
                            :filter-options="groupDialogFilterOptions"
                            :page-sizes="pageSizes"
                            :column-context="membersColumnContext"
                            :handle-page-change="(val) => (tables.members.pageIndex = Math.max(0, val - 1))"
                            @refresh="loadAllGroupMembers()"
                            @stop="stopLoadAllGroupMembers"
                            @update:member-search="memberSearch = $event"
                            @search="groupMembersSearch"
                            @sort-change="setGroupMemberSortOrder"
                            @filter-change="setGroupMemberFilter"
                            @select-all="selectAll"
                            @show-history="handleShowHistory" />
                    </template>

                    <template #bans>
                        <GroupModerationBansTab
                            :loading="isGroupMembersLoading"
                            :table-data="tables.bans"
                            :group-ref="groupMemberModeration.groupRef"
                            :page-sizes="pageSizes"
                            :column-context="bansColumnContext"
                            :handle-page-change="(val) => (tables.bans.pageIndex = Math.max(0, val - 1))"
                            @refresh="getAllGroupBans(groupMemberModeration.id)"
                            @select-all="selectAll"
                            @export="isGroupBansExportDialogVisible = true"
                            @import="isGroupBansImportDialogVisible = true"
                            @show-history="handleShowHistory" />
                    </template>

                    <template #invites>
                        <GroupModerationInvitesTab
                            :loading="isGroupMembersLoading"
                            :invites-table="tables.invites"
                            :join-requests-table="tables.joinRequests"
                            :blocked-table="tables.blocked"
                            :group-ref="groupMemberModeration.groupRef"
                            :progress-current="progressCurrent"
                            :page-sizes="pageSizes"
                            :column-context="invitesColumnContext"
                            :handle-page-change="(val) => (tables.invites.pageIndex = Math.max(0, val - 1))"
                            @refresh="getAllGroupInvitesAndJoinRequests(groupMemberModeration.id)"
                            @select-all="selectAll"
                            @delete-sent-invite="handleDeleteSentInvite"
                            @accept-invite-request="handleAcceptInviteRequest"
                            @reject-invite-request="handleRejectInviteRequest"
                            @block-join-request="handleBlockJoinRequest"
                            @delete-blocked-request="handleDeleteBlockedRequest"
                            @show-history="handleShowHistory" />
                    </template>

                    <template #logs>
                        <GroupModerationLogsTab
                            :loading="isGroupMembersLoading"
                            :table-data="tables.logs"
                            :audit-log-types="groupMemberModeration.auditLogTypes"
                            :page-sizes="pageSizes"
                            :column-context="logsColumnContext"
                            :handle-page-change="(val) => (tables.logs.pageIndex = Math.max(0, val - 1))"
                            @refresh="getAllGroupLogs(groupMemberModeration.id)"
                            @export="isGroupLogsExportDialogVisible = true" />
                    </template>
                </TabsUnderline>
            </div>

            <aside class="flex w-80 shrink-0 min-h-0 flex-col border-l pl-4">
                <GroupModerationBulkActions
                    :select-user-id="selectUserId"
                    :selected-users-array="groupMemberModeration.selectedUsersArray"
                    :selected-roles="selectedRoles"
                    :note="note"
                    :progress-current="progressCurrent"
                    :progress-total="progressTotal"
                    :group-ref="groupMemberModeration.groupRef"
                    @update:select-user-id="selectUserId = $event"
                    @update:note="note = $event"
                    @update:selected-roles="selectedRoles = $event"
                    @select-user="handleSelectUser"
                    @clear-all="clearAllSelected"
                    @delete-user="deleteSelectedUser"
                    @add-roles="handleAddRoles"
                    @remove-roles="handleRemoveRoles"
                    @save-note="handleSaveNote"
                    @kick="handleKick"
                    @ban="handleBan"
                    @unban="handleUnban"
                    @cancel-progress="progressTotal = 0" />
            </aside>
        </div>

        <group-member-moderation-export-dialog
            v-model:isGroupLogsExportDialogVisible="isGroupLogsExportDialogVisible"
            :group-logs-moderation-table="tables.logs" />

        <group-member-moderation-ban-export-dialog
            v-model:isGroupBansExportDialogVisible="isGroupBansExportDialogVisible"
            :group-bans-moderation-table="tables.bans" />

        <group-member-moderation-ban-import-dialog
            v-model:isGroupBansImportDialogVisible="isGroupBansImportDialogVisible"
            :group-id="groupMemberModeration.id"
            @imported="getAllGroupBans(groupMemberModeration.id)" />
    </div>
</template>

<script setup>
    import { DialogHeader, DialogTitle } from '@/components/ui/dialog';
    import { computed, ref, watch } from 'vue';
    import { TabsUnderline } from '@/components/ui/tabs';
    import { storeToRefs } from 'pinia';
    import { useI18n } from 'vue-i18n';

    import { useAppearanceSettingsStore, useGalleryStore, useGroupStore, useUserStore } from '../../../stores';
    import {
        applyGroupMember,
        handleGroupMember,
        handleGroupMemberProps
    } from '../../../coordinators/groupCoordinator';
    import { hasGroupPermission } from '../../../shared/utils';
    import { useUserDisplay } from '../../../composables/useUserDisplay';
    import { groupDialogFilterOptions, groupDialogSortingOptions } from '../../../shared/constants';
    import { groupRequest } from '../../../api';
    import { AUDIT_LOG_MAX_DAYS, resolveRoleNames } from './groupModerationUtils';
    import { useGroupBatchOperations } from './useGroupBatchOperations';
    import { useGroupModerationData } from './useGroupModerationData';
    import { useGroupModerationSelection } from './useGroupModerationSelection';

    import dayjs from 'dayjs';
    import GroupMemberModerationBanExportDialog from './GroupMemberModerationBanExportDialog.vue';
    import GroupMemberModerationBanImportDialog from './GroupMemberModerationBanImportDialog.vue';
    import GroupMemberModerationExportDialog from './GroupMemberModerationExportDialog.vue';
    import GroupModerationBansTab from './GroupModerationBansTab.vue';
    import GroupModerationBulkActions from './GroupModerationBulkActions.vue';
    import GroupModerationInvitesTab from './GroupModerationInvitesTab.vue';
    import GroupModerationLogsTab from './GroupModerationLogsTab.vue';
    import GroupModerationMembersTab from './GroupModerationMembersTab.vue';
    import { showUserDialog } from '../../../coordinators/userCoordinator';

    // ── Stores ───────────────────────────────────────────────────
    const { userImage, userImageFull } = useUserDisplay();
    const appearanceSettingsStore = useAppearanceSettingsStore();
    const { randomUserColours } = storeToRefs(appearanceSettingsStore);

    const { currentUser } = storeToRefs(useUserStore());
    const { groupDialog, groupMemberModeration } = storeToRefs(useGroupStore());
    const { showFullscreenImageDialog } = useGalleryStore();
    const { t } = useI18n();

    // ── Tab definitions ──────────────────────────────────────────
    const groupModerationTabs = computed(() => [
        { value: 'members', label: t('dialog.group_member_moderation.members') },
        {
            value: 'bans',
            label: t('dialog.group_member_moderation.bans'),
            disabled: !hasGroupPermission(groupMemberModeration.value?.groupRef, 'group-bans-manage')
        },
        {
            value: 'invites',
            label: t('dialog.group_member_moderation.invites'),
            disabled: !hasGroupPermission(groupMemberModeration.value?.groupRef, 'group-invites-manage')
        },
        {
            value: 'logs',
            label: t('dialog.group_member_moderation.logs'),
            disabled: !hasGroupPermission(groupMemberModeration.value?.groupRef, 'group-audit-view')
        }
    ]);

    const pageSizes = computed(() => appearanceSettingsStore.tablePageSizes);

    // ── Table data ───────────────────────────────────────────────
    const tables = groupMemberModeration.value.tables;

    // ── Selection ────────────────────────────────────────────────
    const { setSelectedUsers, deselectedUsers, onSelectionChange, deleteSelectedUser, clearAllSelected, selectAll } =
        useGroupModerationSelection(groupMemberModeration.value);

    // ── Column contexts ──────────────────────────────────────────
    const rolesText = (roleIds) => resolveRoleNames(roleIds, groupMemberModeration.value?.groupRef?.roles ?? []);

    const membersColumnContext = computed(() => ({
        randomUserColours,
        rolesText,
        userImage,
        userImageFull,
        onShowFullscreenImage: showFullscreenImageDialog,
        onShowUser: showUserDialog,
        onSelectionChange
    }));

    const bansColumnContext = computed(() => ({
        randomUserColours,
        rolesText,
        userImage,
        userImageFull,
        onShowFullscreenImage: showFullscreenImageDialog,
        onShowUser: showUserDialog,
        onSelectionChange
    }));

    const invitesColumnContext = computed(() => ({
        randomUserColours,
        userImage,
        userImageFull,
        onShowFullscreenImage: showFullscreenImageDialog,
        onShowUser: showUserDialog,
        onSelectionChange
    }));

    const logsColumnContext = computed(() => ({
        onShowUser: showUserDialog
    }));

    // ── Data fetching ────────────────────────────────────────────
    const {
        isGroupMembersLoading,
        isLoadingAllGroupMembers,
        memberFilter,
        memberSortOrder,
        memberSearch,
        loadAllGroupMembers,
        stopLoadAllGroupMembers,
        setGroupMemberSortOrder,
        setGroupMemberFilter,
        groupMembersSearch,
        selectGroupMemberUserId,
        addGroupMemberToSelection,
        getAllGroupBans,
        getAllGroupLogs,
        getAllGroupInvitesAndJoinRequests
    } = useGroupModerationData({
        groupMemberModeration,
        currentUser,
        applyGroupMember,
        handleGroupMember,
        tables,
        selection: { selectedUsers: groupMemberModeration.value.selectedUsers, setSelectedUsers },
        groupRequest
    });

    // ── Batch operations ─────────────────────────────────────────
    /**
     * @param args
     */
    function handleGroupMemberRoleChange(args) {
        if (groupDialog.value.id === args.params.groupId) {
            groupDialog.value.members.forEach((member) => {
                if (member.userId === args.params.userId) {
                    member.roleIds = args.json;
                    return true;
                }
            });
        }
    }

    const {
        progressCurrent,
        progressTotal,
        groupMembersBan,
        groupMembersUnban,
        groupMembersKick,
        groupMembersSaveNote,
        groupMembersRemoveRoles,
        groupMembersAddRoles,
        groupMembersDeleteSentInvite,
        groupMembersAcceptInviteRequest,
        groupMembersRejectInviteRequest,
        groupMembersBlockJoinRequest,
        groupMembersDeleteBlockedRequest
    } = useGroupBatchOperations({
        currentUser,
        groupMemberModeration,
        deselectedUsers,
        groupRequest,
        handleGroupMemberRoleChange,
        handleGroupMemberProps
    });

    // ── Local state ──────────────────────────────────────────────
    const selectUserId = ref('');
    const selectedRoles = ref([]);
    const note = ref('');
    const isGroupLogsExportDialogVisible = ref(false);
    const isGroupBansExportDialogVisible = ref(false);
    const isGroupBansImportDialogVisible = ref(false);

    // ── Event handlers ───────────────────────────────────────────
    function handleBan() {
        groupMembersBan({ onComplete: () => getAllGroupBans(groupMemberModeration.value.id) });
    }
    function handleUnban() {
        groupMembersUnban({ onComplete: () => getAllGroupBans(groupMemberModeration.value.id) });
    }
    function handleKick() {
        groupMembersKick({ onComplete: () => loadAllGroupMembers({ restart: true }) });
    }
    function handleSaveNote() {
        groupMembersSaveNote(note.value);
    }
    function handleAddRoles() {
        groupMembersAddRoles(selectedRoles.value);
    }
    function handleRemoveRoles() {
        groupMembersRemoveRoles(selectedRoles.value);
    }
    function handleDeleteSentInvite() {
        groupMembersDeleteSentInvite({
            onComplete: () => getAllGroupInvitesAndJoinRequests(groupMemberModeration.value.id)
        });
    }
    function handleAcceptInviteRequest() {
        groupMembersAcceptInviteRequest({
            onComplete: () => getAllGroupInvitesAndJoinRequests(groupMemberModeration.value.id)
        });
    }
    function handleRejectInviteRequest() {
        groupMembersRejectInviteRequest({
            onComplete: () => getAllGroupInvitesAndJoinRequests(groupMemberModeration.value.id)
        });
    }
    function handleBlockJoinRequest() {
        groupMembersBlockJoinRequest({
            onComplete: () => getAllGroupInvitesAndJoinRequests(groupMemberModeration.value.id)
        });
    }
    function handleDeleteBlockedRequest() {
        groupMembersDeleteBlockedRequest({
            onComplete: () => getAllGroupInvitesAndJoinRequests(groupMemberModeration.value.id)
        });
    }
    async function handleSelectUser() {
        await selectGroupMemberUserId(selectUserId.value);
        selectUserId.value = '';
    }

    /**
     * @param {string} userId
     * @param {string} displayName
     */
    function handleShowHistory(userId, displayName) {
        groupMemberModeration.value.activeTab = 'logs';
        tables.logs.targetIds = [userId];
        tables.logs.targetDisplayName = displayName;
        tables.logs.actorIds = [];
        tables.logs.actorDisplayName = '';
        tables.logs.startDate = dayjs().subtract(AUDIT_LOG_MAX_DAYS, 'day').startOf('day').toISOString();
        tables.logs.endDate = dayjs().endOf('day').toISOString();
        getAllGroupLogs(groupMemberModeration.value.id);
    }

    function tabClick(newTab) {
        groupMemberModeration.value.activeTab = newTab;
    }

    // ── Dialog open watcher ──────────────────────────────────────
    watch(
        () => groupMemberModeration.value.visible,
        (newVal) => {
            if (newVal) {
                if (groupMemberModeration.value.openWithUserId) {
                    addGroupMemberToSelection(groupMemberModeration.value.openWithUserId);
                }
            }
        },
        { immediate: true }
    );

    // The coordinator switches to invites when groupRef arrives, so load then rather than on open.
    watch(
        () => groupMemberModeration.value.groupRef,
        () => {
            const D = groupMemberModeration.value;
            if (D.loadInvitesOnOpen && D.activeTab === 'invites') {
                D.loadInvitesOnOpen = false;
                getAllGroupInvitesAndJoinRequests(D.id);
            }
            // groupRef is {} until the fetch resolves; wait for the real ref so permissions are known.
            if (D.openWithHistoryUser && D.groupRef.id) {
                if (hasGroupPermission(D.groupRef, 'group-audit-view')) {
                    handleShowHistory(D.openWithHistoryUser.id, D.openWithHistoryUser.displayName);
                }
                D.openWithHistoryUser = null;
            }
        },
        { immediate: true }
    );
</script>
