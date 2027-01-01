<template>
    <!-- Instances -->
    <div v-if="groupDialog.instances.length" class="rounded-xl bg-(--profile-card) p-3 mb-2.5">
        <div class="flex justify-between items-start mb-2 pb-2 border-b border-border">
            <div class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                {{ t('dialog.world.instances.header') }}
            </div>
        </div>
        <div v-for="room in groupDialog.instances" :key="room.tag" class="py-1 first:pt-0 last:pb-0">
            <div class="flex items-center gap-2">
                <Location
                    :location="room.tag"
                    exclude-group-name
                    exclude-closed-warning
                    class="min-w-0 flex-1 text-sm text-muted-foreground" />
                <InstanceInfo
                    class="shrink-0 flex-row-reverse text-sm"
                    :location="room.tag"
                    :instance="room.ref"
                    :friendcount="room.friendCount" />
                <InstanceActionBar
                    :location="room.tag"
                    :instance="room.ref"
                    refresh-tooltip="Refresh player count"
                    :on-refresh="() => refreshInstancePlayerCount(room.tag)" />
            </div>
            <InstanceUserList class="mt-0.5 max-h-37.5 overflow-auto" :users="room.users" />
        </div>
    </div>

    <!-- Info cards -->
    <div class="flex flex-col gap-2.5">
        <!-- Description card -->
        <div class="rounded-xl bg-(--profile-card) p-3">
            <div
                class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2 pb-2 border-b border-border">
                {{ t('dialog.group.info.description') }}
            </div>
            <pre class="text-xs font-[inherit]" style="white-space: pre-wrap; max-height: 210px; overflow-y: auto">{{
                groupDialog.ref.description || '—'
            }}</pre>
        </div>

        <!-- Memo card -->
        <div class="text-xs rounded-xl bg-(--profile-card) p-3">
            <div
                class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2 pb-2 border-b border-border">
                {{ t('dialog.group.info.memo') }}
            </div>
            <InputGroupTextareaField
                v-model="groupDialog.memo"
                class="text-xs"
                :rows="1"
                :autosize="true"
                :placeholder="t('dialog.group.info.memo_placeholder')"
                input-class="resize-none min-h-0"
                @change="saveGroupMemo(groupDialog.id, groupDialog.memo)" />
        </div>

        <!-- Announcement card -->
        <div class="rounded-xl bg-(--profile-card) p-3">
            <div class="flex items-center justify-between mb-2 pb-2 border-b border-border">
                <span class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    {{ t('dialog.group.info.announcement') }}
                </span>
                <div
                    v-if="
                        groupDialog.announcement.id && hasGroupPermission(groupDialog.ref, 'group-announcement-manage')
                    "
                    class="flex gap-1">
                    <Button
                        class="h-5 w-5 text-muted-foreground"
                        size="icon-sm"
                        variant="ghost"
                        @click="showGroupPostEditDialog(groupDialog.id, groupDialog.announcement)">
                        <Pencil class="h-3 w-3" />
                    </Button>
                    <Button
                        class="h-5 w-5 text-muted-foreground"
                        size="icon-sm"
                        variant="ghost"
                        @click="confirmDeleteGroupPost(groupDialog.announcement)">
                        <Trash2 class="h-3 w-3" />
                    </Button>
                </div>
            </div>
            <div v-if="groupDialog.announcement.id">
                <div v-if="groupDialog.announcement.title" class="text-xs font-medium mb-1">
                    {{ groupDialog.announcement.title }}
                </div>
                <div v-if="groupDialog.announcement.imageUrl" class="mb-2">
                    <img
                        v-if="!announcementPhotoError"
                        :src="groupDialog.announcement.imageUrl"
                        class="cursor-pointer rounded-md object-cover"
                        style="width: 60px; height: 60px"
                        @click="showFullscreenImageDialog(groupDialog.announcement.imageUrl)"
                        @error="announcementPhotoError = true"
                        loading="lazy" />
                    <div
                        v-else
                        class="flex items-center justify-center bg-muted rounded-md"
                        style="width: 60px; height: 60px">
                        <Image class="size-5 text-muted-foreground" />
                    </div>
                </div>
                <pre class="text-xs font-[inherit]" style="white-space: pre-wrap">{{
                    groupDialog.announcement.text
                }}</pre>
                <div class="flex flex-row justify-end gap-2 mt-2 text-xs text-muted-foreground">
                    <TooltipWrapper v-if="groupDialog.announcement.roleIds?.length" side="top">
                        <template #content>
                            <span>{{ t('dialog.group.posts.visibility') }}</span>
                            <br />
                            <template v-for="roleId in groupDialog.announcement.roleIds" :key="roleId">
                                <template v-for="role in groupDialog.ref.roles" :key="roleId + role.id">
                                    <span v-if="role.id === roleId" v-text="role.name" />
                                </template>
                                <span
                                    v-if="
                                        groupDialog.announcement.roleIds.indexOf(roleId) <
                                        groupDialog.announcement.roleIds.length - 1
                                    ">
                                    ,&nbsp;
                                </span>
                            </template>
                        </template>
                        <Eye class="h-3 w-3" />
                    </TooltipWrapper>
                    <DisplayName :userid="groupDialog.announcement.authorId" />
                    <span v-if="groupDialog.announcement.editorId">
                        ({{ t('dialog.group.posts.edited_by') }}
                        <DisplayName :userid="groupDialog.announcement.editorId" />)
                    </span>
                    <TooltipWrapper side="bottom">
                        <template #content>
                            <span>
                                {{ t('dialog.group.posts.created_at') }}
                                {{ formatDateFilter(groupDialog.announcement.createdAt, 'long') }}
                            </span>
                            <template v-if="groupDialog.announcement.updatedAt !== groupDialog.announcement.createdAt">
                                <br />
                                <span>
                                    {{ t('dialog.group.posts.edited_at') }}
                                    {{ formatDateFilter(groupDialog.announcement.updatedAt, 'long') }}
                                </span>
                            </template>
                        </template>
                        <Timer :epoch="Date.parse(groupDialog.announcement.updatedAt)" />
                    </TooltipWrapper>
                </div>
            </div>
            <pre v-else class="text-xs font-[inherit] text-muted-foreground">—</pre>
        </div>

        <!-- Upcoming Events card -->
        <div
            v-if="upcomingCalenderEvents.length || groupDialog.calendarNextCursor"
            class="rounded-xl bg-(--profile-card) p-3">
            <div
                class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2 pb-2 border-b border-border">
                {{ t('dialog.group.info.upcoming_events') }}
            </div>
            <div
                v-if="upcomingCalenderEvents.length || groupDialog.calendarNextCursor"
                class="flex flex-wrap gap-4 overflow-y-auto overflow-x-hidden max-h-[360px] py-2.5 pr-2.5">
                <GroupCalendarEventCard
                    v-for="value in upcomingCalenderEvents"
                    :key="value.id"
                    :event="value"
                    :is-following="value.userInterest?.isFollowing"
                    @update-following-calendar-data="updateFollowingCalendarData"
                    mode="grid"
                    card-class="group-dialog-grid-card" />
                <Button
                    v-if="groupDialog.calendarNextCursor"
                    class="w-full"
                    size="sm"
                    variant="outline"
                    :disabled="groupDialog.isCalendarLoadingMore"
                    @click="loadMoreGroupDialogCalendar(groupDialog.id)">
                    <Spinner v-if="groupDialog.isCalendarLoadingMore" />
                    {{ t('dialog.group.info.load_more_events') }}
                </Button>
            </div>
            <span v-else class="text-xs text-muted-foreground">—</span>
        </div>

        <!-- Past Events card -->
        <div v-if="pastCalenderEvents.length" class="rounded-xl bg-(--profile-card) p-3">
            <div
                class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2 pb-2 border-b border-border">
                {{ t('dialog.group.info.past_events') }}
            </div>
            <div
                v-if="pastCalenderEvents.length"
                class="flex flex-wrap gap-4 overflow-y-auto overflow-x-hidden max-h-[230px] py-2.5 pr-2.5">
                <GroupCalendarEventCard
                    v-for="value in pastCalenderEvents"
                    :key="value.id"
                    :event="value"
                    :is-following="value.userInterest?.isFollowing"
                    @update-following-calendar-data="updateFollowingCalendarData"
                    mode="grid"
                    card-class="group-dialog-grid-card" />
            </div>
            <span v-else class="text-xs text-muted-foreground">—</span>
        </div>

        <!-- Rules card -->
        <div class="rounded-xl bg-(--profile-card) p-3">
            <div
                class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2 pb-2 border-b border-border">
                {{ t('dialog.group.info.rules') }}
            </div>
            <pre class="text-xs font-[inherit]" style="white-space: pre-wrap; max-height: 210px; overflow-y: auto">{{
                groupDialog.ref.rules || '—'
            }}</pre>
        </div>
    </div>
