<template>
    <div class="flex h-full min-h-0 flex-col overflow-hidden p-2 rounded-xl bg-(--profile-card)">
        <div class="shrink-0" style="display: flex; align-items: center; justify-content: space-between">
            <div style="display: flex; align-items: center">
                <Button
                    class="rounded-full"
                    variant="ghost"
                    size="icon-sm"
                    :disabled="userDialog.isGroupsLoading"
                    @click="getUserGroups(userDialog.id)">
                    <Spinner v-if="userDialog.isGroupsLoading" />
                    <RefreshCw v-else />
                </Button>
                <span class="ml-1.5 text-sm">{{
                    t('dialog.user.groups.total_count', { count: userDialog.userGroups.groups.length })
                }}</span>
                <template v-if="userDialogGroupEditMode">
                    <span class="text-[10px] ml-2">{{ t('dialog.user.groups.hold_shift') }}</span>
                </template>
            </div>
            <div style="display: flex; align-items: center">
                <Input
                    v-model="groupSearchQuery"
                    class="h-8 w-40 mr-2"
                    :placeholder="t('dialog.user.groups.search_placeholder')"
                    @click.stop />
                <span style="margin-right: 6px">{{ t('dialog.user.groups.sort_by') }}</span>
                <Select
                    :model-value="userDialogGroupSortingKey"
                    :disabled="userDialog.isGroupsLoading"
                    @update:modelValue="setUserDialogGroupSortingByKey">
                    <SelectTrigger size="sm" @click.stop>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem
                            v-for="(item, key) in userDialogGroupSortingOptions"
                            :key="String(key)"
                            :value="String(key)"
                            :disabled="
                                (item === userDialogGroupSortingOptions.inGame ||
                                    item === userDialogGroupSortingOptions.visibility) &&
                                userDialog.id !== currentUser.id
                            ">
                            {{ t(item.name) }}
                        </SelectItem>
                    </SelectContent>
                </Select>
                <label
                    v-if="!userDialogGroupEditMode && currentUser.id === userDialog.id"
                    class="inline-flex items-center gap-2 text-sm ml-2">
                    <Checkbox v-model="groupByVisibility" />
                    <span>{{ t('dialog.user.groups.group_by_visibility') }}</span>
                </label>
                <Button
                    variant="outline"
                    size="sm"
                    class="ml-2"
                    v-if="userDialogGroupEditMode"
                    @click="exitEditModeCurrentUserGroups">
                    {{ t('dialog.user.groups.exit_edit_mode') }}
                </Button>
                <Button
                    size="sm"
                    variant="outline"
                    v-else-if="currentUser.id === userDialog.id"
                    class="ml-2"
                    @click="editModeCurrentUserGroups">
                    {{ t('dialog.user.groups.edit_mode') }}
                </Button>
            </div>
        </div>
        <div class="min-h-0 flex-1 overflow-auto">
            <div style="margin-top: 8px">
                <template v-if="userDialogGroupEditMode">
                    <div
                        class="flex flex-wrap items-start"
                        style="margin-top: 8px; margin-bottom: 16px; max-height: unset">
                        <!-- Bulk actions dropdown (shown only in edit mode) -->
                        <Select :model-value="bulkGroupActionValue" @update:modelValue="handleBulkGroupAction">
                            <SelectTrigger size="sm" style="margin-right: 6px; margin-bottom: 6px" @click.stop>
                                <SelectValue :placeholder="t('dialog.group.actions.manage_selected')" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="visibility:visible">
                                    {{ t('dialog.group.actions.visibility_everyone') }}
                                </SelectItem>
                                <SelectItem value="visibility:friends">
                                    {{ t('dialog.group.actions.visibility_friends') }}
                                </SelectItem>
                                <SelectItem value="visibility:hidden">
                                    {{ t('dialog.group.actions.visibility_hidden') }}
                                </SelectItem>
                                <SelectItem value="leave">
                                    {{ t('dialog.user.groups.leave_group_tooltip') }}
                                </SelectItem>
                            </SelectContent>
                        </Select>

                        <!-- Select All button -->
                        <Button
                            size="sm"
                            variant="outline"
                            style="padding: 7px 16px; margin-bottom: 6px"
                            @click="selectAllGroups">
                            {{
                                userDialogGroupAllSelected
                                    ? t('dialog.group.actions.deselect_all')
                                    : t('dialog.group.actions.select_all')
                            }}
                        </Button>

                        <Button
                            v-if="!groupSearchActive && !isInGameSort"
                            size="sm"
                            variant="outline"
                            style="padding: 7px 16px; margin-bottom: 6px; margin-left: 6px"
                            @click="resetGroupOrder">
                            {{ t('dialog.user.groups.reset_order') }}
                        </Button>

                        <div
                            v-for="group in visibleEditGroups"
                            :key="group.id"
                            class="box-border flex items-center p-1.5 text-[13px] cursor-pointer w-full hover:rounded-[25px_5px_5px_25px]"
                            @click="showGroupDialog(group.id)">
                            <!-- Manual checkbox -->
                            <div
                                style="
                                    margin-left: 6px;
                                    margin-right: 6px;
                                    transform: scale(0.8);
                                    transform-origin: left center;
                                "
                                @click.stop>
                                <Checkbox
                                    :model-value="userDialogGroupEditSelectedGroupIds.includes(group.id)"
                                    @update:modelValue="() => toggleGroupSelection(group.id)" />
                            </div>

                            <template v-if="canMoveGroups">
                                <div style="margin-right: 3px; margin-left: 6px" @click.stop>
                                    <Button
                                        size="icon-sm"
                                        variant="outline"
                                        :ariaLabel="t('dialog.vrcx_updater.download')"
                                        style="
                                            display: flex;
                                            align-items: center;
                                            justify-content: center;
                                            padding: 7px;
                                            margin-left: 0;
                                        "
                                        @click="moveGroupTop(group.id)">
                                        <DownloadIcon class="size-3.5 shrink-0" style="transform: rotate(180deg)" />
                                    </Button>
                                    <Button
                                        size="icon-sm"
                                        variant="outline"
                                        :ariaLabel="t('dialog.vrcx_updater.download')"
                                        style="
                                            display: flex;
                                            align-items: center;
                                            justify-content: center;
                                            padding: 7px;
                                            margin-left: 0;
                                            margin-top: 4px;
                                        "
                                        @click="moveGroupBottom(group.id)">
                                        <DownloadIcon class="size-3.5 shrink-0" />
                                    </Button>
                                </div>
                                <div style="margin-right: 8px" @click.stop>
                                    <Button
                                        size="icon-sm"
                                        variant="outline"
                                        style="
                                            display: flex;
                                            align-items: center;
                                            justify-content: center;
                                            padding: 7px;
                                            margin-left: 0;
                                        "
                                        @click="moveGroupUp(group.id)">
                                        <ArrowUp class="size-3.5 shrink-0" />
                                    </Button>
                                    <Button
                                        size="icon-sm"
                                        variant="outline"
                                        style="
                                            display: flex;
                                            align-items: center;
                                            justify-content: center;
                                            padding: 7px;
                                            margin-left: 0;
                                            margin-top: 4px;
                                        "
                                        @click="moveGroupDown(group.id)">
                                        <ArrowDown class="size-3.5 shrink-0" />
                                    </Button>
                                </div>
                            </template>
                            <div class="relative inline-block flex-none size-9 mr-2.5">
                                <Avatar class="size-9">
                                    <AvatarImage :src="group.iconUrl" class="object-cover" />
                                    <AvatarFallback>
                                        <Users class="size-4 text-muted-foreground" />
                                    </AvatarFallback>
                                </Avatar>
                            </div>
                            <div class="flex-1 overflow-hidden">
                                <span class="block truncate font-medium leading-[18px]" v-text="group.name"></span>
                                <span class="block truncate text-xs">
                                    <TooltipWrapper
                                        v-if="group.isRepresenting"
                                        side="top"
                                        :content="t('dialog.group.members.representing')">
                                        <Tag style="margin-right: 6px" />
                                    </TooltipWrapper>
                                    <TooltipWrapper v-if="group.myMember?.visibility !== 'visible'" side="top">
                                        <template #content>
                                            <span
                                                >{{ t('dialog.group.members.visibility') }}
                                                {{ group.myMember.visibility }}</span
                                            >
                                        </template>
                                        <Eye style="margin-right: 6px" />
                                    </TooltipWrapper>
                                    <span>({{ group.memberCount }})</span>
                                </span>
                            </div>
                            <Select
                                v-if="group.myMember?.visibility"
                                :model-value="group.myMember.visibility"
                                :disabled="group.privacy !== 'default'"
                                @update:modelValue="(value) => setGroupVisibility(group.id, value)">
                                <SelectTrigger size="sm" @click.stop>
                                    <SelectValue
                                        :placeholder="
                                            group.myMember.visibility === 'visible'
                                                ? t('dialog.group.tags.visible')
                                                : group.myMember.visibility === 'friends'
                                                  ? t('dialog.group.tags.friends')
                                                  : group.myMember.visibility === 'hidden'
                                                    ? t('dialog.group.tags.hidden')
                                                    : group.myMember.visibility
                                        " />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="visible">
                                        {{ t('dialog.group.actions.visibility_everyone') }}
                                    </SelectItem>
                                    <SelectItem value="friends">
                                        {{ t('dialog.group.actions.visibility_friends') }}
                                    </SelectItem>
                                    <SelectItem value="hidden">
                                        {{ t('dialog.group.actions.visibility_hidden') }}
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                            <!--//- JSON is missing isSubscribedToAnnouncements, can't be implemented-->
                            <!-- <Button size="sm" variant="outline"
                            @click.stop="
                                setGroupSubscription(group.id, !group.myMember.isSubscribedToAnnouncements)
                            ">
                            <span v-if="group.myMember.isSubscribedToAnnouncements"
                                ><BellOff style="margin-left: 6px" />
                                {{ t('dialog.group.tags.subscribed') }}</span
                            >
                            <span v-else
                                ><Bell style="margin-left: 6px" />
                                {{ t('dialog.group.tags.unsubscribed') }}</span
                            >
                        </Button> -->
                            <TooltipWrapper
                                side="right"
                                :content="
                                    isSoleGroupOwner(group, currentUser.id)
                                        ? t('dialog.group.actions.delete')
                                        : t('dialog.user.groups.leave_group_tooltip')
                                ">
                                <Button
                                    class="rounded-full h-6 w-6"
                                    size="icon-sm"
                                    variant="outline"
                                    v-if="shiftHeld"
                                    style="margin-left: 6px"
                                    :ariaLabel="
                                        isSoleGroupOwner(group, currentUser.id)
                                            ? t('dialog.group.actions.delete')
                                            : t('dialog.user.groups.leave_group_tooltip')
                                    "
                                    @click.stop="leaveGroup(group.id)">
                                    <Trash2 v-if="isSoleGroupOwner(group, currentUser.id)" />
                                    <LogOut v-else />
                                </Button>
                                <Button
                                    class="rounded-full h-6 w-6 text-red-600"
                                    size="icon-sm"
                                    variant="outline"
                                    v-else
                                    style="margin-left: 6px"
                                    :ariaLabel="
                                        isSoleGroupOwner(group, currentUser.id)
                                            ? t('dialog.group.actions.delete')
                                            : t('dialog.user.groups.leave_group_tooltip')
                                    "
                                    @click.stop="leaveGroupPrompt(group.id)">
                                    <Trash2 v-if="isSoleGroupOwner(group, currentUser.id)" />
                                    <LogOut v-else />
                                </Button>
                            </TooltipWrapper>
                        </div>
                    </div>
                </template>
                <template v-else-if="groupSearchActive">
                    <div class="flex flex-wrap items-start" style="margin-top: 8px">
                        <UserDialogGroupCard
                            v-for="group in allFilteredGroups"
                            :key="group.id"
                            :group="group"
                            :can-manage="currentUser.id === userDialog.id" />
                    </div>
                </template>
                <template v-else>
                    <div class="flex justify-between align-bottom">
                        <span class="text-base font-bold"
                            >{{ t('dialog.user.groups.own_groups') }}
                            <span class="text-xs ml-1.5"
                                >{{ userDialog.userGroups.ownGroups.length }}/{{
                                    // @ts-ignore
                                    cachedConfig?.constants?.GROUPS?.MAX_OWNED
                                }}</span
                            ></span
                        >

                        <TooltipWrapper
                            v-if="currentUser.id === userDialog.id"
                            :content="createGroupTooltip"
                            side="top">
                            <span class="ml-2">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    :disabled="!canCreateGroup"
                                    @click="showCreateGroupDialog">
                                    <Plus />
                                    {{ t('dialog.group_edit.create') }}
                                </Button>
                            </span>
                        </TooltipWrapper>
                    </div>
                    <div class="flex flex-wrap items-start" style="margin-top: 8px; margin-bottom: 16px">
                        <UserDialogGroupCard
                            v-for="group in userDialog.userGroups.ownGroups"
                            :key="group.id"
                            :group="group"
                            :can-manage="currentUser.id === userDialog.id" />
                    </div>
                    <template v-if="userDialog.userGroups.mutualGroups.length > 0">
                        <span class="text-base font-bold">{{ t('dialog.user.groups.mutual_groups') }}</span>
                        <span class="text-xs ml-1.5">{{ userDialog.userGroups.mutualGroups.length }}</span>
                        <div class="flex flex-wrap items-start" style="margin-top: 8px; margin-bottom: 16px">
                            <UserDialogGroupCard
                                v-for="group in userDialog.userGroups.mutualGroups"
                                :key="group.id"
                                :group="group"
                                :can-manage="currentUser.id === userDialog.id" />
                        </div>
                    </template>
                    <template v-if="groupByVisibility && currentUser.id === userDialog.id">
                        <template v-for="section in visibilitySections" :key="section.label">
                            <span class="text-base font-bold">{{ t(section.label) }}</span>
                            <span class="text-xs ml-1.5">{{ section.groups.length }}</span>
                            <div class="flex flex-wrap items-start" style="margin-top: 8px; margin-bottom: 16px">
                                <UserDialogGroupCard
                                    v-for="group in section.groups"
                                    :key="group.id"
                                    :group="group"
                                    :can-manage="true" />
                            </div>
                        </template>
                    </template>
                    <template v-else-if="userDialog.userGroups.remainingGroups.length > 0">
                        <span class="text-base font-bold">{{ t('dialog.user.groups.groups') }}</span>
                        <span class="text-xs ml-1.5">
                            {{ userDialog.userGroups.remainingGroups.length }}
                            <template v-if="currentUser.id === userDialog.id">
                                /
                                <template v-if="isLocalUserVrcPlusSupporter">
                                    {{ cachedConfig?.constants?.GROUPS?.MAX_JOINED_PLUS }}
                                </template>
                                <template v-else>
                                    {{ cachedConfig?.constants?.GROUPS?.MAX_JOINED }}
                                </template>
                            </template>
                        </span>
                        <div class="flex flex-wrap items-start" style="margin-top: 8px; margin-bottom: 16px">
                            <UserDialogGroupCard
                                v-for="group in userDialog.userGroups.remainingGroups"
                                :key="group.id"
                                :group="group"
                                :can-manage="currentUser.id === userDialog.id" />
                        </div>
                    </template>
                </template>
            </div>
        </div>
    </div>
