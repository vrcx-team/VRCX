<template>
    <div
        :class="cn('group flex min-w-0 items-center gap-1.5 text-sm cursor-pointer', props.class)"
        @click="showGroupDialog(groupId)">
        <Avatar class="size-5 rounded-md">
            <AvatarImage :src="convertFileUrlToImageUrl(group?.iconUrl)" class="object-cover" />
            <AvatarFallback>
                <UsersRound class="size-3 text-muted-foreground" />
            </AvatarFallback>
        </Avatar>
        <span
            class="truncate text-muted-foreground group-hover:text-foreground group-hover:underline"
            :title="group?.name || groupId"
            v-text="group?.name || groupId" />
    </div>
</template>

<script setup>
    import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
    import { UsersRound } from 'lucide-vue-next';
    import { ref, watch } from 'vue';
    import { cn } from '@/lib/utils';

    import { showGroupDialog } from '../coordinators/groupCoordinator';
    import { convertFileUrlToImageUrl } from '../shared/utils';
    import { queryRequest } from '../api';

    const props = defineProps({
        groupId: {
            type: String,
            required: true
        },
        class: { type: null, required: false }
    });

    const group = ref(null);

    watch(
        () => props.groupId,
        async (groupId) => {
            group.value = null;
            try {
                const args = await queryRequest.fetch('group.dialog', { groupId });
                if (props.groupId === groupId) {
                    group.value = args.ref;
                }
            } catch (err) {
                console.error(err);
            }
        },
        { immediate: true }
    );
</script>
