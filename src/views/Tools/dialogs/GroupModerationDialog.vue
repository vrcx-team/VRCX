<template>
    <Dialog :open="visible" @update:open="(open) => !open && emit('close')">
        <DialogContent class="sm:max-w-2xl">
            <DialogHeader>
                <DialogTitle>{{ t('dialog.group_moderation.header') }}</DialogTitle>
            </DialogHeader>

            <div class="flex items-center gap-2">
                <InputGroupSearch
                    v-model="search"
                    size="sm"
                    class="flex-1"
                    :placeholder="t('dialog.group_moderation.search_placeholder')" />
                <Button size="sm" variant="outline" :disabled="isLoading" @click="loadCounts">
                    <RefreshCw class="size-4" :class="{ 'animate-spin': isLoading }" />
                </Button>
            </div>

            <div class="max-h-[60vh] overflow-y-auto">
                <DataTableEmpty v-if="!filteredGroups.length" type="nodata" />
                <div
                    v-for="group in filteredGroups"
                    :key="group.id"
                    class="flex items-center gap-3 border-b py-2 last:border-b-0">
                    <Avatar class="size-9 flex-none">
                        <AvatarImage :src="group.iconUrl" class="object-cover" />
                        <AvatarFallback>
                            <Users class="size-4 text-muted-foreground" />
                        </AvatarFallback>
                    </Avatar>
                    <button
                        type="button"
                        class="min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline cursor-pointer"
                        @click="showGroupMemberModerationDialog(group.id)"
                        v-text="group.name"></button>
                    <TooltipWrapper
                        v-if="group.id in counts"
                        side="top"
                        :content="t('dialog.group_member_moderation.join_requests')">
                        <Button
                            size="sm"
                            variant="ghost"
                            data-testid="join-request-count"
                            @click="showGroupMemberModerationDialog(group.id, '', 'join')">
                            <UserPlus class="size-4" />
                            {{ counts[group.id] }}
                        </Button>
                    </TooltipWrapper>
                </div>
            </div>
        </DialogContent>
    </Dialog>
</template>

<script setup>
    import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
    import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
    import { RefreshCw, UserPlus, Users } from 'lucide-vue-next';
    import { computed, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { DataTableEmpty } from '@/components/ui/data-table';
    import { InputGroupSearch } from '@/components/ui/input-group';
    import { storeToRefs } from 'pinia';
    import { useI18n } from 'vue-i18n';

    import { hasGroupModerationPermission, hasGroupPermission } from '../../../shared/utils';
    import { groupRequest } from '../../../api';
    import { showGroupMemberModerationDialog } from '../../../coordinators/groupCoordinator';
    import { useGroupStore } from '../../../stores';

    const JOIN_REQUEST_CAP = 100;

    const props = defineProps({
        visible: {
            type: Boolean,
            default: false
        }
    });

    const emit = defineEmits(['close']);

    const { t } = useI18n();
    const { currentUserGroups } = storeToRefs(useGroupStore());

    const groups = computed(() =>
        Array.from(currentUserGroups.value.values()).filter((group) => hasGroupModerationPermission(group))
    );
    const search = ref('');
    const filteredGroups = computed(() => {
        const q = search.value.trim().toLowerCase();
        return q ? groups.value.filter((group) => group.name?.toLowerCase().includes(q)) : groups.value;
    });
    /** @type {import('vue').Ref<Record<string, number | string>>} */
    const counts = ref({});
    const isLoading = ref(false);
    let countsRequestId = 0;

    watch(
        () => props.visible,
        (visible) => {
            if (visible) {
                loadCounts();
            }
        }
    );

    async function loadCounts() {
        const requestId = ++countsRequestId;
        counts.value = {};
        isLoading.value = true;
        try {
            // Sequential on purpose: request.js has no throttle and users can moderate many groups.
            for (const group of groups.value) {
                if (!props.visible) {
                    break;
                }
                if (!hasGroupPermission(group, 'group-invites-manage')) {
                    continue;
                }
                const args = await groupRequest
                    .getGroupJoinRequests({ groupId: group.id, n: JOIN_REQUEST_CAP, offset: 0, blocked: false })
                    .catch(() => null);
                if (requestId !== countsRequestId) {
                    return;
                }
                if (args) {
                    counts.value[group.id] =
                        args.json.length >= JOIN_REQUEST_CAP ? `${JOIN_REQUEST_CAP}+` : args.json.length;
                }
            }
        } finally {
            if (requestId === countsRequestId) {
                isLoading.value = false;
            }
        }
    }
</script>
