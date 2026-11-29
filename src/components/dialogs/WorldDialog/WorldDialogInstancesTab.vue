<template>
    <div>
        <div class="my-2 rounded-xl bg-(--profile-card) p-3">
            <div class="flex justify-between items-start mb-2 pb-2 border-b border-border">
                <div class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    {{ t('dialog.world.instances.header') }}
                </div>
                <div class="flex gap-1 items-center text-muted-foreground text-[12px]">
                    <span class="inline-flex items-center gap-1 leading-none">
                        <Globe2 class="size-3" />
                        {{ t('dialog.world.instances.public_count', { count: worldDialog.ref.publicOccupants }) }}
                    </span>
                    <span class="ml-2 inline-flex items-center gap-1 leading-none">
                        <LockKeyhole class="size-3" />
                        {{
                            t('dialog.world.instances.private_count', {
                                count: worldDialog.ref.privateOccupants
                            })
                        }}
                    </span>
                </div>
            </div>
            <div class="flex flex-col">
                <template v-for="room in worldDialog.rooms" :key="room.id">
                    <div v-if="isRoomVisible(room)" class="py-1 first:pt-0 last:pb-0">
                        <div class="flex items-center gap-2">
                            <div class="flex min-w-0 flex-1 items-center gap-2">
                                <InstanceCategory :location="room.tag" :instance="room.ref" />
                                <InstanceName
                                    class="text-sm"
                                    :location-object="room.$location"
                                    :display-name="room.ref.displayName"
                                    :current-user-id="currentUser.id"
                                    :world-dialog-short-name="worldDialog.$location.shortName" />
                                <InstanceCreator
                                    v-if="room.$location.userId"
                                    :user-id="room.$location.userId"
                                    :user="room.$location.user" />
                                <InstanceGroup v-else-if="room.$location.groupId" :group-id="room.$location.groupId" />
                            </div>
                            <InstanceInfo
                                class="shrink-0 flex-row-reverse text-sm"
                                :location="room.tag"
                                :instance="room.ref"
                                :friendcount="room.friendCount" />
                            <InstanceActionBar
                                :location="room.tag"
                                :shortname="room.$location.shortName"
                                :instance="room.ref"
                                :refresh-tooltip="t('dialog.world.instances.refresh_instance_info')"
                                :show-history="!!instanceJoinHistory.get(room.$location.tag)"
                                :history-tooltip="t('dialog.previous_instances.info')"
                                :on-refresh="() => refreshInstancePlayerCount(room.tag)"
                                :on-history="() => showPreviousInstancesInfoDialog(room.location)" />
                        </div>
                        <InstanceUserList class="mt-0.5" :users="room.users" :creator-id="room.$location.userId" />
                    </div>
                </template>
            </div>
        </div>
        <div
            v-if="worldDialog.ref.description && worldDialog.ref.name !== worldDialog.ref.description"
            class="my-2 text-xs rounded-xl bg-(--profile-card) p-3">
            <div class="flex justify-between pb-2 border-b border-border">
                <div class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    {{ t('dialog.world.info.description') }}
                </div>
                <Button
                    v-if="translationApi"
                    class="w-3 h-3 text-xs text-muted-foreground px-2"
                    size="icon-sm"
                    variant="ghost"
                    @click="translateDescription">
                    <Spinner v-if="isTranslating" class="size-1" />
                    <Languages v-else class="h-3 w-3" />
                </Button>
            </div>
            <div class="flex items-start">
                <span class="flex-1 break-words py-2">
                    {{ translatedDescription || worldDialog.ref.description }}
                </span>
            </div>
        </div>
        <div class="my-2 text-xs rounded-xl bg-(--profile-card) p-3">
            <div
                class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2 pb-2 border-b border-border">
                {{ t('dialog.world.info.memo') }}
            </div>
            <InputGroupTextareaField
                v-model="memo"
                class="text-xs"
                :rows="1"
                :autosize="true"
                :placeholder="t('dialog.world.info.memo_placeholder')"
                input-class="resize-none min-h-0"
                @change="onWorldMemoChange" />
        </div>
    </div>
</template>

<script setup>
    import { Globe2, Languages, LockKeyhole } from 'lucide-vue-next';
    import { Button } from '@/components/ui/button';
    import { InputGroupTextareaField } from '@/components/ui/input-group';
    import { Spinner } from '@/components/ui/spinner';
    import { storeToRefs } from 'pinia';
    import { ref, watch } from 'vue';
    import { useI18n } from 'vue-i18n';

    import { refreshInstancePlayerCount } from '../../../coordinators/instanceCoordinator';
    import {
        useAdvancedSettingsStore,
        useAppearanceSettingsStore,
        useInstanceStore,
        useUserStore,
        useWorldStore
    } from '../../../stores';

    import InstanceActionBar from '../../InstanceActionBar.vue';
    import InstanceCreator from '../../InstanceCreator.vue';
    import InstanceGroup from '../../InstanceGroup.vue';
    import InstanceCategory from '../../InstanceCategory.vue';
    import InstanceInfo from '../../InstanceInfo.vue';
    import InstanceName from '../../InstanceName.vue';
    import InstanceUserList from '../../InstanceUserList.vue';
    import { useWorldMemo } from './useWorldDialogInfo';

    const { t } = useI18n();

    const { isAgeGatedInstancesVisible, isClosedInstancesVisible } = storeToRefs(useAppearanceSettingsStore());

    function isRoomVisible(room) {
        const isAgeGated = room.ageGate || room.location?.includes('~ageGate');
        if (!isAgeGatedInstancesVisible.value && isAgeGated) return false;
        if (!isClosedInstancesVisible.value && room.ref?.closedAt) return false;
        return true;
    }

    const { bioLanguage, translationApi } = storeToRefs(useAdvancedSettingsStore());
    const { translateText } = useAdvancedSettingsStore();
    const { currentUser } = storeToRefs(useUserStore());
    const { worldDialog } = storeToRefs(useWorldStore());
    const { memo, onWorldMemoChange } = useWorldMemo(worldDialog);
    const { showPreviousInstancesInfoDialog } = useInstanceStore();
    const { instanceJoinHistory } = storeToRefs(useInstanceStore());

    const translatedDescription = ref('');
    const isTranslating = ref(false);

    async function translateDescription() {
        if (isTranslating.value) return;

        const description = worldDialog.value.ref.description;
        if (!description) return;

        if (translatedDescription.value) {
            translatedDescription.value = '';
            return;
        }

        isTranslating.value = true;
        try {
            const translated = await translateText(description, bioLanguage.value);
            if (!translated) {
                throw new Error('No translation returned');
            }

            translatedDescription.value = translated;
        } catch (error) {
            console.error('Translation failed:', error);
        } finally {
            isTranslating.value = false;
        }
    }

    watch(
        () => [worldDialog.value.id, worldDialog.value.ref?.description],
        () => {
            translatedDescription.value = '';
        }
    );
</script>
