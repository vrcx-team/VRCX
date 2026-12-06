<template>
    <Dialog v-model:open="isOpen">
        <DialogContent class="sm:max-w-xl" @open-auto-focus.prevent>
            <DialogHeader>
                <DialogTitle>{{ t(`dialog.gallery_icons.${kind}_upload.header`) }}</DialogTitle>
            </DialogHeader>

            <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="selectFile" />

            <div class="flex flex-col gap-4">
                <button
                    type="button"
                    class="relative mx-auto flex cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border-2 border-dashed p-2 text-center text-sm text-muted-foreground hover:bg-accent"
                    :class="{ 'border-primary bg-accent': isDragOver, 'border-solid p-0': previewUrl }"
                    :style="{ width: `${previewWidth}px`, height: `${PREVIEW_SIZE}px` }"
                    @click="fileInput?.click()"
                    @dragover.prevent="isDragOver = true"
                    @dragleave="isDragOver = false"
                    @drop.prevent="selectFile">
                    <div v-if="previewUrl && isAnimated" class="absolute inset-0 overflow-hidden">
                        <div :key="animationKey" class="absolute top-0 left-0" :style="animatedPreviewStyle"></div>
                    </div>
                    <img
                        v-else-if="previewUrl"
                        :src="staticPreviewUrl"
                        class="absolute inset-0 size-full object-cover" />
                    <template v-else>
                        <ImagePlus class="size-6" />
                        <span>{{ t('dialog.gallery_icons.upload_drop_hint') }}</span>
                    </template>
                </button>

                <template v-if="isPrint">
                    <InputGroupTextareaField
                        v-model="printUploadNote"
                        :rows="1"
                        :maxlength="32"
                        :placeholder="t('dialog.gallery_icons.note')"
                        input-class="resize-none min-h-0" />
                    <label class="inline-flex items-center gap-2 text-sm">
                        <Checkbox v-model="printCropBorder" />
                        <span>{{ t('dialog.gallery_icons.crop_print_border') }}</span>
                    </label>
                </template>

                <div v-if="isEmoji" class="flex flex-col gap-1.5">
                    <span class="text-sm font-medium">{{ t('dialog.gallery_icons.emoji_animation_styles') }}</span>
                    <VirtualCombobox
                        v-model="animationStyle"
                        :groups="stylePickerGroups"
                        :placeholder="t('dialog.gallery_icons.emoji_animation_styles')"
                        :search-placeholder="t('dialog.gallery_icons.emoji_animation_styles')"
                        :clearable="false"
                        :close-on-select="true">
                        <template #item="{ item, selected }">
                            <div class="flex w-full items-center gap-2">
                                <TooltipWrapper side="left" :side-offset="8" content-class="p-1">
                                    <div class="h-10 w-10 shrink-0 overflow-hidden rounded-sm bg-black/5">
                                        <img
                                            class="h-full w-full object-cover"
                                            :src="`${emojiAnimationStyleUrl}${item.fileName}`"
                                            loading="lazy" />
                                    </div>
                                    <template #content>
                                        <div class="flex flex-col items-center gap-1">
                                            <img
                                                class="size-64 rounded-sm object-cover"
                                                :src="`${emojiAnimationStyleUrl}${item.fileName}`" />
                                            <span class="text-sm" v-text="item.label"></span>
                                        </div>
                                    </template>
                                </TooltipWrapper>
                                <span class="truncate text-sm" v-text="item.label"></span>
                                <span v-if="selected" class="ml-auto opacity-70">✓</span>
                            </div>
                        </template>
                    </VirtualCombobox>
                </div>

                <label v-if="isEmoji" class="inline-flex items-center gap-2 text-sm">
                    <Checkbox v-model="isAnimated" />
                    <span>{{ t('dialog.gallery_icons.emoji_animation_type') }}</span>
                </label>

                <div v-if="isAnimated" class="flex flex-col gap-3 rounded-lg border p-3">
                    <span class="text-sm text-muted-foreground">{{ t('dialog.gallery_icons.flipbook_info') }}</span>
                    <div class="grid grid-cols-2 gap-3">
                        <div class="flex flex-col gap-1.5">
                            <span class="text-sm">{{ t('dialog.gallery_icons.emoji_animation_fps') }}</span>
                            <NumberField
                                v-model="fps"
                                :min="1"
                                :max="64"
                                :step="1"
                                :format-options="{ maximumFractionDigits: 0 }">
                                <NumberFieldContent>
                                    <NumberFieldDecrement />
                                    <NumberFieldInput />
                                    <NumberFieldIncrement />
                                </NumberFieldContent>
                            </NumberField>
                        </div>
                        <div class="flex flex-col gap-1.5">
                            <span class="text-sm">{{ t('dialog.gallery_icons.emoji_animation_frame_count') }}</span>
                            <NumberField
                                v-model="frameCount"
                                :min="2"
                                :max="64"
                                :step="1"
                                :format-options="{ maximumFractionDigits: 0 }">
                                <NumberFieldContent>
                                    <NumberFieldDecrement />
                                    <NumberFieldInput />
                                    <NumberFieldIncrement />
                                </NumberFieldContent>
                            </NumberField>
                        </div>
                    </div>
                    <TooltipWrapper side="top" :content="t('dialog.gallery_icons.emoji_loop_pingpong_tooltip')">
                        <label class="inline-flex items-center gap-2 text-sm self-start">
                            <Checkbox v-model="isPingPong" />
                            <span>{{ t('dialog.gallery_icons.emoji_loop_pingpong') }}</span>
                        </label>
                    </TooltipWrapper>
                    <Button
                        size="sm"
                        variant="outline"
                        class="self-start"
                        @click="openExternalLink('https://vrcemoji.com')">
                        {{ t('dialog.gallery_icons.create_animated_emoji') }}
                    </Button>
                </div>
            </div>

            <DialogFooter>
                <Button variant="secondary" size="sm" @click="isOpen = false">
                    {{ t('common.actions.cancel') }}
                </Button>
                <Button
                    v-if="!isAnimated"
                    variant="outline"
                    size="sm"
                    :disabled="!selectedFile || isUploading"
                    @click="cropDialogOpen = true">
                    <Crop />
                    {{ t('dialog.gallery_icons.upload_crop') }}
                </Button>
                <Button size="sm" :disabled="!selectedFile || isUploading" @click="upload">
                    <Upload />
                    {{ t('dialog.gallery_icons.upload') }}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

    <ImageCropDialog
        :open="cropDialogOpen"
        :title="t('dialog.gallery_icons.upload_crop')"
        :aspect-ratio="aspectRatio"
        :file="selectedFile"
        @update:open="cropDialogOpen = $event"
        @confirm="applyCrop" />
