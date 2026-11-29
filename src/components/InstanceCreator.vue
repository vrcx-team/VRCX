<template>
    <div
        :class="cn('group flex min-w-0 items-center gap-1.5 text-sm cursor-pointer', props.class)"
        @click="showUserDialog(userId)">
        <Avatar class="size-5">
            <AvatarImage :src="userImage(user, true)" class="object-cover" />
            <AvatarFallback>
                <User class="size-3 text-muted-foreground" />
            </AvatarFallback>
        </Avatar>
        <span
            class="truncate text-muted-foreground group-hover:text-foreground group-hover:underline"
            :title="user?.displayName || userId"
            v-text="user?.displayName || userId" />
    </div>
</template>

<script setup>
    import { User } from 'lucide-vue-next';
    import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
    import { cn } from '@/lib/utils';

    import { useUserDisplay } from '../composables/useUserDisplay';
    import { showUserDialog } from '../coordinators/userCoordinator';

    const props = defineProps({
        userId: {
            type: String,
            required: true
        },
        user: {
            type: Object,
            default: null
        },
        class: { type: null, required: false }
    });

    const { userImage } = useUserDisplay();
</script>
