<template>
    <div class="flex items-center gap-2.5 text-muted-foreground">
        <TooltipWrapper v-if="isValidInstance" side="top" :disabled="!hasInstanceDetails && !canReport">
            <template #content>
                <div class="flex flex-col flex-wrap gap-x-6 gap-y-2">
                    <div v-if="instanceDescription" class="flex flex-col gap-1">
                        <span>{{ t('dialog.user.info.instance_description') }}</span>
                        <span class="max-w-80 whitespace-pre-wrap break-words">{{ instanceDescription }}</span>
                    </div>

                    <div
                        v-if="
                            instanceData.platforms?.standalonewindows ||
                            instanceData.platforms?.android ||
                            instanceData.platforms?.ios
                        "
                        class="flex flex-col gap-1">
                        <span v-if="instanceData.platforms.standalonewindows">
                            <span class="text-platform-pc border-platform-pc!">PC: </span>
                            {{ instanceData.platforms.standalonewindows }}
                        </span>
                        <span v-if="instanceData.platforms.android">
                            <span class="text-platform-quest border-platform-quest!">Android: </span>
                            {{ instanceData.platforms.android }}
                        </span>
                        <span v-if="instanceData.platforms.ios">
                            <span class="text-platform-ios border-platform-quest!">iOS: </span>
                            {{ instanceData.platforms.ios }}
                        </span>
                    </div>

                    <div v-if="instanceLanguages.length" class="flex flex-col gap-1">
                        <span>{{ t('dialog.user.info.instance_languages') }}</span>
                        <span v-for="lang in instanceLanguages" :key="lang.key" class="flex items-center gap-1.5">
                            <span :class="['flags', 'inline-block', languageClass(lang.flagKey)]"></span>
                            {{ lang.name }}
                            <span v-if="lang.percent !== null" class="text-muted-foreground">{{ lang.percent }}%</span>
                            <Star
                                v-if="lang.isCreationLanguage"
                                class="h-3 w-3 text-yellow-500"
                                :title="t('dialog.user.info.instance_creation_language')" />
                        </span>
                    </div>

                    <span v-if="instanceData.gameServerVersion">
                        {{ t('dialog.user.info.instance_game_version') }} {{ instanceData.gameServerVersion }}
                    </span>

                    <span v-if="instanceData.queueEnabled" class="text-yellow-500 font-medium">
                        {{ t('dialog.user.info.instance_queuing_enabled') }}
                    </span>

                    <span v-if="disabledContentSettings">
                        {{ t('dialog.user.info.instance_disabled_content') }}
                        {{ disabledContentSettings }}
                    </span>

                    <Button
                        v-if="canReport"
                        size="sm"
                        variant="secondary"
                        class="h-6 w-fit gap-1 px-2 text-xs has-[>svg]:px-2"
                        @click="reportInstance">
                        <Flag class="size-3" />
                        {{ t('dialog.user.info.report_instance') }}
                    </Button>
                </div>
            </template>
            <div
                :class="
                    cn('flex items-center gap-0.5', instanceData.hasCapacityForYou === false ? 'text-red-500' : null)
                ">
                <UsersRound class="h-4 w-4" />
                <span v-if="location === lastLocation.location">
                    {{ lastLocation.playerList.size }}/{{ instanceData.capacity }}
                </span>
                <span v-else-if="instanceData.userCount">
                    {{ instanceData.userCount }}/{{ instanceData.capacity }}
                </span>
            </div>
        </TooltipWrapper>

        <TooltipWrapper v-if="friendcount" side="top" :content="t('dialog.user.info.instance_friends_tooltip')">
            <span class="flex items-center gap-0.5">
                <UserPlus2 class="h-4 w-4" />
                {{ friendcount }}
            </span>
        </TooltipWrapper>

        <TooltipWrapper v-if="lastJoin" side="top" :content="t('dialog.user.info.last_join')">
            <span class="flex items-center gap-0.5">
                <MapPin class="h-4 w-4" />
                <Timer :epoch="lastJoin" />
            </span>
        </TooltipWrapper>

        <template v-if="isValidInstance">
            <InstanceClosedWarning class="size-4" :closed-at="instanceData.closedAt" />
            <TooltipWrapper v-if="instanceData.queueSize" side="top" :content="t('dialog.user.info.instance_queue')">
                <span class="flex items-center gap-0.5">
                    <SquareStack class="h-4 w-4" />
                    {{ instanceData.queueSize }}
                </span>
            </TooltipWrapper>
            <TooltipWrapper v-if="isAgeGated" side="top" :content="t('dialog.user.info.instance_age_gated')">
                <span class="flex items-center gap-0.5 text-red-500">
                    <IdCard class="h-4 w-4" />
                </span>
            </TooltipWrapper>
            <TooltipWrapper
                v-if="instanceData.roleRestricted === true"
                side="top"
                :content="t('dialog.user.info.instance_role_restricted')">
                <span class="flex items-center gap-0.5 text-red-500">
                    <UserLock class="h-4 w-4" />
                </span>
            </TooltipWrapper>
            <TooltipWrapper
                v-if="instanceData.calendarEntryId && !isInGroup"
                side="top"
                :content="t('dialog.user.info.instance_calendar_event')">
                <span class="flex items-center gap-0.5">
                    <CalendarDays class="h-4 w-4" />
                </span>
            </TooltipWrapper>
            <Popover v-else-if="instanceData.calendarEntryId" :open="calendarPopoverOpen">
                <PopoverTrigger as-child>
                    <span
                        class="flex items-center gap-0.5"
                        @mouseenter="openCalendarPopover"
                        @mouseleave="scheduleCloseCalendarPopover">
                        <CalendarDays class="h-4 w-4" />
                    </span>
                </PopoverTrigger>
                <PopoverContent
                    side="top"
                    class="w-125 p-3"
                    @mouseenter="openCalendarPopover"
                    @mouseleave="scheduleCloseCalendarPopover">
                    <GroupCalendarEventDetails v-if="calendarEvent" :event="calendarEvent" relative-time />
                    <span v-else-if="calendarEventFailed" class="text-xs">
                        {{ t('dialog.user.info.instance_calendar_event') }}
                    </span>
                    <div v-else class="flex justify-center">
                        <Loader2 class="h-4 w-4 animate-spin" />
                    </div>
                </PopoverContent>
            </Popover>
            <TooltipWrapper v-if="currentHypeTrain" side="top">
                <template #content>
                    <div class="flex flex-col gap-1">
                        <span class="font-medium">{{ t('dialog.user.info.instance_hype_train') }}</span>
                        <span>
                            {{ t('dialog.user.info.instance_hype_train_gifts') }}
                            {{ currentHypeTrain.currentGiftCount }}/{{ currentHypeTrain.totalGiftGoal }}
                        </span>
                        <span>
                            {{ t('dialog.user.info.instance_hype_train_contributors') }}
                            {{ currentHypeTrain.totalGiftContributors }}
                        </span>
                        <span v-if="hypeTrainTimeRemaining">
                            {{ t('dialog.user.info.instance_hype_train_time_remaining') }}
                            {{ hypeTrainTimeRemaining }}
                        </span>
                        <span v-if="hypeTrainStartEpoch">
                            {{ t('dialog.user.info.instance_hype_train_started') }}
                            <Timer :epoch="hypeTrainStartEpoch" />
                        </span>
                    </div>
                </template>
                <span class="flex items-center gap-0.5">
                    <TrainFront class="h-4 w-4" />
                </span>
            </TooltipWrapper>
            <TooltipWrapper
                v-if="performanceIcon"
                side="top"
                :content="
                    t('dialog.user.info.instance_minimum_avatar_performance') +
                    ': ' +
                    instanceData.minimumAvatarPerformance
                ">
                <img :src="performanceIcon" class="h-4 w-4" />
            </TooltipWrapper>
        </template>
    </div>
