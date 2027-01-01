<template>
    <Dialog :open="open" @update:open="handleOpenChange">
        <DialogContent class="x-dialog sm:max-w-180 max-h-[85vh] overflow-hidden p-0 gap-0 flex flex-col">
            <DialogHeader class="px-6 pt-6 pb-4">
                <DialogTitle>{{ t('dialog.world_edit.header') }}</DialogTitle>
            </DialogHeader>

            <div class="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-6 py-2">
                <FieldGroup class="gap-4">
                    <Field>
                        <FieldLabel>{{ t('dialog.world_edit.image') }}</FieldLabel>
                        <FieldContent class="space-y-2">
                            <img
                                v-if="worldDialog.ref.thumbnailImageUrl"
                                :src="worldDialog.ref.thumbnailImageUrl"
                                :alt="t('dialog.world_edit.image')"
                                class="h-36 w-48 rounded-md object-cover" />
                            <div>
                                <Button variant="outline" size="sm" :disabled="saving" @click="imageInput?.click()">
                                    {{ t('dialog.world_edit.change_image') }}
                                </Button>
                            </div>
                            <FieldDescription class="text-xs">
                                {{ t('dialog.change_content_image.description') }}
                            </FieldDescription>
                            <input
                                ref="imageInput"
                                type="file"
                                accept="image/*"
                                class="hidden"
                                @change="onImageFileChange" />
                        </FieldContent>
                    </Field>

                    <Field>
                        <FieldLabel>{{ t('dialog.world_edit.name') }}</FieldLabel>
                        <FieldContent>
                            <InputGroupField v-model="form.name" size="sm" :disabled="saving" />
                            <FieldError v-if="errors.name">{{ t('dialog.world_edit.invalid_name') }}</FieldError>
                        </FieldContent>
                    </Field>

                    <Field>
                        <FieldLabel>{{ t('dialog.world.info.description') }}</FieldLabel>
                        <FieldContent>
                            <InputGroupTextareaField v-model="form.description" :rows="4" :disabled="saving" />
                        </FieldContent>
                    </Field>

                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field>
                            <FieldLabel>{{ t('dialog.world.info.capacity') }}</FieldLabel>
                            <FieldContent>
                                <InputGroupField
                                    v-model="form.capacity"
                                    type="number"
                                    min="1"
                                    size="sm"
                                    :disabled="saving" />
                                <FieldError v-if="errors.capacity">
                                    {{ t('dialog.world_edit.invalid_capacity') }}
                                </FieldError>
                                <FieldDescription v-else class="text-xs">
                                    {{ t('dialog.world_edit.capacity_hint') }}
                                </FieldDescription>
                            </FieldContent>
                        </Field>
                        <Field>
                            <FieldLabel>{{ t('dialog.world_edit.recommended_capacity') }}</FieldLabel>
                            <FieldContent>
                                <InputGroupField
                                    v-model="form.recommendedCapacity"
                                    type="number"
                                    min="1"
                                    size="sm"
                                    :disabled="saving" />
                                <FieldError v-if="errors.recommendedCapacity">
                                    {{ t('dialog.world_edit.invalid_capacity') }}
                                </FieldError>
                                <FieldDescription v-else class="text-xs">
                                    {{ t('dialog.world_edit.recommended_capacity_hint') }}
                                </FieldDescription>
                            </FieldContent>
                        </Field>
                    </div>

                    <Field>
                        <FieldLabel>{{ t('dialog.world.info.youtube_preview') }}</FieldLabel>
                        <FieldContent>
                            <InputGroupField
                                v-model="form.previewYoutubeId"
                                size="sm"
                                :placeholder="t('dialog.world_edit.youtube_preview_placeholder')"
                                :disabled="saving" />
                            <FieldError v-if="errors.previewYoutubeId">
                                {{ t('dialog.world_edit.invalid_youtube_preview') }}
                            </FieldError>
                        </FieldContent>
                    </Field>

                    <Field>
                        <FieldLabel>{{ t('dialog.set_world_tags.author_tags') }}</FieldLabel>
                        <FieldContent>
                            <InputGroupTextareaField
                                v-model="form.authorTags"
                                :rows="2"
                                input-class="resize-none"
                                :disabled="saving" />
                        </FieldContent>
                    </Field>

                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field v-for="group in worldEditOptionGroups" :key="group.labelKey">
                            <FieldLabel>{{ t(group.labelKey) }}</FieldLabel>
                            <FieldContent>
                                <label
                                    v-for="option in group.options"
                                    :key="option.key"
                                    class="inline-flex items-center gap-2">
                                    <Checkbox v-model="form.options[option.key]" :disabled="saving" />
                                    <span>{{ t(option.labelKey) }}</span>
                                </label>
                            </FieldContent>
                        </Field>
                    </div>

                    <Field>
                        <FieldLabel>{{ t('dialog.set_world_tags.ai_disclosure') }}</FieldLabel>
                        <FieldContent>
                            <InputGroupTextareaField
                                v-model="form.aiDisclosure"
                                :rows="2"
                                input-class="resize-none"
                                :disabled="saving" />
                        </FieldContent>
                    </Field>

                    <Field>
                        <FieldLabel>{{ t('dialog.allowed_video_player_domains.header') }}</FieldLabel>
                        <FieldContent class="space-y-2">
                            <InputGroupAction
                                v-for="(_, index) in form.urlList"
                                :key="index"
                                v-model="form.urlList[index]"
                                size="sm"
                                :disabled="saving">
                                <template #actions>
                                    <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        :disabled="saving"
                                        :ariaLabel="t('common.actions.delete')"
                                        @click="form.urlList.splice(index, 1)">
                                        <Trash2 class="size-4" />
                                    </Button>
                                </template>
                            </InputGroupAction>
                            <div>
                                <Button variant="outline" size="sm" :disabled="saving" @click="form.urlList.push('')">
                                    {{ t('dialog.allowed_video_player_domains.add_domain') }}
                                </Button>
                            </div>
                        </FieldContent>
                    </Field>

                    <Field>
                        <FieldLabel>{{ t('dialog.world_edit.publishing') }}</FieldLabel>
                        <FieldContent class="space-y-2">
                            <div>
                                <Button
                                    v-if="isPublished"
                                    variant="outline"
                                    size="sm"
                                    :disabled="saving"
                                    @click="emit('unpublish')">
                                    {{ t('dialog.world.actions.unpublish') }}
                                </Button>
                                <Button v-else variant="outline" size="sm" :disabled="saving" @click="emit('publish')">
                                    {{ t('dialog.world_edit.publish_to_labs') }}
                                </Button>
                            </div>
                            <FieldDescription v-if="!isPublished" class="text-xs">
                                {{ t('dialog.world_edit.publish_hint') }}
                            </FieldDescription>
                        </FieldContent>
                    </Field>
                </FieldGroup>
            </div>

            <DialogFooter class="px-6 py-4">
                <Button variant="secondary" :disabled="saving" @click="closeDialog">
                    {{ t('common.actions.cancel') }}
                </Button>
                <Button :disabled="!canSave" @click="saveWorld">
                    {{ saving ? t('dialog.world_edit.saving') : t('dialog.world_edit.save') }}
                </Button>
            </DialogFooter>

            <ImageCropDialog
                :open="cropDialogOpen"
                :title="t('dialog.change_content_image.world')"
                :aspect-ratio="4 / 3"
                :file="cropDialogFile"
                @update:open="cropDialogOpen = $event"
                @confirm="onCropConfirm" />
        </DialogContent>
    </Dialog>
