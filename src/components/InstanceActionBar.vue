<template>
    <div class="flex items-center gap-2" v-bind="$attrs">
        <template v-if="canInviteSelf">
            <TooltipWrapper side="top" :content="t('dialog.user.info.launch_invite_tooltip')">
                <Button
                    class="rounded-full w-6 h-6 text-xs text-muted-foreground hover:text-foreground"
                    :style="buttonStyle"
                    size="icon-sm"
                    variant="outline"
                    :ariaLabel="t('dialog.user.info.launch_invite_tooltip')"
                    @click="confirmLaunch">
                    <LogIn />
                </Button>
            </TooltipWrapper>
            <TooltipWrapper
                side="top"
                :content="
                    canOpenInstanceInGame
                        ? t('dialog.user.info.open_in_vrchat_tooltip')
                        : t('dialog.user.info.self_invite_tooltip')
                ">
                <Button
                    class="rounded-full h-6 w-6 text-xs text-muted-foreground hover:text-foreground"
                    :style="buttonStyle"
                    size="icon-sm"
                    variant="outline"
                    :ariaLabel="
                        canOpenInstanceInGame
                            ? t('dialog.user.info.open_in_vrchat_tooltip')
                            : t('dialog.user.info.self_invite_tooltip')
                    "
                    :disabled="canOpenInstanceInGame && isOpeningInstance"
                    @click="canOpenInstanceInGame ? openInstance() : confirmInvite()">
                    <Loader2 v-if="canOpenInstanceInGame && isOpeningInstance" class="h-4 w-4 animate-spin" />
                    <Mail v-else class="h-4 w-4" />
                </Button>
            </TooltipWrapper>
        </template>
        <TooltipWrapper
            v-for="action in actions"
            :key="action.key"
            side="top"
            :content="action.tooltip || action.label">
            <Button
                :class="cn('rounded-full h-6 w-6 text-xs text-muted-foreground hover:text-foreground', action.class)"
                :style="buttonStyle"
                size="icon-sm"
                variant="outline"
                :ariaLabel="action.label"
                @click="action.onClick">
                <component :is="action.icon" :class="cn('h-4 w-4', action.iconClass)" />
            </Button>
        </TooltipWrapper>
        <InstanceAnnouncementDialog
            v-if="instanceAnnouncementDialogVisible"
            v-model:open="instanceAnnouncementDialogVisible"
            :location="location" />
        <InstanceCalendarLinkDialog
            v-if="instanceCalendarLinkDialogVisible"
            v-model:open="instanceCalendarLinkDialogVisible"
            :location="location"
            :current-event-id="instance?.calendarEntryId ?? ''" />
    </div>
</template>

