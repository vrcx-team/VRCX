<template>
    <div class="flex-1 min-h-0 min-w-0 flex flex-row">
        <DialogHeader class="sr-only">
            <DialogTitle>{{ groupDialog.ref?.name || groupDialog.id || t('dialog.group.info.header') }}</DialogTitle>
            <DialogDescription>
                {{ groupDialog.ref?.description || groupDialog.ref?.name || t('dialog.group.info.header') }}
            </DialogDescription>
        </DialogHeader>

        <!-- Summary card -->
        <div class="flex-none w-77 pr-4 overflow-y-auto">
            <div class="rounded-xl bg-(--profile-card) overflow-hidden flex flex-col">
                <!-- Banner with icon -->
                <div class="relative aspect-17/6">
                    <img
                        v-if="!bannerError && groupDialog.ref.bannerUrl"
                        :key="groupDialog.ref.bannerUrl"
                        class="absolute inset-0 block h-full w-full cursor-pointer object-cover"
                        :src="groupDialog.ref.bannerUrl"
                        @click="showFullscreenImageDialog(groupDialog.ref.bannerUrl)"
                        @error="bannerError = true"
                        loading="lazy" />
                    <div
                        class="absolute bottom-0 left-3 z-10 translate-y-1/2 overflow-hidden rounded-lg"
                        style="
                            width: 96px;
                            height: 96px;
                            filter: drop-shadow(0 0 1px rgb(0 0 0 / 0.95)) drop-shadow(0 0 4px rgb(0 0 0 / 0.75))
                                drop-shadow(0 2px 8px rgb(0 0 0 / 0.55));
                        ">
                        <Image
                            v-if="!groupDialog.ref.iconUrl || imageError"
                            class="w-full! h-full! object-cover text-muted-foreground bg-accent" />
                        <img
                            v-else
                            :key="groupDialog.ref.iconUrl"
                            class="w-full h-full object-cover cursor-pointer"
                            :src="groupDialog.ref.iconUrl"
                            @click.stop="showFullscreenImageDialog(groupDialog.ref.iconUrl)"
                            @error="imageError = true"
                            loading="lazy" />
                    </div>
                </div>

                <!-- Card content -->
                <div class="flex flex-col p-3 mt-10">
                    <!-- Name and buttons -->
                    <div class="flex w-full min-w-0 max-w-full items-start justify-between gap-2">
                        <div class="flex min-w-0 flex-1 flex-col">
                            <span
                                class="font-bold cursor-pointer block min-w-0"
                                @click="copyToClipboard(groupDialog.ref.name)">
                                <span class="flex min-w-0 items-center gap-1">
                                    <span v-if="groupDialog.ref.ownerId === currentUser.id" class="shrink-0">👑</span>
                                    <span class="truncate" :title="groupDialog.ref.name || groupDialog.id">{{
                                        groupDialog.ref.name || groupDialog.id
                                    }}</span>
                                </span>
                            </span>
                            <span
                                class="x-grey font-mono text-xs truncate block min-w-0 cursor-pointer"
                                @click="showUserDialog(groupDialog.ref.ownerId)"
                                v-text="groupDialog.ownerDisplayName || groupDialog.ref.ownerId"></span>
                        </div>
                        <div class="ml-2 flex shrink-0 items-center justify-end gap-2">
                            <template v-if="groupDialog.inGroup && groupDialog.ref?.myMember">
                                <TooltipWrapper
                                    v-if="groupDialog.ref.myMember?.isRepresenting"
                                    side="top"
                                    :content="t('dialog.group.actions.unrepresent_tooltip')">
                                    <Button
                                        class="rounded-lg"
                                        variant="secondary"
                                        size="icon"
                                        style="margin-left: 6px"
                                        :ariaLabel="t('dialog.group.actions.unrepresent_tooltip')"
                                        @click="clearGroupRepresentation(groupDialog.id)">
                                        <BookmarkCheck />
                                    </Button>
                                </TooltipWrapper>
                                <TooltipWrapper
                                    v-else
                                    side="top"
                                    :content="t('dialog.group.actions.represent_tooltip')">
                                    <span>
                                        <Button
                                            class="rounded-lg"
                                            variant="outline"
                                            size="icon"
                                            :ariaLabel="t('dialog.group.actions.represent_tooltip')"
                                            :disabled="groupDialog.ref.privacy === 'private'"
                                            @click="setGroupRepresentation(groupDialog.id)">
                                            <Bookmark />
                                        </Button>
                                    </span>
                                </TooltipWrapper>
                            </template>
                            <template v-else-if="groupDialog.ref.myMember?.membershipStatus === 'requested'">
                                <TooltipWrapper
                                    side="top"
                                    :content="t('dialog.group.actions.cancel_join_request_tooltip')">
                                    <span>
                                        <Button
                                            class="rounded-lg"
                                            variant="outline"
                                            size="icon"
                                            :ariaLabel="t('dialog.group.actions.cancel_join_request_tooltip')"
                                            @click="cancelGroupRequest(groupDialog.id)">
                                            <X />
                                        </Button>
                                    </span>
                                </TooltipWrapper>
                            </template>
                            <template v-else-if="groupDialog.ref.myMember?.membershipStatus === 'invited'">
                                <TooltipWrapper side="top" :content="t('dialog.group.actions.pending_request_tooltip')">
                                    <span>
                                        <Button
                                            class="rounded-lg"
                                            variant="outline"
                                            size="icon"
                                            :ariaLabel="t('dialog.group.actions.pending_request_tooltip')"
                                            @click="joinGroup(groupDialog.id)">
                                            <Check />
                                        </Button>
                                    </span>
                                </TooltipWrapper>
                            </template>
                            <template v-else>
                                <TooltipWrapper
                                    v-if="groupDialog.ref.joinState === 'request'"
                                    side="top"
                                    :content="t('dialog.group.actions.request_join_tooltip')">
                                    <Button
                                        class="rounded-lg"
                                        variant="outline"
                                        size="icon"
                                        :ariaLabel="t('dialog.group.actions.request_join_tooltip')"
                                        @click="joinGroup(groupDialog.id)">
                                        <MessageSquare />
                                    </Button>
                                </TooltipWrapper>
                                <TooltipWrapper
                                    v-if="groupDialog.ref.joinState === 'invite'"
                                    side="top"
                                    :content="t('dialog.group.actions.invite_required_tooltip')">
                                    <span>
                                        <Button
                                            class="rounded-lg"
                                            variant="outline"
                                            size="icon"
                                            :ariaLabel="t('dialog.group.actions.invite_required_tooltip')"
                                            disabled>
                                            <MessageSquare />
                                        </Button>
                                    </span>
                                </TooltipWrapper>
                                <TooltipWrapper
                                    v-if="groupDialog.ref.joinState === 'open'"
                                    side="top"
                                    :content="t('dialog.group.actions.join_group_tooltip')">
                                    <Button
                                        class="rounded-lg"
                                        variant="outline"
                                        size="icon"
                                        :ariaLabel="t('dialog.group.actions.join_group_tooltip')"
                                        @click="joinGroup(groupDialog.id)">
                                        <Check />
                                    </Button>
                                </TooltipWrapper>
                            </template>
                            <DropdownMenu>
                                <DropdownMenuTrigger as-child>
                                    <Button
                                        class="rounded-lg"
                                        :variant="
                                            groupDialog.ref.membershipStatus === 'userblocked'
                                                ? 'destructive'
                                                : 'outline'
                                        "
                                        size="icon"
                                        :ariaLabel="t('nav_tooltip.manage')">
                                        <MoreHorizontal />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent>
                                    <DropdownMenuItem @click="groupDialogCommand('Refresh')">
                                        <RefreshCw class="size-4" />
                                        {{ t('dialog.group.actions.refresh') }}
                                    </DropdownMenuItem>
                                    <DropdownMenuSub>
                                        <DropdownMenuSubTrigger @click="groupDialogCommand('Share')">
                                            <Share2 class="size-4 mr-2" />
                                            <span>{{ t('dialog.group.actions.share') }}</span>
                                        </DropdownMenuSubTrigger>
                                        <DropdownMenuSubContent side="right" class="w-56">
                                            <DropdownMenuItem @click="groupDialogCommand('Share')">
                                                <Copy class="size-4" />
                                                {{ t('dialog.user.info.copy_url') }}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem @click="groupDialogCommand('Copy Group Name')">
                                                <Copy class="size-4" />
                                                {{ t('dialog.world.info.copy_name') }}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem @click="groupDialogCommand('Copy Group ID')">
                                                <Copy class="size-4" />
                                                {{ t('dialog.user.info.copy_id') }}
                                            </DropdownMenuItem>
                                        </DropdownMenuSubContent>
                                    </DropdownMenuSub>
                                    <DropdownMenuItem
                                        v-if="
                                            groupDialog.inGroup &&
                                            !hasGroupPermission(groupDialog.ref, 'group-roles-manage')
                                        "
                                        @click="groupDialogCommand('Manage Roles')">
                                        <ShieldCheck class="size-4" />
                                        {{ t('dialog.group.actions.view_roles') }}
                                    </DropdownMenuItem>

                                    <template v-if="hasGroupModerationPermission(groupDialog.ref)">
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            v-if="hasGroupPermission(groupDialog.ref, 'group-data-manage')"
                                            @click="showEditGroupDialog(groupDialog.ref)">
                                            <Pencil class="size-4" />
                                            {{ t('dialog.group_edit.edit_header') }}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            :disabled="!hasGroupModerationPermission(groupDialog.ref)"
                                            @click="groupDialogCommand('Moderation Tools')">
                                            <Settings class="size-4" />
                                            {{ t('dialog.group.actions.moderation_tools') }}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            v-if="hasGroupPermission(groupDialog.ref, 'group-roles-manage')"
                                            @click="groupDialogCommand('Manage Roles')">
                                            <ShieldCheck class="size-4" />
                                            {{ t('dialog.group.actions.manage_roles') }}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            v-if="hasGroupPermission(groupDialog.ref, 'group-invites-manage')"
                                            @click="groupDialogCommand('Invite To Group')">
                                            <MessageSquare class="size-4" />
                                            {{ t('dialog.group.actions.invite_to_group') }}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            v-if="hasGroupPermission(groupDialog.ref, 'group-announcement-manage')"
                                            @click="groupDialogCommand('Create Post')">
                                            <Ticket class="size-4" />
                                            {{ t('dialog.group.actions.create_post') }}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            v-if="hasGroupPermission(groupDialog.ref, 'group-calendar-manage')"
                                            @click="showCreateGroupEventDialog(groupDialog.ref)">
                                            <CalendarPlus class="size-4" />
                                            {{ t('dialog.group.actions.create_event') }}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            v-if="groupDialog.ref.ownerId === currentUser.id"
                                            @click="groupDialogCommand('Transfer Group')">
                                            <ArrowRightLeft class="size-4" />
                                            {{ t('dialog.group.actions.transfer') }}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            v-if="
                                                groupDialog.ref.ownerId === currentUser.id &&
                                                groupDialog.ref.transferTargetId
                                            "
                                            @click="groupDialogCommand('Cancel Group Transfer')">
                                            <X class="size-4" />
                                            {{ t('dialog.group.actions.cancel_transfer') }}
                                        </DropdownMenuItem>
                                    </template>

                                    <template v-if="groupDialog.inGroup">
                                        <template v-if="groupDialog.ref.myMember">
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem
                                                v-if="groupDialog.ref.myMember.isSubscribedToAnnouncements"
                                                @click="groupDialogCommand('Unsubscribe To Announcements')">
                                                <BellOff class="size-4" />
                                                {{ t('dialog.group.actions.unsubscribe') }}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                v-else
                                                @click="groupDialogCommand('Subscribe To Announcements')">
                                                <Bell class="size-4" />
                                                {{ t('dialog.group.actions.subscribe') }}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                v-if="
                                                    groupDialog.ref.myMember.isSubscribedToEventAnnouncements ||
                                                    typeof groupDialog.ref.myMember.isSubscribedToEventAnnouncements ===
                                                        'undefined'
                                                "
                                                @click="groupDialogCommand('Unsubscribe To Event Announcements')">
                                                <MessageCircleOff class="size-4" />
                                                {{ t('dialog.group.actions.unsubscribe_event') }}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                v-else
                                                @click="groupDialogCommand('Subscribe To Event Announcements')">
                                                <MessageCircle class="size-4" />
                                                {{ t('dialog.group.actions.subscribe_event') }}
                                            </DropdownMenuItem>
                                            <template
                                                v-if="
                                                    groupDialog.ref.myMember && groupDialog.ref.privacy === 'default'
                                                ">
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem @click="groupDialogCommand('Visibility Everyone')">
                                                    <Eye class="size-4" />
                                                    <Check
                                                        v-if="groupDialog.ref.myMember.visibility === 'visible'"
                                                        class="size-4" />
                                                    {{ t('dialog.group.actions.visibility_everyone') }}
                                                </DropdownMenuItem>
                                                <DropdownMenuItem @click="groupDialogCommand('Visibility Friends')">
                                                    <Eye class="size-4" />
                                                    <Check
                                                        v-if="groupDialog.ref.myMember.visibility === 'friends'"
                                                        class="size-4" />
                                                    {{ t('dialog.group.actions.visibility_friends') }}
                                                </DropdownMenuItem>
                                                <DropdownMenuItem @click="groupDialogCommand('Visibility Hidden')">
                                                    <Eye class="size-4" />
                                                    <Check
                                                        v-if="groupDialog.ref.myMember.visibility === 'hidden'"
                                                        class="size-4" />
                                                    {{ t('dialog.group.actions.visibility_hidden') }}
                                                </DropdownMenuItem>
                                            </template>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem @click="groupDialogCommand('Previous Instances')">
                                                <LineChart class="size-4" />
                                                {{ t('dialog.world.actions.show_previous_instances') }}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                variant="destructive"
                                                @click="groupDialogCommand('Leave Group')">
                                                <Trash2 class="size-4" />
                                                {{
                                                    isSoleGroupOwner(groupDialog.ref, currentUser.id)
                                                        ? t('dialog.group.actions.delete')
                                                        : t('dialog.group.actions.leave')
                                                }}
                                            </DropdownMenuItem>
                                        </template>
                                    </template>
                                    <template v-else>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem @click="groupDialogCommand('Previous Instances')">
                                            <LineChart class="size-4" />
                                            {{ t('dialog.world.actions.show_previous_instances') }}
                                        </DropdownMenuItem>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            v-if="groupDialog.ref.membershipStatus === 'userblocked'"
                                            variant="destructive"
                                            @click="groupDialogCommand('Unblock Group')">
                                            <CheckCircle class="size-4" />
                                            {{ t('dialog.group.actions.unblock') }}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem v-else @click="groupDialogCommand('Block Group')">
                                            <XCircle class="size-4" />
                                            {{ t('dialog.group.actions.block') }}
                                        </DropdownMenuItem>
                                    </template>
                                    <DropdownMenuItem
                                        v-if="groupDialog.ref.ownerId !== currentUser.id"
                                        @click="groupDialogCommand('Report Group')">
                                        <Flag class="size-4" />
                                        {{ t('dialog.group.actions.report_group') }}
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>

                    <div class="flex flex-col gap-1 mt-2">
                        <!-- Languages -->
                        <div
                            v-if="groupDialog.ref.$languages && groupDialog.ref.$languages.length"
                            class="flex flex-wrap gap-1">
                            <Badge
                                v-for="item in groupDialog.ref.$languages"
                                :key="item.key"
                                variant="outline"
                                class="h-5 px-1.5 inline-flex items-center gap-1 text-[11px] leading-none">
                                <span
                                    class="flags inline-block shrink-0 self-center"
                                    :class="languageClass(item.key)"></span>
                                <span class="inline-flex items-center leading-none"
                                    >{{ item.value }} ({{ item.key }})</span
                                >
                            </Badge>
                        </div>

                        <!-- Tags -->
                        <div class="flex flex-wrap gap-1">
                            <Badge v-if="groupDialog.ref.isVerified" variant="outline">
                                {{ t('dialog.group.tags.verified') }}
                            </Badge>
                            <Badge v-if="groupDialog.ref.privacy === 'private'" variant="outline">
                                {{ t('dialog.group.tags.private') }}
                            </Badge>
                            <Badge v-if="groupDialog.ref.privacy === 'default'" variant="outline">
                                {{ t('dialog.group.tags.public') }}
                            </Badge>
                            <Badge v-if="groupDialog.ref.joinState === 'open'" variant="outline">
                                {{ t('dialog.group.tags.open') }}
                            </Badge>
                            <Badge v-else-if="groupDialog.ref.joinState === 'request'" variant="outline">
                                {{ t('dialog.group.tags.request') }}
                            </Badge>
                            <Badge v-else-if="groupDialog.ref.joinState === 'invite'" variant="outline">
                                {{ t('dialog.group.tags.invite') }}
                            </Badge>
                            <Badge v-else-if="groupDialog.ref.joinState === 'closed'" variant="outline">
                                {{ t('dialog.group.tags.closed') }}
                            </Badge>
                            <Badge v-if="groupDialog.inGroup" variant="outline">
                                {{ t('dialog.group.tags.joined') }}
                            </Badge>
                            <Badge v-if="groupDialog.ref.myMember?.bannedAt" variant="outline">
                                {{ t('dialog.group.tags.banned') }}
                            </Badge>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Stats card -->
            <div class="rounded-xl bg-(--profile-card) p-3 mt-2.5">
                <div
                    class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2 pb-2 border-b border-border">
                    {{ t('dialog.group.info.header') }}
                </div>
                <div class="flex flex-col gap-1.5">
                    <div class="flex justify-between items-start gap-2 text-xs">
                        <span class="text-muted-foreground shrink-0">{{ t('dialog.group.info.short_code') }}</span>
                        <span class="text-right text-muted-foreground">
                            {{ groupDialog.ref.shortCode }}.{{ groupDialog.ref.discriminator }}
                        </span>
                    </div>
                    <div class="flex justify-between items-start gap-2 text-xs">
                        <span class="text-muted-foreground shrink-0">{{ t('dialog.group.info.members') }}</span>
                        <span class="text-right text-muted-foreground">
                            {{ groupDialog.ref.memberCount }}
                        </span>
                    </div>
                    <div class="flex justify-between items-start gap-2 text-xs">
                        <span class="text-muted-foreground shrink-0">{{ t('dialog.group.info.online_members') }}</span>
                        <span class="text-right text-muted-foreground">
                            {{ groupDialog.ref.onlineMemberCount }}
                        </span>
                    </div>
                    <TooltipWrapper
                        side="right"
                        :content="formatDateFilter(groupDialog.ref.createdAt, 'long')"
                        :disabled="!groupDialog.ref.createdAt">
                        <div class="flex justify-between items-start gap-2 text-xs">
                            <span class="text-muted-foreground shrink-0">{{ t('dialog.group.info.created') }}</span>
                            <span class="text-right text-muted-foreground">{{
                                timeAgo(groupDialog.ref.createdAt)
                            }}</span>
                        </div>
                    </TooltipWrapper>
                    <div v-if="groupDialog.ref.links?.length" class="flex justify-between items-start gap-2 text-xs">
                        <span class="text-muted-foreground shrink-0">{{ t('dialog.group.info.links') }}</span>
                        <div class="flex gap-1">
                            <template v-for="(link, index) in groupDialog.ref.links" :key="index">
                                <TooltipWrapper v-if="link">
                                    <template #content>
                                        <span v-text="link" />
                                    </template>
                                    <img
                                        :src="getFaviconUrl(link)"
                                        style="width: 16px; height: 16px; vertical-align: middle; cursor: pointer"
                                        @click.stop="openExternalLink(link)"
                                        loading="lazy" />
                                </TooltipWrapper>
                            </template>
                        </div>
                    </div>
                    <div class="flex justify-between items-center gap-2 text-xs">
                        <span class="text-muted-foreground">{{ t('dialog.group.info.id') }}</span>
                        <Button
                            class="-mr-1.5 h-5 gap-1 px-1.5 text-xs font-normal text-muted-foreground has-[>svg]:px-1.5"
                            size="sm"
                            variant="ghost"
                            @click="copyToClipboard(groupDialog.id)">
                            <Copy class="size-3" />
                            {{ t('dialog.group.info.copy_id') }}
                        </Button>
                    </div>
                </div>
            </div>

            <div class="rounded-xl bg-(--profile-card) p-3 mt-2.5">
                <div class="flex items-center justify-between mb-2 pb-2 border-b border-muted-foreground/20">
                    <span
                        class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                        {{ t('dialog.user.info.vrcx_info') }}
                        <TooltipWrapper side="right" :content="t('dialog.user.info.vrcx_info_tooltip')">
                            <Info class="h-3 w-3 shrink-0" />
                        </TooltipWrapper>
                    </span>
                </div>
                <div class="flex flex-col gap-1.5">
                    <TooltipWrapper
                        side="right"
                        :content="formatDateFilter(groupDialog.lastVisit, 'long')"
                        :disabled="!groupDialog.lastVisit">
                        <div class="flex justify-between items-start gap-2 text-xs">
                            <span class="text-muted-foreground shrink-0">{{
                                t('dialog.group.info.last_visited')
                            }}</span>
                            <span class="text-right text-muted-foreground">{{ timeAgo(groupDialog.lastVisit) }}</span>
                        </div>
                    </TooltipWrapper>
                    <TooltipWrapper side="right" :content="t('dialog.user.info.open_previous_instance')">
                        <div
                            class="flex justify-between items-start gap-2 text-xs cursor-pointer hover:text-foreground"
                            @click="showPreviousInstancesListDialog(groupDialog.ref)">
                            <span class="text-muted-foreground shrink-0">{{ t('dialog.user.info.join_count') }}</span>
                            <span class="text-right text-muted-foreground">{{ groupDialog.joinCount || '—' }}</span>
                        </div>
                    </TooltipWrapper>
                </div>
            </div>

            <div
                v-if="groupDialog.ref.membershipStatus === 'member' && groupDialog.ref.myMember"
                class="rounded-xl bg-(--profile-card) p-3 mt-2.5">
                <div
                    class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2 pb-2 border-b border-border">
                    {{ t('dialog.group.info.member_info') }}
                </div>
                <div class="flex flex-col gap-1.5">
                    <div class="flex justify-between items-start gap-2 text-xs">
                        <span class="text-muted-foreground shrink-0">{{ t('dialog.group.info.visibility') }}</span>
                        <span class="text-right text-muted-foreground">
                            <template v-if="groupDialog.ref.myMember.visibility === 'visible'">
                                {{ t('dialog.group.tags.everyone') }}
                            </template>
                            <template v-else-if="groupDialog.ref.myMember.visibility === 'friends'">
                                {{ t('dialog.group.tags.friends') }}
                            </template>
                            <template v-else-if="groupDialog.ref.myMember.visibility === 'hidden'">
                                {{ t('dialog.group.tags.hidden') }}
                            </template>
                        </span>
                    </div>
                    <TooltipWrapper
                        side="right"
                        :content="formatDateFilter(groupDialog.ref.myMember.joinedAt, 'long')"
                        @click="showPreviousInstancesListDialog(groupDialog.ref)">
                        <div class="flex justify-between items-start gap-2 text-xs cursor-pointer">
                            <span class="text-muted-foreground shrink-0">{{ t('dialog.group.info.joined_at') }}</span>
                            <span class="text-right text-muted-foreground">{{
                                timeAgo(groupDialog.ref.myMember.joinedAt)
                            }}</span>
                        </div>
                    </TooltipWrapper>
                    <div class="flex justify-between items-start gap-2 text-xs">
                        <span class="text-muted-foreground shrink-0">{{ t('dialog.group.info.roles') }}</span>
                        <span v-if="groupDialog.memberRoles.length === 0" class="text-right text-muted-foreground"
                            >—</span
                        >
                        <span v-else class="text-right text-muted-foreground">
                            <template v-for="(role, rIndex) in groupDialog.memberRoles" :key="rIndex">
                                <TooltipWrapper side="right">
                                    <template #content>
                                        <span>{{ t('dialog.group.info.role') }} {{ role.name }}</span>
                                        <br />
                                        <span
                                            >{{ t('dialog.group.info.role_description') }} {{ role.description }}</span
                                        >
                                        <br />
                                        <span v-if="role.updatedAt">
                                            {{ t('dialog.group.info.role_updated_at') }}
                                            {{ formatDateFilter(role.updatedAt, 'long') }}
                                        </span>
                                        <span v-else>
                                            {{ t('dialog.group.info.role_created_at') }}
                                            {{ formatDateFilter(role.createdAt, 'long') }}
                                        </span>
                                        <br />
                                        <span>{{ t('dialog.group.info.role_permissions') }}</span>
                                        <br />
                                        <template v-for="(permission, pIndex) in role.permissions" :key="pIndex">
                                            <span>{{ permission }}</span>
                                            <br />
                                        </template>
                                    </template>
                                    <span
                                        >{{ role.name
                                        }}{{ rIndex < groupDialog.memberRoles.length - 1 ? ', ' : '' }}</span
                                    >
                                </TooltipWrapper>
                            </template>
                        </span>
                    </div>
                </div>
            </div>
        </div>

        <!-- Right side Tabs -->
        <div class="flex-1 min-w-0 flex flex-col min-h-0 pl-4">
            <TabsUnderline
                v-model="groupDialog.activeTab"
                :background="true"
                :items="groupDialogTabs"
                :unmount-on-hide="false"
                fill
                @update:modelValue="groupDialogTabClick">
                <template #Info>
                    <GroupDialogInfoTab
                        :show-group-post-edit-dialog="showGroupPostEditDialog"
                        :confirm-delete-group-post="confirmDeleteGroupPost" />
                </template>
                <template #Posts>
                    <GroupDialogPostsTab
                        :show-group-post-edit-dialog="showGroupPostEditDialog"
                        :confirm-delete-group-post="confirmDeleteGroupPost" />
                </template>
                <template #Members>
                    <GroupDialogMembersTab ref="membersTabRef" />
                </template>
                <template #Photos>
                    <GroupDialogPhotosTab ref="photosTabRef" />
                </template>
                <template #Store>
                    <GroupDialogStoreTab ref="storeTabRef" />
                </template>
                <template #JSON>
                    <DialogJsonTab
                        class="rounded-xl bg-(--profile-card) p-2"
                        :tree-data="treeData"
                        :tree-data-key="treeData?.group?.id"
                        :dialog-id="groupDialog.id"
                        :dialog-ref="groupDialog.ref"
                        @refresh="refreshGroupDialogTreeData()" />
                </template>
            </TabsUnderline>
        </div>
        <GroupPostEditDialog :dialog-data="groupPostEditDialog" :selected-gallery-file="selectedGalleryFile" />
        <GroupTransferDialog :dialog-data="groupTransferDialog" @close="groupTransferDialog.visible = false" />
    </div>
