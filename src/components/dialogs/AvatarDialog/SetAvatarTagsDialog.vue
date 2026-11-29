<template>
    <Dialog
        :open="setAvatarTagsDialog.visible"
        @update:open="
            (open) => {
                if (!open) closeSetAvatarTagsDialog();
            }
        ">
        <DialogContent class="x-dialog sm:max-w-195 h-[85vh] overflow-hidden flex flex-col gap-4">
            <DialogHeader class="shrink-0">
                <DialogTitle>{{ t('dialog.set_avatar_tags.header') }}</DialogTitle>
            </DialogHeader>

            <div v-if="setAvatarTagsDialog.visible" class="flex flex-1 min-h-0 flex-col">
                <div class="flex shrink-0 flex-col gap-2">
                    <span class="text-sm font-medium">{{ t('dialog.set_avatar_tags.content_tags') }}</span>
                    <div class="flex flex-wrap gap-x-4 gap-y-2">
                        <label
                            v-for="tag in CONTENT_TAGS"
                            :key="tag"
                            class="inline-flex items-center gap-2 text-sm cursor-pointer">
                            <Checkbox
                                :model-value="selectedContentTags.includes(tag)"
                                @update:modelValue="(checked) => toggleContentTag(tag, checked)" />
                            <span>{{ getTagLabel(tag) }}</span>
                        </label>
                    </div>
                    <Input
                        v-model="customTagsInput"
                        :placeholder="t('dialog.set_avatar_tags.custom_tags_placeholder')" />
                </div>

                <Separator class="my-3 shrink-0" />

                <div class="flex shrink-0 flex-wrap items-center gap-2">
                    <Input
                        v-model="searchQuery"
                        class="h-8 flex-1 min-w-40"
                        :placeholder="t('dialog.set_avatar_tags.search_placeholder')" />
                    <Select v-model="releaseStatusFilter">
                        <SelectTrigger size="sm">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">{{ t('dialog.set_avatar_tags.filter_all_status') }}</SelectItem>
                            <SelectItem value="public">{{ t('dialog.set_avatar_tags.filter_public') }}</SelectItem>
                            <SelectItem value="private">{{ t('dialog.set_avatar_tags.filter_private') }}</SelectItem>
                        </SelectContent>
                    </Select>
                    <Select v-model="tagFilter">
                        <SelectTrigger size="sm">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">{{ t('dialog.set_avatar_tags.filter_all_tags') }}</SelectItem>
                            <SelectItem value="untagged">{{ t('dialog.set_avatar_tags.filter_untagged') }}</SelectItem>
                            <SelectItem value="tagged">{{ t('dialog.set_avatar_tags.filter_tagged') }}</SelectItem>
                            <SelectItem v-for="tag in availableTags" :key="tag" :value="tag">
                                {{ getTagLabel(tag) }}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                    <Select v-model="sortBy">
                        <SelectTrigger size="sm">
                            <ArrowUpDown class="text-muted-foreground" />
                            <span class="text-muted-foreground">{{ t('dialog.set_avatar_tags.sort_by') }}</span>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="name">{{ t('dialog.set_avatar_tags.sort_by_name') }}</SelectItem>
                            <SelectItem value="update">{{ t('dialog.set_avatar_tags.sort_by_update') }}</SelectItem>
                            <SelectItem value="createdAt">{{
                                t('dialog.set_avatar_tags.sort_by_uploaded')
                            }}</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <div class="flex shrink-0 items-center gap-2 mt-2 text-sm">
                    <Button size="sm" variant="outline" :disabled="!visibleAvatars.length" @click="toggleSelectVisible">
                        {{
                            allVisibleSelected
                                ? t('dialog.set_avatar_tags.select_none')
                                : t('dialog.set_avatar_tags.select_all')
                        }}
                    </Button>
                    <span class="text-muted-foreground">
                        {{
                            t('dialog.set_avatar_tags.selected_count', {
                                selected: selectedAvatarIds.size,
                                total: ownAvatars.length
                            })
                        }}
                    </span>
                    <template v-if="saving">
                        <Spinner class="ml-auto" />
                        <span>{{ saveProgress }} / {{ saveTotal }}</span>
                    </template>
                    <Spinner v-else-if="loading" class="ml-auto" />
                </div>

                <div class="grid flex-1 min-h-0 grid-cols-2 content-start gap-1 mt-2 overflow-y-auto">
                    <div
                        v-for="avatar in visibleAvatars"
                        :key="avatar.id"
                        :class="[
                            'flex items-center gap-2.5 p-1.5 rounded-md text-[13px] cursor-pointer hover:bg-accent/50',
                            selectedAvatarIds.has(avatar.id) && 'bg-accent'
                        ]"
                        @click="toggleAvatarSelection(avatar.id)">
                        <Checkbox :model-value="selectedAvatarIds.has(avatar.id)" class="pointer-events-none" />
                        <Avatar class="size-9 flex-none">
                            <AvatarImage
                                v-if="avatar.thumbnailImageUrl"
                                :src="avatar.thumbnailImageUrl"
                                class="object-cover" />
                            <AvatarFallback>
                                <Image class="size-4 text-muted-foreground" />
                            </AvatarFallback>
                        </Avatar>
                        <div class="flex-1 overflow-hidden">
                            <span class="block truncate font-medium leading-4.5" v-text="avatar.name"></span>
                            <span
                                class="block truncate text-xs text-muted-foreground"
                                v-text="avatar.releaseStatus"></span>
                            <div v-if="getContentTags(avatar).length" class="flex flex-wrap gap-1 mt-0.5">
                                <Badge
                                    v-for="tag in getContentTags(avatar)"
                                    :key="tag"
                                    variant="secondary"
                                    class="px-1.5 py-0 text-[11px]">
                                    {{ getTagLabel(tag) }}
                                </Badge>
                            </div>
                        </div>
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            class="rounded-full"
                            @click.stop="showAvatarDialog(avatar.id)">
                            <ExternalLink />
                        </Button>
                    </div>
                    <div v-if="!visibleAvatars.length" class="col-span-2 flex items-center justify-center">
                        <DataTableEmpty :type="ownAvatars.length ? 'nomatch' : 'nodata'" />
                    </div>
                </div>
            </div>

            <DialogFooter class="shrink-0">
                <Button variant="secondary" class="mr-2" @click="closeSetAvatarTagsDialog">{{
                    t('dialog.set_avatar_tags.cancel')
                }}</Button>
                <Button :disabled="saving || !pendingAvatars.length" @click="saveSetAvatarTagsDialog">
                    {{ t('dialog.set_avatar_tags.save_count', { count: pendingAvatars.length }) }}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