</template>

<script setup>
    import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
    import {
        NumberField,
        NumberFieldContent,
        NumberFieldDecrement,
        NumberFieldIncrement,
        NumberFieldInput
    } from '@/components/ui/number-field';
    import { Crop, ImagePlus, Upload } from 'lucide-vue-next';
    import { computed, onBeforeUnmount, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Checkbox } from '@/components/ui/checkbox';
    import { InputGroupTextareaField } from '@/components/ui/input-group';
    import { VirtualCombobox } from '@/components/ui/virtual-combobox';
    import { toast } from 'vue-sonner';
    import { storeToRefs } from 'pinia';
    import { useI18n } from 'vue-i18n';

    import { emojiAnimationStyleList, emojiAnimationStyleUrl } from '../../../shared/constants';
    import { readFileAsBase64, withUploadTimeout } from '../../../shared/utils/imageUpload';
    import { handleImageUploadInput } from '../../../coordinators/imageUploadCoordinator';
    import { generateEmojiStyle, openExternalLink } from '../../../shared/utils';
    import { useGalleryStore } from '../../../stores';
    import { vrcPlusImageRequest } from '../../../api';

    import ImageCropDialog from '../../../components/dialogs/ImageCropDialog.vue';
    import TooltipWrapper from '@/components/ui/tooltip/TooltipWrapper.vue';

    const props = defineProps({
        kind: {
            type: String,
            required: true,
            validator: (value) => ['emoji', 'sticker', 'print'].includes(String(value))
        }
    });

    const isOpen = defineModel('open', { type: Boolean, default: false });

    const { t } = useI18n();
    const galleryStore = useGalleryStore();
    const { refreshEmojiTable, refreshStickerTable } = galleryStore;
    const { printTable, printUploadNote, printCropBorder } = storeToRefs(galleryStore);

    const fileInput = ref(null);
    const selectedFile = ref(null);
    const previewUrl = ref('');
    const croppedBlob = ref(null);
    const croppedUrl = ref('');
    const isDragOver = ref(false);
    const isUploading = ref(false);
    const cropDialogOpen = ref(false);

    const animationStyle = ref('Stop');
    const isAnimated = ref(false);
    const fps = ref(15);
    const frameCount = ref(4);
    const isPingPong = ref(false);

    const PREVIEW_SIZE = 192;

    const isEmoji = computed(() => props.kind === 'emoji');
    const isPrint = computed(() => props.kind === 'print');
    const aspectRatio = computed(() => (isPrint.value ? 16 / 9 : 1));
    const previewWidth = computed(() => Math.round(PREVIEW_SIZE * aspectRatio.value));

    const animatedPreviewStyle = computed(() =>
        generateEmojiStyle(
            previewUrl.value,
            fps.value || 1,
            frameCount.value || 2,
            isPingPong.value ? 'pingpong' : 'linear',
            PREVIEW_SIZE - 4
        )
    );

    const staticPreviewUrl = computed(() => croppedUrl.value || previewUrl.value);

    const animationKey = computed(() => `${fps.value}:${frameCount.value}:${isPingPong.value}`);

    const stylePickerGroups = computed(() => [
        {
            key: 'emojiAnimationStyles',
            label: t('dialog.gallery_icons.emoji_animation_styles'),
            items: Object.entries(emojiAnimationStyleList).map(([styleName, fileName]) => ({
                value: styleName,
                label: styleName,
                search: styleName,
                fileName
            }))
        }
    ]);

    watch(isOpen, (open) => {
        if (!open) {
            setSelectedFile(null);
        }
    });

    watch(
        () => props.kind,
        () => {
            isAnimated.value = false;
        }
    );

    onBeforeUnmount(() => setSelectedFile(null));

    function setSelectedFile(file) {
        if (previewUrl.value) {
            URL.revokeObjectURL(previewUrl.value);
        }
        setCroppedBlob(null);
        selectedFile.value = file;
        previewUrl.value = file ? URL.createObjectURL(file) : '';
    }

    function setCroppedBlob(blob) {
        if (croppedUrl.value) {
            URL.revokeObjectURL(croppedUrl.value);
        }
        croppedBlob.value = blob;
        croppedUrl.value = blob ? URL.createObjectURL(blob) : '';
    }

    function applyCrop(blob) {
        setCroppedBlob(blob === selectedFile.value ? null : blob);
        cropDialogOpen.value = false;
    }

    function selectFile(event) {
        isDragOver.value = false;
        const { file, clearInput } = handleImageUploadInput(event, {
            inputSelector: () => fileInput.value,
            tooLargeMessage: () => t('message.file.too_large'),
            invalidTypeMessage: () => t('message.file.not_image')
        });
        clearInput();
        if (!file) {
            return;
        }
        setSelectedFile(file);
        if (isEmoji.value) {
            applyOptionsFromFileName(file.name);
        }
    }

    function applyOptionsFromFileName(fileName) {
        const parts = fileName.replace(/\.[^/.]+$/, '').split('_');
        for (const part of parts) {
            if (part.endsWith('animationStyle')) {
                const style = part.replace('animationStyle', '').toLowerCase();
                const match = Object.keys(emojiAnimationStyleList).find((name) => name.toLowerCase() === style);
                if (match) {
                    animationStyle.value = match;
                }
                isAnimated.value = false;
            }
            if (part.endsWith('frames')) {
                isAnimated.value = true;
                frameCount.value = parseInt(part.replace('frames', ''));
            }
            if (part.endsWith('fps')) {
                fps.value = parseInt(part.replace('fps', ''));
            }
            if (part.endsWith('loopStyle')) {
                isPingPong.value = part.replace('loopStyle', '').toLowerCase() === 'pingpong';
            }
        }
    }

    function buildEmojiUploadParams() {
        /** @type {Omit<NonNullable<import('vrchat').UploadImage['body']>, 'file'>} */
        const params = {
            tag: isAnimated.value ? 'emojianimated' : 'emoji',
            animationStyle: /** @type {import('vrchat').ImageAnimationStyle} */ (animationStyle.value.toLowerCase()),
            maskTag: 'square'
        };
        if (isAnimated.value) {
            params.frames = frameCount.value;
            params.framesOverTime = fps.value;
        }
        if (isAnimated.value && isPingPong.value) {
            params.loopStyle = 'pingpong';
        }
        return params;
    }

    async function uploadPrint(base64Body) {
        const date = new Date();
        date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
        const params = {
            note: printUploadNote.value,
            timestamp: date.toISOString().slice(0, 19)
        };
        const args = await vrcPlusImageRequest.uploadPrint(base64Body, printCropBorder.value, params);
        if (printTable.value.length > 0) {
            printTable.value.unshift(args.json);
        }
    }

    async function upload() {
        const blob = isAnimated.value ? selectedFile.value : (croppedBlob.value ?? selectedFile.value);
        isUploading.value = true;
        try {
            await withUploadTimeout(
                (async () => {
                    const base64Body = await readFileAsBase64(blob);
                    if (isEmoji.value) {
                        await vrcPlusImageRequest.uploadEmoji(base64Body, buildEmojiUploadParams());
                        refreshEmojiTable();
                    } else if (isPrint.value) {
                        await uploadPrint(base64Body);
                    } else {
                        await vrcPlusImageRequest.uploadSticker(base64Body, { tag: 'sticker', maskTag: 'square' });
                        refreshStickerTable();
                    }
                })()
            );
            toast.success(t('message.upload.success'));
            isOpen.value = false;
        } catch (error) {
            console.error(`Failed to upload ${props.kind}`, error);
            toast.error(t('message.upload.error'));
        } finally {
            isUploading.value = false;
        }
    }
</script>