</template>

<script setup>
    import {
        Bell,
        BellOff,
        CalendarPlus,
        ArrowRightLeft,
        MessageCircle,
        MessageCircleOff,
        Bookmark,
        BookmarkCheck,
        Check,
        CheckCircle,
        Copy,
        Eye,
        Flag,
        Info,
        Image,
        LineChart,
        MessageSquare,
        MoreHorizontal,
        Pencil,
        RefreshCw,
        Settings,
        Share2,
        ShieldCheck,
        Ticket,
        Trash2,
        X,
        XCircle
    } from 'lucide-vue-next';
    import { computed, reactive, ref, watch } from 'vue';
    import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
    import { Button } from '@/components/ui/button';
    import { TabsUnderline } from '@/components/ui/tabs';
    import { storeToRefs } from 'pinia';
    import { toast } from 'vue-sonner';
    import { useI18n } from 'vue-i18n';

    import {
        DropdownMenu,
        DropdownMenuContent,
        DropdownMenuItem,
        DropdownMenuSeparator,
        DropdownMenuSub,
        DropdownMenuSubContent,
        DropdownMenuSubTrigger,
        DropdownMenuTrigger
    } from '../../ui/dropdown-menu';
    import {
        copyToClipboard,
        formatDateFilter,
        getFaviconUrl,
        hasGroupModerationPermission,
        hasGroupPermission,
        languageClass,
        openExternalLink,
        removeFromArray,
        timeAgo,
        timeToText
    } from '../../../shared/utils';
    import {
        useGalleryStore,
        useGroupStore,
        useInstanceStore,
        useModalStore,
        useModerationStore,
        useUserStore
    } from '../../../stores';
    import {
        getGroupDialogGroup,
        isSoleGroupOwner,
        showGroupDialog,
        leaveGroupPrompt,
        setGroupVisibility,
        setGroupSubscription,
        setGroupEventAnnouncements,
        getGroupDialogCalendar
    } from '../../../coordinators/groupCoordinator';
    import { groupRequest, queryRequest } from '../../../api';
    import { queryKeys, refetchActiveEntityQuery } from '../../../queries';
    import { Badge } from '../../ui/badge';
    import { formatJsonVars } from '../../../shared/utils/base/ui';

    import DialogJsonTab from '../DialogJsonTab.vue';
    import GroupDialogInfoTab from './GroupDialogInfoTab.vue';
    import { useGroupDialogCommands } from './useGroupDialogCommands';
    import GroupDialogMembersTab from './GroupDialogMembersTab.vue';
    import GroupDialogPhotosTab from './GroupDialogPhotosTab.vue';
    import GroupDialogPostsTab from './GroupDialogPostsTab.vue';
    import GroupDialogStoreTab from './GroupDialogStoreTab.vue';
    import GroupPostEditDialog from './GroupPostEditDialog.vue';
    import GroupTransferDialog from './GroupTransferDialog.vue';
    import { showUserDialog } from '../../../coordinators/userCoordinator';
    import { showGroupMemberModerationDialog, showGroupRolesDialog } from '../../../coordinators/groupCoordinator';

    const { t } = useI18n();
    const groupDialogTabs = computed(() => [
        { value: 'Info', label: t('dialog.group.info.header') },
        { value: 'Posts', label: t('dialog.group.posts.header') },
        { value: 'Members', label: t('dialog.group.members.header') },
        { value: 'Photos', label: t('dialog.group.gallery.header') },
        ...(groupDialog.value.ref.storeId ? [{ value: 'Store', label: t('dialog.group.store.header') }] : []),
        { value: 'JSON', label: t('dialog.group.json.header') }
    ]);

    const modalStore = useModalStore();

    const { currentUser } = storeToRefs(useUserStore());
    const { groupDialog, inviteGroupDialog } = storeToRefs(useGroupStore());
    const { showCreateGroupEventDialog, showEditGroupDialog, updateGroupPostSearch } = useGroupStore();
    const { groupEventRevision } = storeToRefs(useGroupStore());

    const { showFullscreenImageDialog } = useGalleryStore();
    const { showModerationReportDialog } = useModerationStore();
    const instanceStore = useInstanceStore();

    function showPreviousInstancesListDialog(groupRef) {
        instanceStore.showPreviousInstancesListDialog('group', groupRef);
    }

    const { groupDialogCommand } = useGroupDialogCommands(groupDialog, {
        t,
        toast,
        modalStore,
        currentUser,
        showGroupDialog,
        leaveGroupPrompt,
        setGroupVisibility,
        setGroupSubscription,
        setGroupEventAnnouncements,
        showPreviousInstancesListDialog,
        showGroupMemberModerationDialog,
        showGroupRolesDialog,
        showInviteGroupDialog: (groupId, userId) => {
            if (groupId) {
                inviteGroupDialog.value.groupId = groupId;
            }
            if (userId) {
                inviteGroupDialog.value.userId = userId;
            }
            inviteGroupDialog.value.visible = true;
        },
        showGroupTransferDialog,
        showGroupPostEditDialog,
        showModerationReportDialog,
        groupRequest
    });
    const groupTransferDialog = reactive({
        visible: false,
        groupId: '',
        groupName: '',
        ownerId: ''
    });

    const groupDialogTabCurrentName = ref('0');
    /** @type {import('vue').Ref<any>} */
    const treeData = ref({});
    const imageError = ref(false);
    const bannerError = ref(false);

    watch(
        () => [groupDialog.value.id, groupDialog.value.ref.iconUrl, groupDialog.value.ref.bannerUrl],
        () => {
            imageError.value = false;
            bannerError.value = false;
        }
    );
    const membersTabRef = ref(null);
    const photosTabRef = ref(null);
    const storeTabRef = ref(null);

    const selectedGalleryFile = ref({
        selectedFileId: '',
        selectedImageUrl: ''
    });
    const groupPostEditDialog = reactive({
        visible: false,
        groupRef: {},
        title: '',
        text: '',
        sendNotification: true,
        visibility: 'group',
        roleIds: [],
        postId: '',
        groupId: ''
    });

    watch(
        () => groupDialog.value.isGetGroupDialogGroupLoading,
        (val) => {
            if (val) {
                loadLastActiveTab();
            }
        }
    );

    watch(groupEventRevision, () => {
        if (groupDialog.value.visible) {
            void getGroupDialogCalendar(groupDialog.value.id);
        }
    });

    function setGroupRepresentation(groupId) {
        handleGroupRepresentationChange(groupId, true);
    }

    function clearGroupRepresentation(groupId) {
        handleGroupRepresentationChange(groupId, false);
    }

    function handleGroupRepresentationChange(groupId, isSet) {
        groupRequest
            .setGroupRepresentation(groupId, {
                isRepresenting: isSet
            })
            .then((args) => {
                if (groupDialog.value.visible && groupDialog.value.id === args.groupId) {
                    updateGroupDialogData({
                        ...groupDialog.value,
                        ref: { ...groupDialog.value.ref, isRepresenting: args.params.isRepresenting }
                    });
                }
                refetchActiveEntityQuery(queryKeys.representedGroup(currentUser.value.id));
            });
    }

    function cancelGroupRequest(id) {
        groupRequest
            .cancelGroupRequest({
                groupId: id
            })
            .then(() => {
                if (groupDialog.value.visible && groupDialog.value.id === id) {
                    getGroupDialogGroup(id);
                }
            });
    }

    function confirmDeleteGroupPost(post) {
        modalStore
            .confirm({
                description: t('confirm.delete_post'),
                title: t('confirm.title'),
                destructive: true
            })
            .then(({ ok }) => {
                if (!ok) return;
                groupRequest
                    .deleteGroupPost({
                        groupId: post.groupId,
                        postId: post.id
                    })
                    .then((args) => {
                        const D = groupDialog.value;
                        if (D.id !== args.params.groupId) {
                            return;
                        }

                        const postId = args.params.postId;
                        for (const item of D.posts) {
                            if (item.id === postId) {
                                removeFromArray(D.posts, item);
                                break;
                            }
                        }
                        if (postId === D.announcement.id) {
                            if (D.posts.length > 0) {
                                D.announcement = D.posts[0];
                            } else {
                                D.announcement = {};
                            }
                        }
                        updateGroupPostSearch();
                    });
            })
            .catch(() => {});
    }

    function joinGroup(id) {
        if (!id) {
            return null;
        }
        return groupRequest
            .joinGroup({
                groupId: id
            })
            .then((args) => {
                if (groupDialog.value.visible && groupDialog.value.id === id) {
                    updateGroupDialogData({
                        ...groupDialog.value,
                        inGroup: args.json.membershipStatus === 'member'
                    });
                    getGroupDialogGroup(id);
                }
                if (args.json.membershipStatus === 'member') {
                    toast.success(t('message.group.joined'));
                } else if (args.json.membershipStatus === 'requested') {
                    toast.success(t('message.group.join_request_sent'));
                }
                return args;
            });
    }

    function handleGroupDialogTab(tabName) {
        groupDialog.value.lastActiveTab = tabName;
        if (tabName === 'Members') {
            membersTabRef.value?.getGroupDialogGroupMembers();
        } else if (tabName === 'Photos') {
            photosTabRef.value?.getGroupGalleries();
        } else if (tabName === 'Store') {
            storeTabRef.value?.getGroupListings();
        } else if (tabName === 'JSON') {
            refreshGroupDialogTreeData();
        }
    }

    function loadLastActiveTab() {
        if (groupDialog.value.lastActiveTab === 'Store' && !groupDialog.value.ref.storeId) {
            groupDialog.value.activeTab = 'Info';
            groupDialogTabCurrentName.value = 'Info';
            groupDialog.value.lastActiveTab = 'Info';
        }
        handleGroupDialogTab(groupDialog.value.lastActiveTab);
    }

    function groupDialogTabClick(tabName) {
        if (tabName === groupDialogTabCurrentName.value) {
            if (tabName === 'JSON') {
                refreshGroupDialogTreeData();
            }
            return;
        }
        handleGroupDialogTab(tabName);
        groupDialogTabCurrentName.value = tabName;
    }

    function showGroupPostEditDialog(groupId, post) {
        const D = groupPostEditDialog;
        D.sendNotification = true;
        D.groupRef = {};
        D.title = '';
        D.text = '';
        D.visibility = 'group';
        D.roleIds = [];
        D.postId = '';
        D.groupId = groupId;
        selectedGalleryFile.value = {
            selectedFileId: '',
            selectedImageUrl: ''
        };

        if (post) {
            D.title = post.title;
            D.text = post.text;
            D.visibility = post.visibility;
            D.roleIds = post.roleIds;
            D.postId = post.id;
            selectedGalleryFile.value = {
                selectedFileId: post.imageId,
                selectedImageUrl: post.imageUrl
            };
        }
        queryRequest.fetch('group.dialog', { groupId }).then((args) => {
            D.groupRef = args.ref;
        });
        D.visible = true;
    }

    function showGroupTransferDialog(groupId, groupName, ownerId) {
        groupTransferDialog.groupId = groupId;
        groupTransferDialog.groupName = groupName;
        groupTransferDialog.ownerId = ownerId;
        groupTransferDialog.visible = true;
    }

    function refreshGroupDialogTreeData() {
        const D = groupDialog.value;
        treeData.value = {
            group: formatJsonVars(D.ref),
            posts: D.posts,
            instances: D.instances,
            members: D.members,
            galleries: D.galleries,
            calendar: D.calendar
        };
    }

    function updateGroupDialogData(obj) {
        groupDialog.value = {
            ...groupDialog.value,
            ...obj
        };
    }
</script>
