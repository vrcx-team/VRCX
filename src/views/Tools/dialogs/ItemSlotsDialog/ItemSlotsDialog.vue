<template>
    <Dialog v-model:open="isOpen">
        <DialogContent
            class="flex max-h-[85vh] flex-col sm:max-w-4xl"
            :show-close-button="false"
            @open-auto-focus.prevent>
            <DialogHeader>
                <DialogTitle>{{ t(`${i18nPrefix}.header`) }}</DialogTitle>
            </DialogHeader>

            <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
                <Alert v-if="isGameRunning" variant="warning">
                    <Lock />
                    <AlertDescription>{{ t(`${i18nPrefix}.game_running_locked`) }}</AlertDescription>
                </Alert>

                <DragDropProvider @dragEnd="onDragEnd">
                    <div class="flex flex-wrap justify-center gap-6">
                        <SlotRadialGroup
                            v-for="(group, g) in groups"
                            :key="g"
                            :group="group"
                            :group-index="g"
                            :max-slots="MAX_SLOTS_PER_GROUP"
                            :get-entry="getEntry"
                            :kind="kind"
                            :unknown-label="t(`${i18nPrefix}.unknown_item`)"
                            :over-limit-label="t(`${i18nPrefix}.over_limit`)"
                            :disabled="isGameRunning"
                            @rename="renameGroup(g, $event)" />
                    </div>

                    <div v-for="section in paletteSections" :key="section.key" class="flex flex-col gap-2">
                        <span class="text-sm font-medium">{{ section.label }}</span>
                        <div class="grid gap-2" style="grid-template-columns: repeat(auto-fill, minmax(64px, 1fr))">
                            <SlotPaletteItem
                                v-for="item in section.items"
                                :key="item.id"
                                :item="item"
                                :kind="kind"
                                :disabled="isGameRunning" />
                        </div>
                    </div>
                </DragDropProvider>
            </div>

            <DialogFooter>
                <Button variant="outline" size="sm" class="sm:mr-auto" :disabled="isLoading" @click="reload(true)">
                    <RefreshCw :class="{ 'animate-spin': isLoading }" />
                    {{ t('common.actions.refresh') }}
                </Button>
                <Button variant="secondary" size="sm" @click="isOpen = false">
                    {{ t('common.actions.cancel') }}
                </Button>
                <Button size="sm" :disabled="!canSave" @click="save">
                    {{ t(`${i18nPrefix}.save`) }}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
</template>