</template>

<script setup>
    import { Eye, Image, Pencil, Trash2 } from 'lucide-vue-next';
    import { Button } from '@/components/ui/button';
    import { InputGroupTextareaField } from '@/components/ui/input-group';
    import { Spinner } from '@/components/ui/spinner';
    import { ref, watch } from 'vue';
    import { storeToRefs } from 'pinia';
    import { useI18n } from 'vue-i18n';

    import { formatDateFilter, hasGroupPermission } from '../../../shared/utils';
    import { loadMoreGroupDialogCalendar } from '../../../coordinators/groupCoordinator';
    import { refreshInstancePlayerCount } from '../../../coordinators/instanceCoordinator';
    import { saveGroupMemo } from '../../../coordinators/memoCoordinator';
    import { useGalleryStore, useGroupStore } from '../../../stores';
    import { useGroupCalendarEvents } from './useGroupCalendarEvents';

    import GroupCalendarEventCard from '../../../views/Tools/components/GroupCalendarEventCard.vue';
    import InstanceActionBar from '../../InstanceActionBar.vue';
    import InstanceInfo from '../../InstanceInfo.vue';
    import InstanceUserList from '../../InstanceUserList.vue';

    defineProps({
        showGroupPostEditDialog: {
            type: Function,
            required: true
        },
        confirmDeleteGroupPost: {
            type: Function,
            required: true
        }
    });

    const { t } = useI18n();

    const { groupDialog } = storeToRefs(useGroupStore());
    const { showFullscreenImageDialog } = useGalleryStore();

    const { pastCalenderEvents, upcomingCalenderEvents, updateFollowingCalendarData } =
        useGroupCalendarEvents(groupDialog);

    const announcementPhotoError = ref(false);

    watch(
        () => groupDialog.value.id,
        () => {
            announcementPhotoError.value = false;
        }
    );
</script>
