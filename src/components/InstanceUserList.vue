<template>
    <div v-if="users.length" class="pl-5.5 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))]">
        <div
            v-for="user in users"
            :key="user.id"
            class="box-border flex min-w-0 items-center p-1.5 text-[13px] cursor-pointer hover:rounded-[25px_5px_5px_25px]"
            @click="showUserDialog(user.id)">
            <div class="relative inline-block flex-none size-9 mr-2.5" :class="userStatusClass(user)">
                <Avatar class="size-9">
                    <AvatarImage :src="userImage(user, true)" class="object-cover" />
                    <AvatarFallback>
                        <User class="size-4 text-muted-foreground" />
                    </AvatarFallback>
                </Avatar>
                <IconFrame :icon-frame="user.iconFrame" />
            </div>
            <div class="flex-1 overflow-hidden">
                <span class="flex items-center gap-1 font-medium leading-4.5">
                    <span class="truncate" :style="{ color: user.$userColour }" v-text="user.displayName || user.id" />
                    <TooltipWrapper
                        v-if="user.id === creatorId"
                        side="top"
                        :content="t('dialog.user.info.instance_creator')">
                        <Crown class="size-3.5 shrink-0 text-yellow-500" />
                    </TooltipWrapper>
                </span>
                <span v-if="user.location === 'traveling'" class="block truncate text-xs">
                    <Spinner class="inline-block mr-1" />
                    <Timer :epoch="user.$travelingToTime" />
                </span>
                <span v-else class="block truncate text-xs">
                    <Timer :epoch="user.$location_at" />
                </span>
            </div>
        </div>
    </div>
</template>

<script setup>
    import { Crown, User } from 'lucide-vue-next';
    import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
    import IconFrame from '@/components/IconFrame.vue';
    import { Spinner } from '@/components/ui/spinner';
    import { useI18n } from 'vue-i18n';

    import { useUserDisplay } from '../composables/useUserDisplay';
    import { showUserDialog } from '../coordinators/userCoordinator';

    defineProps({
        users: {
            type: /** @type {import('vue').PropType<any[]>} */ (Array),
            default: () => []
        },
        creatorId: {
            type: String,
            default: ''
        }
    });

    const { t } = useI18n();
    const { userImage, userStatusClass } = useUserDisplay();
</script>