<script lang="ts" setup>
    import {
        CalendarPlus,
        History,
        Loader2,
        LogIn,
        Mail,
        Megaphone,
        Pencil,
        PowerIcon,
        RefreshCw
    } from 'lucide-vue-next';
    import { Button } from '@/components/ui/button';
    import { type Component, computed, ref } from 'vue';
    import { storeToRefs } from 'pinia';
    import { toast } from 'vue-sonner';
    import { useI18n } from 'vue-i18n';
    import { cn } from '@/lib/utils';

    import {
        useGroupStore,
        useInstanceStore,
        useInviteStore,
        useLaunchStore,
        useLocationStore,
        useModalStore,
        useUserStore
    } from '../stores';
    import { hasGroupPermission, parseLocation } from '../shared/utils';
    import { useInviteChecks } from '../composables/useInviteChecks';
    import { instanceRequest, miscRequest, queryRequest } from '../api';
    import InstanceAnnouncementDialog from './dialogs/InstanceAnnouncementDialog.vue';
    import InstanceCalendarLinkDialog from './dialogs/InstanceCalendarLinkDialog.vue';

    defineOptions({
        inheritAttrs: false
    });

    const props = defineProps({
        location: {
            type: String,
            default: ''
        },
        shortname: {
            type: String,
            default: ''
        },
        instance: {
            type: Object,
            default: null
        },
        showHistory: {
            type: Boolean,
            default: false
        },
        refreshTooltip: {
            type: String,
            default: ''
        },
        historyTooltip: {
            type: String,
            default: ''
        },
        onRefresh: {
            type: Function,
            default: null
        },
        onHistory: {
            type: Function,
            default: null
        },
        buttonStyle: {
            type: Object,
            default: () => ({})
        }
    });

    const { t } = useI18n();

    const locationStore = useLocationStore();
    const userStore = useUserStore();
    const groupStore = useGroupStore();
    const instanceStore = useInstanceStore();
    const modalStore = useModalStore();
    const launchStore = useLaunchStore();

    const { canOpenInstanceInGame } = storeToRefs(useInviteStore());
    const { isOpeningInstance } = storeToRefs(launchStore);
    const { checkCanInviteSelf } = useInviteChecks();

    const instanceAnnouncementDialogVisible = ref(false);
    const instanceCalendarLinkDialogVisible = ref(false);

    const canInviteSelf = computed(() => checkCanInviteSelf(props.location));

    const permissions = computed(() => {
        const none = { close: false, rename: false, announce: false, linkCalendar: false };
        const ownerId = props.instance?.ownerId;
        if (!props.location || !ownerId) {
            return none;
        }
        if (ownerId === userStore.currentUser.id) {
            return { ...none, close: true, rename: true };
        }
        if (!ownerId.startsWith('grp_')) {
            return none;
        }
        const group = groupStore.cachedGroups.get(ownerId);
        const canManage = hasGroupPermission(group, 'group-instance-manage');
        return {
            close: hasGroupPermission(group, 'group-instance-moderate'),
            rename: canManage,
            announce:
                hasGroupPermission(group, 'group-instance-announcement-create') &&
                props.location === locationStore.lastLocation.location,
            linkCalendar: canManage && hasGroupPermission(group, 'group-instance-calendar-link')
        };
    });

    interface Action {
        key: string;
        label: string;
        tooltip?: string;
        icon: Component;
        iconClass?: string;
        class?: string;
        onClick?: () => void;
    }

    const actions = computed(() => {
        const list: Action[] = [];
        if (permissions.value.announce) {
            list.push({
                key: 'announce',
                label: t('dialog.user.info.instance_announcement_tooltip'),
                icon: Megaphone,
                onClick: () => (instanceAnnouncementDialogVisible.value = true)
            });
        }
        if (permissions.value.linkCalendar) {
            list.push({
                key: 'calendar',
                label: t('dialog.user.info.instance_calendar_link_tooltip'),
                icon: CalendarPlus,
                onClick: () => (instanceCalendarLinkDialogVisible.value = true)
            });
        }
        if (permissions.value.rename) {
            list.push({
                key: 'rename',
                label: t('dialog.user.info.rename_instance'),
                icon: Pencil,
                onClick: renameInstance
            });
        }
        if (permissions.value.close && !props.instance?.closedAt) {
            list.push({
                key: 'close',
                label: t('dialog.user.info.close_instance'),
                icon: PowerIcon,
                class: 'hover:text-red-500',
                onClick: closeInstance
            });
        }
        if (props.onRefresh) {
            list.push({
                key: 'refresh',
                label: t('common.actions.refresh'),
                tooltip: props.refreshTooltip,
                icon: RefreshCw,
                onClick: () => props.onRefresh()
            });
        }
        if (props.showHistory && props.onHistory) {
            list.push({
                key: 'history',
                label: t('dialog.social_status.history'),
                tooltip: props.historyTooltip,
                icon: History,
                onClick: () => props.onHistory()
            });
        }
        return list;
    });

    function confirmLaunch() {
        launchStore.showLaunchDialog(props.location);
    }

    function confirmInvite() {
        const L = parseLocation(props.location);
        if (!L.isRealInstance) {
            return;
        }

        instanceRequest
            .selfInvite({
                instanceId: L.instanceId,
                worldId: L.worldId,
                shortName: props.shortname
            })
            .then((args) => {
                toast.success(t('message.invite.self_sent'));
                return args;
            });
    }

    function openInstance() {
        const L = parseLocation(props.location);
        if (!L.isRealInstance) {
            return;
        }

        launchStore.tryOpenInstanceInVrc(L.tag, props.shortname);
    }

    function refreshInstance() {
        const L = parseLocation(props.location);
        return queryRequest.fetch('instance.force', { worldId: L.worldId, instanceId: L.instanceId });
    }

    function closeInstance() {
        const location = props.location;
        modalStore
            .confirm({
                description: t('confirm.close_instance'),
                title: t('confirm.title')
            })
            .then(async ({ ok }) => {
                if (!ok) return;
                const args = await miscRequest.closeInstance({ location, hardClose: false });
                if (args.json) {
                    toast.success(t('message.instance.closed'));
                    instanceStore.applyInstance(args.json);
                    await refreshInstance();
                }
            })
            .catch(() => {});
    }

    function renameInstance() {
        const location = props.location;
        modalStore
            .prompt({
                title: t('prompt.rename_instance.header'),
                description: t('prompt.rename_instance.description'),
                inputValue: props.instance?.displayName ?? ''
            })
            .then(async ({ ok, value }) => {
                if (!ok) return;
                const displayName = value.trim();
                if (displayName === (props.instance?.displayName ?? '')) return;
                await instanceRequest.updateInstance({ location, displayName });
                toast.success(t('message.instance.renamed'));
                await refreshInstance();
            })
            .catch(() => {});
    }
</script>
