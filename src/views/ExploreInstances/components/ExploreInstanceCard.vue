<template>
    <div class="flex min-w-0 flex-col overflow-hidden rounded-md border border-border text-sm">
        <div class="relative cursor-pointer" @click="openWorld">
            <img
                v-if="instance.world?.thumbnailImageUrl"
                :src="instance.world.thumbnailImageUrl"
                :alt="instance.world.name"
                loading="lazy"
                class="aspect-video w-full object-cover" />
            <div v-else class="flex aspect-video w-full items-center justify-center bg-muted">
                <Image class="size-6 text-muted-foreground" />
            </div>
        </div>

        <div class="flex min-w-0 flex-1 flex-col gap-1 p-2">
            <div class="cursor-pointer truncate font-medium" :title="instance.world?.name" @click="openWorld">
                {{ instance.world?.name }}
            </div>
            <div class="flex min-w-0 flex-wrap items-center gap-2">
                <InstanceActionBar :location="instance.location" :instance="instance" />
                <InstanceInfo
                    class="text-sm"
                    :location="instance.location"
                    :instance="instance"
                    :friendcount="friends.length || undefined" />
            </div>
            <div class="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                <TooltipWrapper v-if="category" side="top" :content="category.name">
                    <i :class="cn('shrink-0 text-sm leading-none', category.icon)" />
                </TooltipWrapper>
                <div v-if="region" :class="cn('flags shrink-0', region)" :title="regionTitle" />
                <span class="truncate">{{ accessTypeLabel }}</span>
                <template v-if="instance.dominantLanguage">
                    <span class="shrink-0">·</span>
                    <span class="shrink-0 uppercase">{{ instance.dominantLanguage }}</span>
                </template>
            </div>
            <div
                v-if="instance.ownerName"
                class="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"
                :class="{ 'cursor-pointer hover:underline': isGroupOwner || isUserOwner }"
                @click="openOwner">
                <img
                    v-if="instance.ownerIconUrl"
                    :src="instance.ownerIconUrl"
                    loading="lazy"
                    class="size-4 shrink-0 rounded-sm object-cover" />
                <span class="truncate">{{ instance.ownerName }}</span>
            </div>
            <div v-if="instance.displayName" class="truncate text-xs" :title="instance.displayName">
                {{ instance.displayName }}
            </div>
            <Popover v-if="userIcons.length || friends.length" v-model:open="isUserIconsOpen">
                <PopoverTrigger as-child>
                    <div class="w-fit pt-0.5">
                        <TooltipWrapper side="top" :disabled="!friends.length || isUserIconsOpen">
                            <template #content>
                                <div class="flex flex-col">
                                    <span v-for="friend in friends" :key="friend.id">{{ friend.displayName }}</span>
                                </div>
                            </template>
                            <div class="flex cursor-pointer items-center">
                                <div class="flex -space-x-1.5">
                                    <img
                                        v-for="(icon, index) in userIcons"
                                        :key="index"
                                        :src="icon"
                                        loading="lazy"
                                        class="size-5 rounded-full border-2 border-background object-cover" />
                                </div>
                                <span v-if="hiddenUserCount > 0" class="ml-1 text-xs text-muted-foreground">
                                    +{{ hiddenUserCount }}
                                </span>
                            </div>
                        </TooltipWrapper>
                    </div>
                </PopoverTrigger>
                <PopoverContent side="top" class="w-auto max-w-130 p-3">
                    <div class="flex flex-col gap-3">
                        <div v-if="visibleIcons.length" class="flex flex-wrap gap-2">
                            <img
                                v-for="(icon, index) in visibleIcons"
                                :key="index"
                                :src="icon"
                                class="size-24 cursor-pointer rounded-full object-cover hover:opacity-80"
                                @click="openUserIcon(icon)" />
                        </div>
                        <div v-if="friends.length" class="flex flex-col text-sm">
                            <span class="font-medium">{{ t('dialog.user.info.instance_friends_tooltip') }}</span>
                            <div
                                v-for="friend in friends"
                                :key="friend.id"
                                class="flex min-w-0 cursor-pointer items-center gap-2 rounded-md p-1 hover:bg-accent"
                                @click="openFriend(friend.id)">
                                <Avatar class="size-6">
                                    <AvatarImage :src="friend.iconUrl" class="object-cover" />
                                    <AvatarFallback>
                                        <User class="size-3 text-muted-foreground" />
                                    </AvatarFallback>
                                </Avatar>
                                <span class="truncate">{{ friend.displayName }}</span>
                            </div>
                        </div>
                    </div>
                </PopoverContent>
            </Popover>
            <div v-if="vibes.length" class="flex flex-wrap gap-1">
                <Badge v-for="vibe in vibes" :key="vibe" variant="secondary" class="px-1.5 py-0 text-[10px]">
                    {{ vibe }}
                </Badge>
            </div>
        </div>
    </div>