</template>

<script lang="ts" setup>
    import {
        CalendarDays,
        Flag,
        IdCard,
        Loader2,
        MapPin,
        SquareStack,
        Star,
        TrainFront,
        UserLock,
        UserPlus2,
        UsersRound
    } from 'lucide-vue-next';
    import type { HypeTrain } from 'vrchat';
    import type { Json } from '../types/vrcx';
    import { computed, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
    import { useIntervalFn } from '@vueuse/core';
    import { storeToRefs } from 'pinia';
    import { useI18n } from 'vue-i18n';
    import { cn } from '@/lib/utils';

    import { useGroupStore, useInstanceStore, useLocationStore, useModerationStore, useUserStore } from '../stores';
    import { formatSeconds, languageClass, parseLocation } from '../shared/utils';
    import { queryRequest } from '../api';
    import GroupCalendarEventDetails from '../views/Tools/components/GroupCalendarEventDetails.vue';
    import InstanceClosedWarning from './InstanceClosedWarning.vue';

    const props = defineProps({
        location: {
            type: String,
            default: ''
        },
        instance: {
            type: Object,
            default: null
        },
        friendcount: {
            type: Number,
            default: undefined
        }
    });

    const { t } = useI18n();

    const userStore = useUserStore();
    const groupStore = useGroupStore();
    const { showModerationReportDialog } = useModerationStore();

    const instanceStore = useInstanceStore();
    const { cachedInstances } = instanceStore;
    const { instanceJoinHistory, lastInstanceApplied } = storeToRefs(instanceStore);
    const { lastLocation } = storeToRefs(useLocationStore());

    const instanceData = computed(() => {
        lastInstanceApplied.value;
        const cached = cachedInstances.get(props.location);
        return cached ? { ...props.instance, ...cached } : props.instance;
    });

    const isValidInstance = computed(
        () => !!props.location && !!instanceData.value && Object.keys(instanceData.value).length > 0
    );

    const lastJoin = computed(() => instanceJoinHistory.value.get(props.location));

    const isAgeGated = computed(() => instanceData.value.ageGate === true || props.location.includes('~ageGate'));

    const disabledContentSettings = computed(() => instanceData.value.$disabledContentSettings?.join(', ') ?? '');

    const performanceIcon = computed(() => {
        const rank = instanceData.value.minimumAvatarPerformance?.toLowerCase();
        if (!rank || rank === 'none') return null;
        return `/images/performance_ranks/${rank}.png`;
    });

    const instanceLanguages = computed(() => {
        const languages = Array.isArray(instanceData.value.languages) ? instanceData.value.languages : [];
        const iso639 = instanceData.value.languagesIso639 ?? [];
        const ratio = instanceData.value.languageRatio ?? {};
        const creationLanguages = new Set<string>(instanceData.value.creationLanguages ?? []);
        const baseOf = (code) => code.split('-')[0];
        const uniqueBases = [...new Set(languages.map(baseOf))];
        const iso639ByBase = Object.fromEntries(uniqueBases.map((base, i) => [base, iso639[i]]));
        const list = languages
            .filter((code) => code !== 'mul')
            .map((code) => {
                const key = iso639ByBase[baseOf(code)] ?? code;
                const region = code.split('-')[1];
                const name = userStore.subsetOfLanguages?.[key] ?? code;
                return {
                    key: code,
                    flagKey: key,
                    name: region ? `${name} (${region.toUpperCase()})` : name,
                    percent: Math.round((ratio[code] ?? 0) * 100),
                    isCreationLanguage: creationLanguages.has(key) || creationLanguages.has(code)
                };
            });
        const listedKeys = new Set(list.flatMap((lang) => [lang.key, lang.flagKey]));
        for (const key of creationLanguages) {
            if (key === 'mul' || listedKeys.has(key)) continue;
            list.push({
                key,
                flagKey: key,
                name: userStore.subsetOfLanguages?.[key] ?? key,
                percent: null,
                isCreationLanguage: true
            });
        }
        return list.sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
    });

    const instanceDescription = computed(() => {
        const description = instanceData.value.description?.trim();
        const worldDescription = instanceData.value.world?.description?.trim();
        if (!description || worldDescription?.startsWith(description)) return '';
        return description;
    });

    const hasInstanceDetails = computed(() => {
        const platforms = instanceData.value.platforms;
        return Boolean(
            instanceDescription.value ||
            platforms?.standalonewindows ||
            platforms?.android ||
            platforms?.ios ||
            instanceLanguages.value.length ||
            instanceData.value.gameServerVersion ||
            instanceData.value.queueEnabled ||
            disabledContentSettings.value
        );
    });

    const canReport = computed(
        () => parseLocation(props.location).isRealInstance && instanceData.value?.ownerId !== userStore.currentUser.id
    );

    function reportInstance() {
        showModerationReportDialog({
            type: 'instance',
            contentId: props.location,
            contentName: instanceData.value.displayName || instanceData.value.world?.name
        });
    }

    const currentHypeTrain = computed<Json<HypeTrain> | null>(() => instanceData.value?.hypeTrain?.current ?? null);
    const hypeTrainStartEpoch = computed(() => {
        const startDate = currentHypeTrain.value?.startDate;
        return startDate ? Date.parse(startDate) || 0 : 0;
    });
    const now = ref(Date.now());
    const { pause: pauseNow, resume: resumeNow } = useIntervalFn(() => (now.value = Date.now()), 1000, {
        immediate: false,
        immediateCallback: true
    });
    watch(currentHypeTrain, (train) => (train ? resumeNow() : pauseNow()), { immediate: true });
    const hypeTrainTimeRemaining = computed(() => {
        const endEpoch = Date.parse(currentHypeTrain.value?.endDate);
        if (!endEpoch) return '';
        return formatSeconds(Math.max(0, (endEpoch - now.value) / 1000));
    });

    const calendarPopoverOpen = ref(false);
    const calendarEvent = ref(null);
    const calendarEventFailed = ref(false);
    let calendarPopoverCloseTimer = null;

    const isInGroup = computed(() => groupStore.currentUserGroups.has(instanceData.value.ownerId));

    const fetchCalendarEvent = async () => {
        const groupId = instanceData.value.ownerId;
        const eventId = instanceData.value.calendarEntryId;
        if (!groupId || !eventId || !isInGroup.value || calendarEvent.value?.id === eventId) return;
        try {
            const args = await queryRequest.fetch<{ json: any }>('groupCalendarEvent', { groupId, eventId });
            if (instanceData.value?.calendarEntryId === eventId) {
                calendarEvent.value = groupStore.applyGroupEvent(args.json);
            }
        } catch (error) {
            console.error('Failed to load calendar event:', error);
            calendarEventFailed.value = true;
        }
    };

    const openCalendarPopover = () => {
        clearTimeout(calendarPopoverCloseTimer);
        calendarPopoverOpen.value = true;
        fetchCalendarEvent();
    };

    const scheduleCloseCalendarPopover = () => {
        clearTimeout(calendarPopoverCloseTimer);
        calendarPopoverCloseTimer = setTimeout(() => {
            calendarPopoverOpen.value = false;
        }, 100);
    };

    watch(
        () => instanceData.value?.calendarEntryId,
        () => {
            calendarEvent.value = null;
            calendarEventFailed.value = false;
        }
    );
</script>