<script setup>
    import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
    import { Lock, RefreshCw } from 'lucide-vue-next';
    import { computed, ref, watch } from 'vue';
    import { Alert, AlertDescription } from '@/components/ui/alert';
    import { Button } from '@/components/ui/button';
    import { DragDropProvider } from '@dnd-kit/vue';
    import { Feedback } from '@dnd-kit/dom';
    import { storeToRefs } from 'pinia';
    import { toast } from 'vue-sonner';
    import { useI18n } from 'vue-i18n';

    import { useGalleryStore, useGameStore, useUserStore } from '../../../../stores';

    import SlotPaletteItem from './SlotPaletteItem.vue';
    import SlotRadialGroup from './SlotRadialGroup.vue';

    const MAX_SLOTS_PER_GROUP = 9;
    const GROUP_COUNT = 3;

    const KIND_CONFIG = {
        emoji: { registryGroup: 'Emojis', table: 'emojiTable', refresh: 'refreshEmojiTable' },
        sticker: { registryGroup: 'Stickers', table: 'stickerTable', refresh: 'refreshStickerTable' }
    };

    const props = defineProps({
        kind: { type: String, required: true, validator: (value) => value === 'emoji' || value === 'sticker' }
    });

    const isOpen = defineModel('open', { type: Boolean, default: false });

    const { t } = useI18n();

    const gameStore = useGameStore();
    const { isGameRunning } = storeToRefs(gameStore);
    const { currentUser } = storeToRefs(useUserStore());
    const galleryStore = useGalleryStore();

    const config = computed(() => KIND_CONFIG[props.kind]);
    const i18nPrefix = computed(() => `dialog.gallery_icons.${props.kind}_slots`);
    const itemTable = computed(() => galleryStore[config.value.table]);

    const groups = ref(createDefaultGroups());
    const isDirty = ref(false);
    const isLoading = ref(false);

    const itemById = computed(() => new Map(itemTable.value.map((item) => [item.id, item])));

    const paletteSections = computed(() =>
        [
            {
                key: 'ugc',
                label: t(`${i18nPrefix.value}.your_items`),
                items: itemTable.value.filter((item) => item.isUgc)
            },
            {
                key: 'vrc',
                label: t(`${i18nPrefix.value}.vrchat_items`),
                items: itemTable.value.filter((item) => !item.isUgc)
            }
        ].filter((section) => section.items.length)
    );

    const canSave = computed(
        () =>
            isDirty.value &&
            !isGameRunning.value &&
            groups.value.every((group) => group.ids.length <= MAX_SLOTS_PER_GROUP)
    );

    watch(isOpen, (open) => {
        if (open) {
            reload(false);
        }
    });

    watch(isGameRunning, (running, wasRunning) => {
        if (wasRunning && !running && isOpen.value) {
            loadGroups();
        }
    });

    function createDefaultGroups() {
        return Array.from({ length: GROUP_COUNT }, (_, i) => ({ name: `Custom ${i + 1}`, ids: [] }));
    }

    function getGroupKey(index) {
        return `${currentUser.value.id}_UI.${config.value.registryGroup}.CustomGroup${index}`;
    }

    function parseGroup(value, index) {
        const fallback = { name: `Custom ${index + 1}`, ids: [] };
        if (!value) {
            return fallback;
        }
        try {
            const parsed = JSON.parse(String(value).replace(/\0+$/, ''));
            const ids = Array.isArray(parsed?.ids) ? parsed.ids : [];
            return { name: parsed?.name || fallback.name, ids: [...new Set(ids)] };
        } catch (error) {
            console.error(`Failed to parse ${props.kind} group`, index, error);
            return fallback;
        }
    }

    async function loadGroups() {
        const values = await Promise.all(
            groups.value.map((_, index) => gameStore.getVRChatRegistryKey(getGroupKey(index)))
        );
        groups.value = values.map(parseGroup);
        isDirty.value = false;
    }

    async function reload(refreshItems) {
        isLoading.value = true;
        try {
            const itemRefresh = refreshItems || !itemTable.value.length ? galleryStore[config.value.refresh]() : null;
            await Promise.all([loadGroups(), itemRefresh]);
        } finally {
            isLoading.value = false;
        }
    }

    function getEntry(id) {
        return itemById.value.get(id) ?? null;
    }

    function updateGroups(mutate) {
        const next = groups.value.map((group) => ({ ...group, ids: [...group.ids] }));
        mutate(next);
        groups.value = next;
        isDirty.value = true;
    }

    function canPlace(groupIndex, id, index) {
        const { ids } = groups.value[groupIndex];
        return !ids.includes(id) && (index !== undefined || ids.length < MAX_SLOTS_PER_GROUP);
    }

    function place(ids, id, index) {
        if (index === undefined) {
            ids.push(id);
        } else {
            ids.splice(index, 1, id);
        }
    }

    function removeItem(groupIndex, index) {
        if (isGameRunning.value) {
            return;
        }
        updateGroups((next) => next[groupIndex].ids.splice(index, 1));
    }

    function renameGroup(groupIndex, name) {
        if (isGameRunning.value) {
            return;
        }
        updateGroups((next) => {
            next[groupIndex].name = name;
        });
    }

    function onDragEnd(event, manager) {
        const accepted = !event.canceled && !isGameRunning.value && applyDrop(event.operation);
        manager.registry.plugins.get(Feedback).dropAnimation = accepted ? null : undefined;
    }

    function applyDrop({ source, target }) {
        if (!source) {
            return false;
        }
        if (!target) {
            if (source.data.itemId) {
                return false;
            }
            removeItem(source.data.group, source.data.index);
            return true;
        }
        const { group: to, index: targetIndex } = target.data;
        if (source.data.itemId) {
            if (!canPlace(to, source.data.itemId, targetIndex)) {
                return false;
            }
            updateGroups((next) => place(next[to].ids, source.data.itemId, targetIndex));
            return true;
        }
        const { group: from, index: fromIndex } = source.data;
        const id = groups.value[from].ids[fromIndex];
        if (to === from) {
            const toIndex = targetIndex ?? groups.value[to].ids.length - 1;
            if (toIndex === fromIndex) {
                return false;
            }
            updateGroups((next) => {
                next[from].ids.splice(fromIndex, 1);
                next[to].ids.splice(toIndex, 0, id);
            });
            return true;
        }
        if (!canPlace(to, id, targetIndex)) {
            return false;
        }
        updateGroups((next) => {
            next[from].ids.splice(fromIndex, 1);
            place(next[to].ids, id, targetIndex);
        });
        return true;
    }

    async function save() {
        if (isGameRunning.value) {
            toast.error(t(`${i18nPrefix.value}.game_running_locked`));
            return;
        }
        try {
            for (const [index, group] of groups.value.entries()) {
                const name = group.name.trim() || `Custom ${index + 1}`;
                const value = JSON.stringify({ name, ids: group.ids });
                const success = await AppApi.SetVRChatRegistryKey(getGroupKey(index), value, 3);
                if (success === false) {
                    throw new Error(`Failed to write ${getGroupKey(index)}`);
                }
            }
            isDirty.value = false;
            isOpen.value = false;
            toast.success(t(`${i18nPrefix.value}.saved`));
        } catch (error) {
            console.error(error);
            toast.error(t(`${i18nPrefix.value}.save_failed`));
        }
    }
</script>