</template>

<script setup>
    import { computed, ref } from 'vue';
    import { Image, User } from 'lucide-vue-next';
    import { storeToRefs } from 'pinia';
    import { useI18n } from 'vue-i18n';

    import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
    import { Badge } from '@/components/ui/badge';
    import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
    import { TooltipWrapper } from '@/components/ui/tooltip';
    import { cn } from '@/lib/utils';
    import { showGroupDialog } from '@/coordinators/groupCoordinator';
    import { showUserDialog } from '@/coordinators/userCoordinator';
    import { showWorldDialog } from '@/coordinators/worldCoordinator';
    import { accessTypeLocaleKeyMap, instanceCategoryIcons, regionLocaleKeyMap } from '@/shared/constants';
    import { parseLocation, resolveRegion, translateAccessType } from '@/shared/utils';
    import { useGalleryStore, useInstanceStore } from '@/stores';
    import InstanceActionBar from '@/components/InstanceActionBar.vue';
    import InstanceInfo from '@/components/InstanceInfo.vue';

    const MAX_USER_ICONS = 8;

    const props = defineProps({
        instance: {
            type: Object,
            required: true
        },
        friendsInLocation: {
            type: /** @type {import('vue').PropType<any[]>} */ (Array),
            default: () => []
        }
    });

    const { t } = useI18n();
    const { instanceCategories, instanceVibes } = storeToRefs(useInstanceStore());
    const { showFullscreenImageDialog } = useGalleryStore();
    const isUserIconsOpen = ref(false);

    function openUserIcon(icon) {
        isUserIconsOpen.value = false;
        showFullscreenImageDialog(icon);
    }

    function openFriend(userId) {
        isUserIconsOpen.value = false;
        showUserDialog(userId);
    }

    const parsedLocation = computed(() => parseLocation(props.instance.location));
    const region = computed(() => resolveRegion(parsedLocation.value));
    const regionTitle = computed(() => (regionLocaleKeyMap[region.value] ? t(regionLocaleKeyMap[region.value]) : ''));
    const accessTypeLabel = computed(() =>
        translateAccessType(parsedLocation.value.accessTypeName, t, accessTypeLocaleKeyMap)
    );

    const isGroupOwner = computed(() => props.instance.ownerId?.startsWith('grp_'));
    const isUserOwner = computed(() => !isGroupOwner.value && props.instance.ownerId);
    const friends = computed(() => {
        const friendById = new Map(props.friendsInLocation.map((friend) => [friend.id, friend]));
        for (const friend of props.instance.friendOccupants ?? []) {
            friendById.set(friend.id, friend);
        }
        return Array.from(friendById.values());
    });

    const category = computed(() => {
        const match = instanceCategories.value.find((item) => item.id === props.instance.categoryId);
        return match ? { name: match.name, icon: instanceCategoryIcons[match.iconUrl] ?? 'ri-apps-2-line' } : null;
    });

    const vibes = computed(() => {
        const vibeById = new Map(instanceVibes.value.map((vibe) => [vibe.id, vibe.title]));
        return (props.instance.vibeIds ?? []).map((id) => vibeById.get(id)).filter(Boolean);
    });

    const visibleIcons = computed(() => (props.instance.userIcons ?? []).filter(Boolean));
    const userIcons = computed(() => visibleIcons.value.slice(0, MAX_USER_ICONS));
    const hiddenUserCount = computed(() => props.instance.userCount - userIcons.value.length);

    function openWorld() {
        showWorldDialog(props.instance.location);
    }

    function openOwner() {
        if (isGroupOwner.value) {
            showGroupDialog(props.instance.ownerId);
        } else if (isUserOwner.value) {
            showUserDialog(props.instance.ownerId);
        }
    }
</script>