</template>

<script setup>
    import { computed, ref, watch } from 'vue';
    import { Trash2 } from 'lucide-vue-next';
    import { storeToRefs } from 'pinia';
    import { toast } from 'vue-sonner';
    import { useI18n } from 'vue-i18n';

    import { Button } from '@/components/ui/button';
    import { Checkbox } from '@/components/ui/checkbox';
    import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
    import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
    import { InputGroupAction, InputGroupField, InputGroupTextareaField } from '@/components/ui/input-group';

    import { worldRequest } from '../../../api';
    import {
        handleImageUploadInput,
        resizeImageToFitLimits,
        uploadImageLegacy
    } from '../../../coordinators/imageUploadCoordinator';
    import { readFileAsBase64, withUploadTimeout } from '../../../shared/utils/imageUpload';
    import { useWorldStore } from '../../../stores';
    import {
        createWorldEditForm,
        getWorldEditChanges,
        getWorldEditErrors,
        worldEditOptionGroups
    } from './worldEditForm';
    import ImageCropDialog from '../ImageCropDialog.vue';

    const open = defineModel('open', { type: Boolean, required: true });
    const emit = defineEmits(['publish', 'unpublish']);

    const { t } = useI18n();
    const { worldDialog } = storeToRefs(useWorldStore());

    const initialForm = ref(createWorldEditForm({}));
    const form = ref(createWorldEditForm({}));
    const saving = ref(false);
    const imageInput = ref(null);
    const cropDialogOpen = ref(false);
    const cropDialogFile = ref(null);

    const changes = computed(() => getWorldEditChanges(initialForm.value, form.value));
    const errors = computed(() => getWorldEditErrors(changes.value));
    const canSave = computed(() => !saving.value && !Object.values(errors.value).some(Boolean));
    const isPublished = computed(() => {
        const tags = worldDialog.value.ref.tags ?? [];
        return tags.includes('system_approved') || tags.includes('system_labs');
    });

    watch(open, (isOpen) => {
        if (isOpen) {
            initialForm.value = createWorldEditForm(worldDialog.value.ref);
            form.value = createWorldEditForm(worldDialog.value.ref);
        }
    });

    function closeDialog() {
        if (!saving.value) {
            open.value = false;
        }
    }

    function handleOpenChange(isOpen) {
        if (!isOpen) {
            closeDialog();
        }
    }

    async function saveWorld() {
        if (!canSave.value) {
            return;
        }
        if (Object.keys(changes.value).length === 0) {
            closeDialog();
            return;
        }
        saving.value = true;
        try {
            await worldRequest.saveWorld({ id: worldDialog.value.id, ...changes.value });
            toast.success(t('dialog.world_edit.success'));
            open.value = false;
        } catch (error) {
            console.error('Failed to save world:', error);
        } finally {
            saving.value = false;
        }
    }

    function onImageFileChange(e) {
        const { file, clearInput } = handleImageUploadInput(e, {
            inputSelector: () => imageInput.value,
            tooLargeMessage: () => t('message.file.too_large'),
            invalidTypeMessage: () => t('message.file.not_image')
        });
        if (!file) {
            return;
        }
        clearInput();
        cropDialogFile.value = file;
        cropDialogOpen.value = true;
    }

    async function uploadWorldImage(blob) {
        const { id, imageUrl } = worldDialog.value.ref;
        const base64Body = await readFileAsBase64(blob);
        const base64File = await resizeImageToFitLimits(base64Body);
        await uploadImageLegacy('world', { entityId: id, imageUrl, base64File, blob });
    }

    async function onCropConfirm(blob) {
        try {
            await withUploadTimeout(uploadWorldImage(blob));
            toast.success(t('message.upload.success'));
        } catch (error) {
            console.error('World image upload process failed:', error);
            toast.error(t('message.upload.error'));
        } finally {
            cropDialogOpen.value = false;
        }
    }
</script>