</template>

<script setup>
    import { computed, ref, watch } from 'vue';
    import { storeToRefs } from 'pinia';
    import { toast } from 'vue-sonner';
    import { useI18n } from 'vue-i18n';

    import { ArrowUpDown, ExternalLink, Image } from 'lucide-vue-next';
    import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
    import { Badge } from '@/components/ui/badge';
    import { Button } from '@/components/ui/button';
    import { Checkbox } from '@/components/ui/checkbox';
    import { DataTableEmpty } from '@/components/ui/data-table';
    import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
    import { Input } from '@/components/ui/input';
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { Separator } from '@/components/ui/separator';
    import { Spinner } from '@/components/ui/spinner';

    import { avatarRequest } from '../../../api';
    import { processBulk } from '../../../services/request';
    import { compareByCreatedAt, compareByName, compareByUpdatedAt } from '../../../shared/utils';
    import { useAvatarStore, useUserStore } from '../../../stores';
    import { showAvatarDialog, applyAvatar, removeAvatarFromCache } from '../../../coordinators/avatarCoordinator';

    const CONTENT_TAGS = ['content_horror', 'content_gore', 'content_violence', 'content_adult', 'content_sex'];
    const SORT_COMPARATORS = {
        name: compareByName,
        update: compareByUpdatedAt,
        createdAt: compareByCreatedAt
    };

    const props = defineProps({
        setAvatarTagsDialog: {
            type: Object,
            required: true
        }
    });

    const emit = defineEmits(['update:setAvatarTagsDialog']);

    const { t } = useI18n();
    const { cachedAvatars } = useAvatarStore();
    const { currentUser } = storeToRefs(useUserStore());

    const ownAvatars = ref([]);
    const selectedAvatarIds = ref(new Set());
    const selectedContentTags = ref([]);
    const customTagsInput = ref('');
    const searchQuery = ref('');
    const releaseStatusFilter = ref('all');
    const tagFilter = ref('all');
    const sortBy = ref('name');
    const loading = ref(false);
    const saving = ref(false);
    const saveProgress = ref(0);
    const saveTotal = ref(0);

    watch(
        () => props.setAvatarTagsDialog.visible,
        (visible) => {
            if (visible) {
                initDialog();
            }
        }
    );

    function initDialog() {
        const { avatarId } = props.setAvatarTagsDialog;
        ownAvatars.value = getCachedOwnAvatars();
        selectedAvatarIds.value = new Set(avatarId ? [avatarId] : []);
        searchQuery.value = '';
        releaseStatusFilter.value = 'all';
        tagFilter.value = 'all';
        saveProgress.value = 0;

        const tags = getContentTags(cachedAvatars.get(avatarId));
        selectedContentTags.value = tags.filter((tag) => CONTENT_TAGS.includes(tag));
        customTagsInput.value = tags
            .filter((tag) => !CONTENT_TAGS.includes(tag))
            .map(stripContentPrefix)
            .join(', ');

        fetchOwnAvatars();
    }

    function getCachedOwnAvatars() {
        return [...cachedAvatars.values()].filter((ref) => ref.authorId === currentUser.value.id);
    }

    let fetchToken = 0;

    function fetchOwnAvatars() {
        const token = ++fetchToken;
        const fetchedIds = new Set();
        loading.value = true;
        processBulk({
            fn: avatarRequest.getAvatars,
            N: -1,
            params: {
                n: 50,
                offset: 0,
                sort: 'updated',
                order: 'descending',
                releaseStatus: 'all',
                user: 'me'
            },
            handle: (args) => {
                for (const json of args.json) {
                    fetchedIds.add(applyAvatar(json).id);
                }
            },
            done: (success) => {
                if (token !== fetchToken) {
                    return;
                }
                if (success) {
                    for (const ref of getCachedOwnAvatars()) {
                        if (!fetchedIds.has(ref.id)) {
                            removeDeletedAvatar(ref.id);
                        }
                    }
                }
                ownAvatars.value = getCachedOwnAvatars();
                loading.value = false;
            }
        });
    }

    /**
     * @param {string} avatarId
     */
    function deselectAvatar(avatarId) {
        const ids = new Set(selectedAvatarIds.value);
        ids.delete(avatarId);
        selectedAvatarIds.value = ids;
    }

    /**
     * @param {string} avatarId
     */
    function removeDeletedAvatar(avatarId) {
        removeAvatarFromCache(avatarId);
        ownAvatars.value = ownAvatars.value.filter((avatar) => avatar.id !== avatarId);
        deselectAvatar(avatarId);
    }

    /**
     * @param {object} avatar
     * @returns {string[]}
     */
    function getContentTags(avatar) {
        return (avatar?.tags ?? []).filter((tag) => tag.startsWith('content_'));
    }

    /**
     * @param {string} tag
     * @returns {string}
     */
    function stripContentPrefix(tag) {
        return tag.replace(/^content_/, '');
    }

    /**
     * @param {string} tag
     * @returns {string}
     */
    function getTagLabel(tag) {
        return CONTENT_TAGS.includes(tag) ? t(`dialog.set_avatar_tags.${tag}`) : stripContentPrefix(tag);
    }

    const targetContentTags = computed(() => {
        const customTags = customTagsInput.value
            .split(',')
            .map((tag) => stripContentPrefix(tag.trim()))
            .filter(Boolean)
            .map((tag) => `content_${tag}`);
        return [...new Set([...selectedContentTags.value, ...customTags])];
    });

    const availableTags = computed(() => {
        const tags = new Set(CONTENT_TAGS);
        for (const avatar of ownAvatars.value) {
            for (const tag of getContentTags(avatar)) {
                tags.add(tag);
            }
        }
        return [...tags];
    });

    const visibleAvatars = computed(() => {
        const query = searchQuery.value.trim().toLowerCase();
        const avatars = ownAvatars.value.filter((avatar) => {
            if (query && !(avatar.name || '').toLowerCase().includes(query)) {
                return false;
            }
            if (releaseStatusFilter.value !== 'all' && avatar.releaseStatus !== releaseStatusFilter.value) {
                return false;
            }
            const tags = getContentTags(avatar);
            switch (tagFilter.value) {
                case 'all':
                    return true;
                case 'untagged':
                    return tags.length === 0;
                case 'tagged':
                    return tags.length > 0;
                default:
                    return tags.includes(tagFilter.value);
            }
        });
        return avatars.sort(SORT_COMPARATORS[sortBy.value]);
    });

    const allVisibleSelected = computed(
        () =>
            visibleAvatars.value.length > 0 &&
            visibleAvatars.value.every((avatar) => selectedAvatarIds.value.has(avatar.id))
    );

    const pendingAvatars = computed(() => {
        const target = targetContentTags.value;
        return ownAvatars.value.filter((avatar) => {
            if (!selectedAvatarIds.value.has(avatar.id)) {
                return false;
            }
            const current = getContentTags(avatar);
            return current.length !== target.length || !target.every((tag) => current.includes(tag));
        });
    });

    /**
     * @param {string} tag
     * @param {boolean} checked
     */
    function toggleContentTag(tag, checked) {
        const tags = selectedContentTags.value.filter((selected) => selected !== tag);
        if (checked) {
            tags.push(tag);
        }
        selectedContentTags.value = tags;
    }

    /**
     * @param {string} avatarId
     */
    function toggleAvatarSelection(avatarId) {
        const ids = new Set(selectedAvatarIds.value);
        if (ids.has(avatarId)) {
            ids.delete(avatarId);
        } else {
            ids.add(avatarId);
        }
        selectedAvatarIds.value = ids;
    }

    function toggleSelectVisible() {
        const ids = new Set(selectedAvatarIds.value);
        const deselect = allVisibleSelected.value;
        for (const avatar of visibleAvatars.value) {
            if (deselect) {
                ids.delete(avatar.id);
            } else {
                ids.add(avatar.id);
            }
        }
        selectedAvatarIds.value = ids;
    }

    function closeSetAvatarTagsDialog() {
        emit('update:setAvatarTagsDialog', {
            ...props.setAvatarTagsDialog,
            visible: false
        });
    }

    async function saveSetAvatarTagsDialog() {
        if (saving.value) {
            return;
        }
        const avatars = pendingAvatars.value.slice();
        const target = targetContentTags.value;
        let skipped = 0;
        saving.value = true;
        saveProgress.value = 0;
        saveTotal.value = avatars.length;
        try {
            for (const avatar of avatars) {
                if (!props.setAvatarTagsDialog.visible) {
                    return;
                }
                const tags = [...target, ...(avatar.tags ?? []).filter((tag) => !tag.startsWith('content_'))];
                try {
                    const args = await avatarRequest.saveAvatar({ id: avatar.id, tags });
                    applyAvatar(args.json);
                    deselectAvatar(avatar.id);
                } catch (err) {
                    if (err?.status !== 404) {
                        throw err;
                    }
                    console.warn('Skipping deleted avatar', avatar.id);
                    removeDeletedAvatar(avatar.id);
                    skipped++;
                }
                saveProgress.value++;
            }
            if (skipped) {
                toast.warning(t('dialog.set_avatar_tags.skipped_deleted', { count: skipped }));
            }
            toast.success(t('dialog.set_avatar_tags.save_complete', { count: saveProgress.value - skipped }));
        } catch (err) {
            console.error(err);
            toast.error(t('dialog.set_avatar_tags.save_paused'));
        } finally {
            saving.value = false;
        }
    }
</script>