</template>

<script setup>
    import {
        ArrowDown,
        ArrowUp,
        DownloadIcon,
        Eye,
        LogOut,
        Plus,
        RefreshCw,
        Tag,
        ToolCase,
        Trash2,
        Users
    } from 'lucide-vue-next';
    import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { computed, nextTick, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Checkbox } from '@/components/ui/checkbox';
    import { Input } from '@/components/ui/input';
    import { Spinner } from '@/components/ui/spinner';
    import { storeToRefs } from 'pinia';
    import { toast } from 'vue-sonner';
    import { useI18n } from 'vue-i18n';

    import UserDialogGroupCard from './UserDialogGroupCard.vue';
    import { useAuthStore, useGroupStore, useModalStore, useUiStore, useUserStore } from '../../../stores';
    import {
        showGroupDialog,
        applyGroup,
        saveCurrentUserGroups,
        updateInGameGroupOrder,
        isSoleGroupOwner,
        leaveGroup,
        leaveGroupPrompt,
        setGroupVisibility,
        handleGroupList
    } from '../../../coordinators/groupCoordinator';
    import { compareByGroupVisibility, compareByMemberCount, compareByName } from '../../../shared/utils';
    import { groupRequest } from '../../../api';
    import { useOptionKeySelect } from '../../../composables/useOptionKeySelect';
    import { userDialogGroupSortingOptions } from '../../../shared/constants';
    import { moveGroupInOrder, normalizeGroupOrder } from '../../../shared/utils/groupOrder';

    const { t } = useI18n();

    const { userDialog, currentUser, isLocalUserVrcPlusSupporter } = storeToRefs(useUserStore());
    const groupStore = useGroupStore();
    const { currentUserGroups, inGameGroupOrder } = storeToRefs(groupStore);
    const { showCreateGroupDialog } = groupStore;
    const { cachedConfig } = storeToRefs(useAuthStore());
    const { shiftHeld } = storeToRefs(useUiStore());

    const userDialogGroupEditMode = ref(false);
    const userDialogGroupEditGroups = ref([]);
    const userDialogGroupAllSelected = ref(false);
    const userDialogGroupEditSelectedGroupIds = ref([]);

    const { selectedKey: userDialogGroupSortingKey, selectByKey: setUserDialogGroupSortingByKey } = useOptionKeySelect(
        userDialogGroupSortingOptions,
        () => userDialog.value.groupSorting,
        setUserDialogGroupSorting
    );

    const groupSearchQuery = ref('');
    const groupSearchActive = computed(() => groupSearchQuery.value.trim().length > 0);
    const maxOwnedGroups = computed(() => Number(cachedConfig.value?.constants?.GROUPS?.MAX_OWNED ?? 5));
    const isOwnedGroupLimitReached = computed(
        () => userDialog.value.userGroups.ownGroups.length >= maxOwnedGroups.value
    );
    const canCreateGroup = computed(
        () =>
            currentUser.value.id === userDialog.value.id &&
            !userDialog.value.isGroupsLoading &&
            isLocalUserVrcPlusSupporter.value &&
            !isOwnedGroupLimitReached.value
    );
    const createGroupTooltip = computed(() => {
        if (!isLocalUserVrcPlusSupporter.value) {
            return t('dialog.user.groups.create_requires_vrc_plus');
        }
        if (isOwnedGroupLimitReached.value) {
            return t('dialog.user.groups.create_limit_reached');
        }
    });
    const allFilteredGroups = computed(() => {
        const query = groupSearchQuery.value.trim().toLowerCase();
        if (!query) return [];
        return userDialog.value.userGroups.groups.filter((g) => (g.name || '').toLowerCase().includes(query));
    });

    const isInGameSort = computed(
        () => userDialog.value.groupSorting.value === userDialogGroupSortingOptions.inGame.value
    );
    const canMoveGroups = computed(() => !groupSearchActive.value && isInGameSort.value);
    const visibleEditGroups = computed(() => {
        const query = groupSearchQuery.value.trim().toLowerCase();
        return userDialogGroupEditGroups.value
            .filter((g) => (g.name || '').toLowerCase().includes(query))
            .sort(getGroupSortMethod());
    });

    const groupByVisibility = ref(false);
    const visibilitySections = computed(() =>
        [
            ['visible', 'dialog.group.actions.visibility_everyone'],
            ['friends', 'dialog.group.actions.visibility_friends'],
            ['hidden', 'dialog.group.actions.visibility_hidden']
        ]
            .map(([visibility, label]) => ({
                label,
                groups: userDialog.value.userGroups.remainingGroups.filter(
                    (g) => (g.memberVisibility || g.myMember?.visibility || 'visible') === visibility
                )
            }))
            .filter((section) => section.groups.length > 0)
    );

    watch(
        () => userDialog.value.id,
        () => {
            groupSearchQuery.value = '';
        }
    );

    // keep bulk actions limited to the groups the search shows
    watch(groupSearchQuery, () => {
        userDialogGroupEditSelectedGroupIds.value = [];
        userDialogGroupAllSelected.value = false;
    });

    /**
     * @param sortOrder
     */
    async function setUserDialogGroupSorting(sortOrder) {
        const D = userDialog.value;
        if (D.groupSorting.value === sortOrder.value) {
            return;
        }
        D.groupSorting = sortOrder;
        // edit mode sorts reactively; re-reading the registry here would drop the normalized order
        if (!userDialogGroupEditMode.value) {
            await sortCurrentUserGroups();
        }
    }

    /**
     * @param userId
     */
    async function getUserGroups(userId) {
        exitEditModeCurrentUserGroups();
        userDialog.value.isGroupsLoading = true;
        userDialog.value.userGroups = {
            groups: [],
            ownGroups: [],
            mutualGroups: [],
            remainingGroups: []
        };
        const args = await groupRequest.getGroups({ userId });
        handleGroupList(args);
        if (userId !== userDialog.value.id) {
            userDialog.value.isGroupsLoading = false;
            return;
        }
        if (userId === currentUser.value.id) {
            // update current user groups
            currentUserGroups.value.clear();
            args.json.forEach((group) => {
                const ref = applyGroup(group);
                if (!currentUserGroups.value.has(group.id)) {
                    currentUserGroups.value.set(group.id, ref);
                }
            });

            saveCurrentUserGroups();
        }
        userDialog.value.userGroups.groups = args.json;
        for (let i = 0; i < args.json.length; ++i) {
            const group = args.json[i];
            if (!group?.id) {
                console.error('getUserGroups, group ID is missing', group);
                continue;
            }
            if (group.ownerId === userId) {
                userDialog.value.userGroups.ownGroups.unshift(group);
            }
            if (userId === currentUser.value.id) {
                // skip mutual groups for current user
                if (group.ownerId !== userId) {
                    userDialog.value.userGroups.remainingGroups.unshift(group);
                }
                continue;
            }
            if (group.mutualGroup) {
                userDialog.value.userGroups.mutualGroups.unshift(group);
            }
            if (!group.mutualGroup && group.ownerId !== userId) {
                userDialog.value.userGroups.remainingGroups.unshift(group);
            }
        }
        if (userId === currentUser.value.id) {
            userDialog.value.groupSorting = userDialogGroupSortingOptions.inGame;
        } else if (
            userDialog.value.groupSorting.value === userDialogGroupSortingOptions.inGame.value ||
            userDialog.value.groupSorting.value === userDialogGroupSortingOptions.visibility.value
        ) {
            userDialog.value.groupSorting = userDialogGroupSortingOptions.alphabetical;
        }
        await sortCurrentUserGroups();
        userDialog.value.isGroupsLoading = false;
    }

    /**
     * @param a
     * @param b
     */
    function sortGroupsByInGame(a, b) {
        const aIndex = inGameGroupOrder.value.indexOf(a?.id);
        const bIndex = inGameGroupOrder.value.indexOf(b?.id);
        if (aIndex === -1 && bIndex === -1) {
            return 0;
        }
        if (aIndex === -1) {
            return 1;
        }
        if (bIndex === -1) {
            return -1;
        }
        return aIndex - bIndex;
    }

    /** @returns {(a: any, b: any) => number} */
    function getGroupSortMethod() {
        switch (userDialog.value.groupSorting.value) {
            case 'alphabetical':
                return compareByName;
            case 'members':
                return compareByMemberCount;
            case 'inGame':
                return sortGroupsByInGame;
            case 'visibility':
                return compareByGroupVisibility;
        }
        return () => 0;
    }

    async function sortCurrentUserGroups() {
        if (userDialog.value.groupSorting.value === userDialogGroupSortingOptions.inGame.value) {
            await updateInGameGroupOrder();
        }
        const sortMethod = getGroupSortMethod();
        userDialog.value.userGroups.ownGroups.sort(sortMethod);
        userDialog.value.userGroups.mutualGroups.sort(sortMethod);
        userDialog.value.userGroups.remainingGroups.sort(sortMethod);
    }

    async function exitEditModeCurrentUserGroups() {
        userDialogGroupEditMode.value = false;
        userDialogGroupEditGroups.value = [];
        userDialogGroupEditSelectedGroupIds.value = [];
        userDialogGroupAllSelected.value = false;
        await sortCurrentUserGroups();
    }

    async function editModeCurrentUserGroups() {
        await updateInGameGroupOrder();
        userDialogGroupEditGroups.value = Array.from(currentUserGroups.value.values());
        inGameGroupOrder.value = normalizeGroupOrder(
            inGameGroupOrder.value,
            userDialogGroupEditGroups.value.map((group) => group.id)
        );
        userDialog.value.groupSorting = userDialogGroupSortingOptions.inGame;
        userDialogGroupEditMode.value = true;
    }

    async function resetGroupOrder() {
        const { ok } = await useModalStore().confirm({
            description: t('dialog.user.groups.reset_order_confirm'),
            title: t('confirm.title')
        });
        if (!ok) return;
        inGameGroupOrder.value = visibleEditGroups.value.map((g) => g.id);
        await saveInGameGroupOrder();
        userDialog.value.groupSorting = userDialogGroupSortingOptions.inGame;
    }

    async function saveInGameGroupOrder() {
        try {
            await AppApi.SetVRChatRegistryKey(
                `VRC_GROUP_ORDER_${currentUser.value.id}`,
                JSON.stringify(inGameGroupOrder.value),
                3
            );
        } catch (err) {
            console.error(err);
            toast.error('Failed to save in-game group order');
        }
    }

    // Select all groups currently in the editable list by collecting their IDs
    function selectAllGroups() {
        const allSelected = userDialogGroupEditSelectedGroupIds.value.length === visibleEditGroups.value.length;

        // First update selection state
        userDialogGroupEditSelectedGroupIds.value = allSelected ? [] : visibleEditGroups.value.map((g) => g.id);
        userDialogGroupAllSelected.value = !allSelected;

        // Toggle editMode off and back on to force checkbox UI update
        userDialogGroupEditMode.value = false;
        nextTick(() => {
            userDialogGroupEditMode.value = true;
        });
    }

    const bulkGroupActionValue = ref('');

    /**
     * @param value
     */
    function handleBulkGroupAction(value) {
        bulkGroupActionValue.value = value;

        if (value === 'leave') {
            bulkLeaveGroups();
        } else if (typeof value === 'string' && value.startsWith('visibility:')) {
            const newVisibility = value.slice('visibility:'.length);
            bulkSetVisibility(newVisibility);
        }

        nextTick(() => {
            bulkGroupActionValue.value = '';
        });
    }

    // Apply the given visibility to all selected groups
    /**
     * @param newVisibility
     */
    async function bulkSetVisibility(newVisibility) {
        for (const groupId of userDialogGroupEditSelectedGroupIds.value) {
            setGroupVisibility(groupId, newVisibility);
        }
    }

    // Leave (remove user from) all selected groups
    function bulkLeaveGroups() {
        for (const groupId of userDialogGroupEditSelectedGroupIds.value) {
            leaveGroup(groupId);
        }
    }

    // Toggle individual group selection for bulk actions
    /**
     * @param groupId
     */
    function toggleGroupSelection(groupId) {
        const index = userDialogGroupEditSelectedGroupIds.value.indexOf(groupId);
        if (index === -1) {
            userDialogGroupEditSelectedGroupIds.value.push(groupId);
        } else {
            userDialogGroupEditSelectedGroupIds.value.splice(index, 1);
        }
    }

    /**
     * @param groupId
     */
    function moveGroupUp(groupId) {
        const index = inGameGroupOrder.value.indexOf(groupId);
        if (moveGroupInOrder(inGameGroupOrder.value, groupId, index - 1)) {
            saveInGameGroupOrder();
        }
    }

    /**
     * @param groupId
     */
    function moveGroupDown(groupId) {
        const index = inGameGroupOrder.value.indexOf(groupId);
        if (moveGroupInOrder(inGameGroupOrder.value, groupId, index + 1)) {
            saveInGameGroupOrder();
        }
    }

    /**
     * @param groupId
     */
    function moveGroupTop(groupId) {
        if (moveGroupInOrder(inGameGroupOrder.value, groupId, 0)) {
            saveInGameGroupOrder();
        }
    }

    /**
     * @param groupId
     */
    function moveGroupBottom(groupId) {
        if (moveGroupInOrder(inGameGroupOrder.value, groupId, inGameGroupOrder.value.length - 1)) {
            saveInGameGroupOrder();
        }
    }

    defineExpose({ getUserGroups });
</script>
