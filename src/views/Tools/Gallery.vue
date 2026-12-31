<template>
    <div class="gallery-page x-container">
        <div class="flex items-center gap-2 ml-2">
            <Button variant="ghost" size="sm" class="mr-3" @click="goBack">
                <ArrowLeft />
                {{ t('nav_tooltip.tools') }}
            </Button>
            <span class="header">{{ t('view.tools.pictures.gallery') }}</span>
        </div>
        <TabsUnderline v-model="activeTab" :items="galleryTabs" :unmount-on-hide="false">
            <template #label-gallery>
                <span>
                    {{ t('dialog.gallery_icons.gallery') }}
                    <span class="text-xs ml-[5px]">
                        {{ galleryTable.length }}/{{ cachedPermissions.maxUserGallery }}
                    </span>
                </span>
            </template>
            <template #label-icons>
                <span>
                    {{ t('dialog.gallery_icons.icons') }}
                    <span class="text-xs ml-[5px]">
                        {{ VRCPlusIconsTable.length }}/{{ cachedPermissions.maxUserIcons }}
                    </span>
                </span>
            </template>
            <template #label-emojis>
                <span>
                    {{ t('dialog.gallery_icons.emojis') }}
                    <span class="text-xs ml-[5px]"> {{ ugcEmojiCount }}/{{ cachedPermissions.maxUserEmoji }} </span>
                </span>
            </template>
            <template #label-stickers>
                <span>
                    {{ t('dialog.gallery_icons.stickers') }}
                    <span class="text-xs ml-[5px]">
                        {{ ugcStickerCount }}/{{ cachedPermissions.maxUserStickers }}
                    </span>
                </span>
            </template>
            <template #label-prints>
                <span>
                    {{ t('dialog.gallery_icons.prints') }}
                    <span class="text-xs ml-[5px]">
                        {{ printTable.length }}/{{ cachedPermissions.maxUserPrints }}
                    </span>
                </span>
            </template>
            <template #label-inventory>
                <span>
                    {{ t('dialog.gallery_icons.inventory') }}
                    <span class="text-xs ml-[5px]">
                        {{ inventoryTabTable.length }}
                    </span>
                </span>
            </template>
            <template #gallery>
                <div @dragover.prevent @drop.prevent="handleDropGallery">
                    <input
                        id="GalleryUploadButton"
                        type="file"
                        accept="image/*"
                        @change="onFileChangeGallery"
                        style="display: none" />
                    <ButtonGroup>
                        <Button
                            variant="outline"
                            size="sm"
                            :disabled="galleryDialogGalleryLoading"
                            @click="refreshGalleryTable">
                            <RefreshCw :class="{ 'animate-spin': galleryDialogGalleryLoading }" />
                            {{ t('dialog.gallery_icons.refresh') }}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            :disabled="!isLocalUserVrcPlusSupporter || isUploading"
                            @click="displayGalleryUpload">
                            <Upload />
                            {{ t('dialog.gallery_icons.upload') }}
                        </Button>
                    </ButtonGroup>
                    <ItemGroup
                        class="grid gap-3 mt-3 transition-opacity"
                        :class="{ 'opacity-50 pointer-events-none': galleryDialogGalleryLoading }"
                        style="grid-template-columns: repeat(auto-fill, minmax(180px, 1fr))">
                        <Item
                            v-for="image in galleryTable"
                            :key="image.id"
                            variant="outline"
                            size="sm"
                            class="p-0 x-hover-card hover:bg-accent hover:shadow-sm"
                            as-child>
                            <div
                                v-if="
                                    image.versions &&
                                    image.versions.length > 0 &&
                                    image.versions[image.versions.length - 1].file.url
                                "
                                class="overflow-hidden rounded-[inherit]">
                                <ItemHeader
                                    class="cursor-pointer"
                                    @click="
                                        showFullscreenImageDialog(image.versions[image.versions.length - 1].file.url)
                                    ">
                                    <img
                                        :src="image.versions[image.versions.length - 1].file.url"
                                        loading="lazy"
                                        class="aspect-[4/3] w-full rounded-t-md object-cover" />
                                </ItemHeader>
                                <ItemFooter class="p-2 gap-1">
                                    <Button
                                        size="icon-sm"
                                        variant="ghost"
                                        class="rounded-full text-destructive"
                                        @click="deleteGalleryImage(image.id)">
                                        <Trash2 />
                                    </Button>
                                </ItemFooter>
                            </div>
                        </Item>
                    </ItemGroup>
                </div>
            </template>

            <template #icons>
                <div @dragover.prevent @drop.prevent="handleDropIcon">
                    <input
                        id="VRCPlusIconUploadButton"
                        type="file"
                        accept="image/*"
                        @change="onFileChangeVRCPlusIcon"
                        style="display: none" />
                    <ButtonGroup>
                        <Button
                            variant="outline"
                            size="sm"
                            :disabled="galleryDialogIconsLoading"
                            @click="refreshVRCPlusIconsTable">
                            <RefreshCw :class="{ 'animate-spin': galleryDialogIconsLoading }" />
                            {{ t('dialog.gallery_icons.refresh') }}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            :disabled="!isLocalUserVrcPlusSupporter || isUploading"
                            @click="displayVRCPlusIconUpload">
                            <Upload />
                            {{ t('dialog.gallery_icons.upload') }}
                        </Button>
                        <Button variant="outline" size="sm" :disabled="!currentUser.userIcon" @click="setUserIcon('')">
                            <X />
                            {{ t('dialog.gallery_icons.clear') }}
                        </Button>
                    </ButtonGroup>
                    <ItemGroup
                        class="grid gap-3 mt-3 transition-opacity"
                        :class="{ 'opacity-50 pointer-events-none': galleryDialogIconsLoading }"
                        style="grid-template-columns: repeat(auto-fill, minmax(160px, 1fr))">
                        <Item
                            v-for="image in VRCPlusIconsTable"
                            :key="image.id"
                            variant="outline"
                            size="sm"
                            class="p-0 x-hover-card hover:bg-accent hover:shadow-sm"
                            :class="compareCurrentVRCPlusIcon(image.id) ? 'x-highlight-ring' : ''"
                            as-child>
                            <div
                                v-if="
                                    image.versions &&
                                    image.versions.length > 0 &&
                                    image.versions[image.versions.length - 1].file.url
                                "
                                class="overflow-hidden rounded-[inherit]">
                                <ItemHeader
                                    class="cursor-pointer"
                                    @click="
                                        showFullscreenImageDialog(image.versions[image.versions.length - 1].file.url)
                                    ">
                                    <img
                                        :src="image.versions[image.versions.length - 1].file.url"
                                        loading="lazy"
                                        class="aspect-square w-full rounded-t-md object-cover" />
                                </ItemHeader>
                                <ItemFooter class="p-2 gap-1">
                                    <Button
                                        size="icon-sm"
                                        variant="ghost"
                                        class="rounded-full text-destructive"
                                        @click="deleteVRCPlusIcon(image.id)">
                                        <Trash2 />
                                    </Button>
                                    <Button
                                        size="icon-sm"
                                        class="rounded-full"
                                        :variant="compareCurrentVRCPlusIcon(image.id) ? 'default' : 'ghost'"
                                        @click="setUserIcon(image.id)">
                                        <Check />
                                    </Button>
                                </ItemFooter>
                            </div>
                        </Item>
                    </ItemGroup>
                </div>
            </template>

            <template #emojis>
                <div>
                    <div class="flex items-center gap-2">
                        <ButtonGroup>
                            <Button
                                variant="outline"
                                size="sm"
                                :disabled="galleryDialogEmojisLoading"
                                @click="refreshEmojiTable">
                                <RefreshCw :class="{ 'animate-spin': galleryDialogEmojisLoading }" />
                                {{ t('dialog.gallery_icons.refresh') }}
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                :disabled="!isLocalUserVrcPlusSupporter"
                                @click="openUploadDialog('emoji')">
                                <Upload />
                                {{ t('dialog.gallery_icons.upload') }}
                            </Button>
                            <Button variant="outline" size="sm" @click="openSlotsDialog('emoji')">
                                <LayoutGrid />
                                {{ t('dialog.gallery_icons.emoji_slots.header') }}
                            </Button>
                        </ButtonGroup>
                        <label class="inline-flex items-center gap-2">
                            <Checkbox :model-value="showVrcEmojis" @update:model-value="setShowVrcEmojis" />
                            <span>{{ t('dialog.gallery_icons.show_vrc_emojis') }}</span>
                        </label>
                    </div>
                    <ItemGroup
                        class="grid gap-3 mt-3 transition-opacity"
                        :class="{ 'opacity-50 pointer-events-none': galleryDialogEmojisLoading }"
                        style="grid-template-columns: repeat(auto-fill, minmax(160px, 1fr))">
                        <Item
                            v-for="image in filteredEmojiTable"
                            :key="image.id"
                            variant="outline"
                            size="sm"
                            class="p-0 x-hover-card hover:bg-accent hover:shadow-sm"
                            as-child>
                            <div v-if="image.imageUrl" class="overflow-hidden">
                                <ItemHeader
                                    class="cursor-pointer"
                                    @click="showFullscreenImageDialog(image.imageUrl, getEmojiFileName(image))">
                                    <Emoji :imageUrl="image.imageUrl" class="aspect-square w-full rounded-t-md" />
                                </ItemHeader>
                                <ItemContent class="min-w-0 px-2.5 pt-1.5 pb-0">
                                    <ItemDescription class="text-xs flex items-center gap-1 flex-wrap">
                                        <TooltipWrapper
                                            v-if="image.loopStyle === 'pingpong'"
                                            side="top"
                                            :content="t('dialog.gallery_icons.emoji_loop_pingpong')">
                                            <span>
                                                <RefreshCw class="size-3" />
                                            </span>
                                        </TooltipWrapper>
                                        <span>{{ image.animationStyle }}</span>
                                        <span v-if="image.framesOverTime">{{ image.framesOverTime }}fps</span>
                                        <span v-if="image.frames">{{ image.frames }}frames</span>
                                    </ItemDescription>
                                </ItemContent>
                                <ItemFooter v-if="image.isUgc && image.fileId" class="p-2 gap-1">
                                    <Button
                                        size="icon-sm"
                                        variant="ghost"
                                        class="rounded-full text-destructive"
                                        @click="deleteInventoryImage('emoji', image.fileId)">
                                        <Trash2 />
                                    </Button>
                                </ItemFooter>
                            </div>
                        </Item>
                    </ItemGroup>
                </div>
            </template>

            <template #stickers>
                <div>
                    <div class="flex items-center gap-2">
                        <ButtonGroup>
                            <Button
                                variant="outline"
                                size="sm"
                                :disabled="galleryDialogStickersLoading"
                                @click="refreshStickerTable">
                                <RefreshCw :class="{ 'animate-spin': galleryDialogStickersLoading }" />
                                {{ t('dialog.gallery_icons.refresh') }}
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                :disabled="!isLocalUserVrcPlusSupporter"
                                @click="openUploadDialog('sticker')">
                                <Upload />
                                {{ t('dialog.gallery_icons.upload') }}
                            </Button>
                            <Button variant="outline" size="sm" @click="openSlotsDialog('sticker')">
                                <LayoutGrid />
                                {{ t('dialog.gallery_icons.sticker_slots.header') }}
                            </Button>
                        </ButtonGroup>
                        <label class="inline-flex items-center gap-2">
                            <Checkbox :model-value="showVrcStickers" @update:model-value="setShowVrcStickers" />
                            <span>{{ t('dialog.gallery_icons.show_vrc_stickers') }}</span>
                        </label>
                    </div>
                    <ItemGroup
                        class="grid gap-3 mt-3 transition-opacity"
                        :class="{ 'opacity-50 pointer-events-none': galleryDialogStickersLoading }"
                        style="grid-template-columns: repeat(auto-fill, minmax(160px, 1fr))">
                        <Item
                            v-for="image in filteredStickerTable"
                            :key="image.id"
                            variant="outline"
                            size="sm"
                            class="p-0 x-hover-card hover:bg-accent hover:shadow-sm"
                            as-child>
                            <div v-if="image.imageUrl" class="overflow-hidden">
                                <ItemHeader class="cursor-pointer" @click="showFullscreenImageDialog(image.imageUrl)">
                                    <Emoji
                                        v-if="image.frames"
                                        :imageUrl="image.imageUrl"
                                        class="aspect-square w-full rounded-t-md" />
                                    <img
                                        v-else
                                        :src="image.imageUrl"
                                        loading="lazy"
                                        class="aspect-square w-full rounded-t-md object-cover" />
                                </ItemHeader>
                                <ItemFooter v-if="image.isUgc && image.fileId" class="p-2 gap-1">
                                    <Button
                                        size="icon-sm"
                                        variant="ghost"
                                        class="rounded-full text-destructive"
                                        @click="deleteInventoryImage('sticker', image.fileId)">
                                        <Trash2 />
                                    </Button>
                                </ItemFooter>
                            </div>
                        </Item>
                    </ItemGroup>
                </div>
            </template>

            <template #prints>
                <div>
                    <ButtonGroup>
                        <Button
                            variant="outline"
                            size="sm"
                            :disabled="galleryDialogPrintsLoading"
                            @click="refreshPrintTable">
                            <RefreshCw :class="{ 'animate-spin': galleryDialogPrintsLoading }" />
                            {{ t('dialog.gallery_icons.refresh') }}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            :disabled="!isLocalUserVrcPlusSupporter"
                            @click="openUploadDialog('print')">
                            <Upload />
                            {{ t('dialog.gallery_icons.upload') }}
                        </Button>
                    </ButtonGroup>
                    <ItemGroup
                        class="grid gap-3 mt-3 transition-opacity"
                        :class="{ 'opacity-50 pointer-events-none': galleryDialogPrintsLoading }"
                        style="grid-template-columns: repeat(auto-fill, minmax(200px, 1fr))">
                        <Item
                            v-for="image in printTable"
                            :key="image.id"
                            variant="outline"
                            size="sm"
                            class="p-0 x-hover-card hover:bg-accent hover:shadow-sm"
                            as-child>
                            <div class="overflow-hidden">
                                <ItemHeader
                                    class="cursor-pointer"
                                    @click="showFullscreenImageDialog(image.files.image, getPrintFileName(image))">
                                    <img
                                        :src="image.files.image"
                                        loading="lazy"
                                        class="aspect-[16/9] w-full rounded-t-md object-cover" />
                                </ItemHeader>
                                <ItemContent class="min-w-0 px-2.5 pt-1.5 pb-0">
                                    <ItemTitle v-if="image.note" class="truncate text-sm">
                                        {{ image.note }}
                                    </ItemTitle>
                                    <ItemDescription class="text-xs truncate">
                                        <Location
                                            v-if="image.worldId"
                                            :location="image.worldId"
                                            :hint="image.worldName" />
                                        <span v-else>&nbsp;</span>
                                    </ItemDescription>
                                    <ItemDescription class="text-xs truncate font-mono">
                                        <DisplayName
                                            v-if="image.authorId"
                                            :userid="image.authorId"
                                            :hint="image.authorName" />
                                        <span v-else>&nbsp;</span>
                                    </ItemDescription>
                                    <ItemDescription v-if="image.createdAt" class="text-[11px] truncate font-mono">
                                        {{ formatDateFilter(image.createdAt, 'long') }}
                                    </ItemDescription>
                                </ItemContent>
                                <ItemFooter class="p-2 gap-1">
                                    <Button
                                        size="icon-sm"
                                        variant="ghost"
                                        class="rounded-full text-destructive"
                                        @click="deletePrint(image.id)">
                                        <Trash2 />
                                    </Button>
                                    <Button
                                        size="icon-sm"
                                        variant="ghost"
                                        class="rounded-full ml-auto"
                                        @click="toggleFavoritePrint(image.id)">
                                        <Star
                                            :class="
                                                favoritePrintIds.has(image.id)
                                                    ? 'text-yellow-500 fill-yellow-500'
                                                    : 'hover:text-yellow-500'
                                            " />
                                    </Button>
                                </ItemFooter>
                            </div>
                        </Item>
                    </ItemGroup>
                </div>
            </template>

            <template #inventory>
                <div>
                    <div class="flex items-center gap-2 flex-wrap">
                        <ButtonGroup>
                            <Button
                                variant="outline"
                                size="sm"
                                :disabled="inventoryTabLoading"
                                @click="refreshInventoryTab">
                                <RefreshCw :class="{ 'animate-spin': inventoryTabLoading }" />
                                {{ t('dialog.gallery_icons.refresh') }}
                            </Button>
                            <Button variant="outline" size="sm" @click="redeemReward">
                                <Gift />
                                {{ t('dialog.gallery_icons.redeem') }}
                            </Button>
                        </ButtonGroup>
                        <Select v-model="inventoryTabFilters.type">
                            <SelectTrigger size="sm" class="w-44">
                                <SelectValue :placeholder="t('dialog.gallery_icons.all_types')" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectGroup>
                                    <SelectItem value="all">{{ t('dialog.gallery_icons.all_types') }}</SelectItem>
                                    <SelectItem
                                        v-for="option in inventoryTypeOptions"
                                        :key="option.value"
                                        :value="option.value">
                                        {{ option.label }}
                                    </SelectItem>
                                </SelectGroup>
                            </SelectContent>
                        </Select>
                        <Select v-model="inventoryTabFilters.sort">
                            <SelectTrigger size="sm" class="w-44">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectGroup>
                                    <SelectItem value="newest">
                                        {{ t('dialog.gallery_icons.sort_newest') }}
                                    </SelectItem>
                                    <SelectItem value="last_equipped">
                                        {{ t('dialog.gallery_icons.sort_last_equipped') }}
                                    </SelectItem>
                                </SelectGroup>
                            </SelectContent>
                        </Select>
                        <label class="inline-flex items-center gap-2">
                            <Checkbox v-model="inventoryTabFilters.archived" />
                            <span>{{ t('dialog.gallery_icons.show_archived') }}</span>
                        </label>
                    </div>
                    <ItemGroup
                        class="grid gap-3 mt-3 transition-opacity"
                        :class="{ 'opacity-50 pointer-events-none': inventoryTabLoading }"
                        style="grid-template-columns: repeat(auto-fill, minmax(180px, 1fr))">
                        <Item
                            v-for="item in sortedInventoryItems"
                            :key="item.id"
                            variant="outline"
                            size="sm"
                            class="p-0 flex-col flex-nowrap items-stretch x-hover-card hover:bg-accent hover:shadow-sm"
                            as-child>
                            <div class="relative overflow-hidden" @mouseenter="markInventoryItemSeen(item)">
                                <Badge v-if="!item.isSeen" class="absolute top-2 right-2 z-1">
                                    {{ t('dialog.gallery_icons.new_item') }}
                                </Badge>
                                <HoverCard :open-delay="300" :close-delay="0">
                                    <HoverCardTrigger as-child>
                                        <ItemHeader
                                            class="basis-auto cursor-pointer"
                                            @click="showFullscreenImageDialog(item.imageUrl)">
                                            <img
                                                :src="item.imageUrl"
                                                loading="lazy"
                                                class="aspect-square w-full rounded-t-md object-cover" />
                                        </ItemHeader>
                                    </HoverCardTrigger>
                                    <HoverCardContent
                                        v-if="getPreviewCosmetics(item).length"
                                        side="right"
                                        class="w-auto overflow-hidden rounded-[15px] p-0">
                                        <CosmeticPreviewCard :items="getPreviewCosmetics(item)" />
                                    </HoverCardContent>
                                </HoverCard>
                                <ItemContent class="min-w-0 px-2.5 pt-1.5 pb-0">
                                    <ItemTitle class="truncate text-sm">
                                        {{ item.name }}
                                    </ItemTitle>
                                    <ItemDescription v-if="item.description" class="text-xs truncate">
                                        {{ item.description }}
                                    </ItemDescription>
                                    <ItemDescription class="text-[11px] truncate font-mono">
                                        {{ formatDateFilter(item.created_at, 'long') }}
                                    </ItemDescription>
                                    <ItemDescription class="text-xs">{{
                                        item.itemTypeLabel || item.itemType
                                    }}</ItemDescription>
                                </ItemContent>
                                <ItemFooter class="basis-auto p-2 gap-1">
                                    <Button
                                        v-if="item.itemType === 'bundle'"
                                        size="sm"
                                        @click="consumeInventoryBundle(item.id)">
                                        {{ t('dialog.gallery_icons.consume_bundle') }}
                                    </Button>
                                    <Button
                                        v-if="item.isArchived"
                                        size="icon-sm"
                                        variant="ghost"
                                        class="ml-auto rounded-full"
                                        :title="t('dialog.gallery_icons.unarchive')"
                                        @click="setInventoryItemArchived(item, false)">
                                        <ArchiveRestore />
                                    </Button>
                                    <Button
                                        v-else-if="!item.isGlobal"
                                        size="icon-sm"
                                        variant="ghost"
                                        class="ml-auto rounded-full text-destructive"
                                        :title="t('dialog.gallery_icons.archive')"
                                        @click="setInventoryItemArchived(item, true)">
                                        <Trash2 />
                                    </Button>
                                </ItemFooter>
                            </div>
                        </Item>
                    </ItemGroup>
                </div>
            </template>
        </TabsUnderline>

        <ImageCropDialog
            :open="cropDialogOpen"
            :title="cropDialogTitle"
            :aspect-ratio="cropDialogAspectRatio"
            :file="cropDialogFile"
            @update:open="cropDialogOpen = $event"
            @confirm="onCropConfirm" />

        <ItemSlotsDialog v-model:open="slotsDialog.open" :kind="slotsDialog.kind" />
        <GalleryImageUploadDialog v-model:open="uploadDialog.open" :kind="uploadDialog.kind" />
    </div>
</template>

<script setup>
    import {
        ArchiveRestore,
        ArrowLeft,
        Check,
        Gift,
        LayoutGrid,
        RefreshCw,
        Trash2,
        Upload,
        X,
        Star
    } from 'lucide-vue-next';
    import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Badge } from '@/components/ui/badge';
    import { ButtonGroup } from '@/components/ui/button-group';
    import { Checkbox } from '@/components/ui/checkbox';
    import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
    import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { TabsUnderline } from '@/components/ui/tabs';
    import { TooltipWrapper } from '@/components/ui/tooltip';
    import {
        Item,
        ItemContent,
        ItemDescription,
        ItemFooter,
        ItemGroup,
        ItemHeader,
        ItemTitle
    } from '@/components/ui/item';
    import { storeToRefs } from 'pinia';
    import { toast } from 'vue-sonner';
    import { useI18n } from 'vue-i18n';
    import { useRoute, useRouter } from 'vue-router';

    import { extractFileId, formatDateFilter, getEmojiFileName, getPrintFileName } from '../../shared/utils';
    import { inventoryRequest, miscRequest, userRequest, vrcPlusIconRequest, vrcPlusImageRequest } from '../../api';
    import { useAdvancedSettingsStore, useAuthStore, useGalleryStore, useModalStore, useUserStore } from '../../stores';
    import { readFileAsBase64, withUploadTimeout } from '../../shared/utils/imageUpload';
    import { handleImageUploadInput } from '../../coordinators/imageUploadCoordinator';
    import { AppDebug } from '../../services/appConfig';
    import { useCosmeticPreview } from '../../composables/useCosmeticPreview';

    import CosmeticPreviewCard from '../../components/CosmeticPreviewCard.vue';
    import Emoji from '../../components/Emoji.vue';
    import GalleryImageUploadDialog from './dialogs/GalleryImageUploadDialog.vue';
    import ItemSlotsDialog from './dialogs/ItemSlotsDialog/ItemSlotsDialog.vue';
    import ImageCropDialog from '../../components/dialogs/ImageCropDialog.vue';
    import { database } from '../../services/database';

    const { t } = useI18n();
    const router = useRouter();
    const route = useRoute();
    const activeTab = ref(String(route.query.tab || 'gallery'));

    watch(
        () => route.query.tab,
        (tab) => {
            if (tab) {
                activeTab.value = String(tab);
            }
        }
    );
    const modalStore = useModalStore();

    const {
        galleryTable,
        galleryDialogVisible,
        VRCPlusIconsTable,
        stickerTable,
        showVrcStickers,
        filteredStickerTable,
        ugcStickerCount,
        printTable,
        favoritePrintIds,
        emojiTable,
        filteredEmojiTable,
        ugcEmojiCount,
        showVrcEmojis,
        inventoryTabTable,
        inventoryTabLoading,
        galleryDialogGalleryLoading,
        galleryDialogIconsLoading,
        galleryDialogEmojisLoading,
        galleryDialogStickersLoading,
        galleryDialogPrintsLoading,
        inventoryTabFilters
    } = storeToRefs(useGalleryStore());
    const {
        loadGalleryData,
        refreshGalleryTable,
        refreshVRCPlusIconsTable,
        refreshStickerTable,
        setShowVrcStickers,
        refreshPrintTable,
        refreshPrintFavorites,
        refreshEmojiTable,
        setShowVrcEmojis,
        getInventory,
        refreshInventoryTab,
        markInventoryItemSeen,
        handleGalleryImageAdd
    } = useGalleryStore();

    const { currentUserInventory } = storeToRefs(useAdvancedSettingsStore());
    const { showFullscreenImageDialog } = useGalleryStore();
    const { currentUser, isLocalUserVrcPlusSupporter } = storeToRefs(useUserStore());
    const { cachedPermissions } = storeToRefs(useAuthStore());
    const galleryTabs = computed(() => [
        { value: 'gallery', label: t('dialog.gallery_icons.gallery') },
        { value: 'icons', label: t('dialog.gallery_icons.icons') },
        { value: 'emojis', label: t('dialog.gallery_icons.emojis') },
        { value: 'stickers', label: t('dialog.gallery_icons.stickers') },
        { value: 'prints', label: t('dialog.gallery_icons.prints') },
        { value: 'inventory', label: t('dialog.gallery_icons.inventory') }
    ]);

    const { getPreviewCosmetics } = useCosmeticPreview();

    const slotsDialog = ref({ open: false, kind: 'emoji' });
    const uploadDialog = ref({ open: false, kind: 'emoji' });

    const pendingUploads = ref(0);
    const isUploading = computed(() => pendingUploads.value > 0);

    const sortedInventoryItems = computed(() => {
        if (inventoryTabFilters.value.sort !== 'last_equipped') {
            return inventoryTabTable.value;
        }
        return [...inventoryTabTable.value].sort((a, b) =>
            (b.last_equipped_at ?? '').localeCompare(a.last_equipped_at ?? '')
        );
    });

    const inventoryTypeOptions = computed(() => {
        const labelsByType = new Map();
        for (const item of currentUserInventory.value.values()) {
            if (item.itemType && !labelsByType.has(item.itemType)) {
                labelsByType.set(item.itemType, item.itemTypeLabel || item.itemType);
            }
        }
        return Array.from(labelsByType, ([value, label]) => ({ value, label })).sort((a, b) =>
            a.label.localeCompare(b.label)
        );
    });

    const cropDialogOpen = ref(false);
    const cropDialogTitle = ref('');
    const cropDialogAspectRatio = ref(4 / 3);
    const cropDialogFile = ref(null);
    const cropDialogUploadHandler = ref(null);

    onMounted(() => {
        galleryDialogVisible.value = true;
        loadGalleryData();
    });

    onBeforeUnmount(() => {
        galleryDialogVisible.value = false;
    });

    function startUpload() {
        pendingUploads.value += 1;
    }

    function finishUpload() {
        pendingUploads.value = Math.max(0, pendingUploads.value - 1);
    }

    function goBack() {
        galleryDialogVisible.value = false;
        router.push({ name: 'tools' });
    }

    /**
     * @param {string} id
     */
    function triggerFileInput(id) {
        document.getElementById(id)?.click();
    }

    /**
     * @param {{ id: string }[]} array
     * @param {string} itemId
     */
    function removeItemById(array, itemId) {
        const { length } = array;
        for (let i = 0; i < length; ++i) {
            if (itemId === array[i].id) {
                array.splice(i, 1);
                break;
            }
        }
    }

    /**
     * @param file
     * @param title
     * @param aspectRatio
     * @param handler
     */
    function openCropDialog(file, title, aspectRatio, handler) {
        cropDialogTitle.value = title;
        cropDialogAspectRatio.value = aspectRatio;
        cropDialogFile.value = file;
        cropDialogUploadHandler.value = handler;
        cropDialogOpen.value = true;
    }

    /**
     * @param blob
     */
    async function onCropConfirm(blob) {
        if (!cropDialogUploadHandler.value) {
            return;
        }
        const handler = cropDialogUploadHandler.value;
        cropDialogUploadHandler.value = null;
        cropDialogFile.value = null;
        try {
            await handler(blob);
        } finally {
            cropDialogOpen.value = false;
        }
    }

    /**
     * @param {string} fileId
     * @param {{ id: string }[]} array
     */
    function deleteFileAndRemove(fileId, array) {
        miscRequest.deleteFile(fileId).then((args) => {
            removeItemById(array, args.fileId);
            return args;
        });
    }

    /**
     * @param {string} currentUrl
     * @param {string} fileId
     * @returns {boolean}
     */
    function isCurrentFile(currentUrl, fileId) {
        return fileId === extractFileId(currentUrl);
    }

    /**
     * @param {Event} e
     * @param {{
     *     inputSelector: string;
     *     aspectRatio: number;
     *     beforeCrop?: (file: File) => void;
     *     upload: (payload: { file: File; blob: Blob; base64Body: string }) => Promise<void>;
     *     errorMessage?: string;
     * }} options
     */
    function openImageUploadFlow(
        e,
        { inputSelector, aspectRatio, beforeCrop, upload, errorMessage = 'Failed to upload' }
    ) {
        const { file, clearInput } = handleImageUploadInput(e, {
            inputSelector,
            tooLargeMessage: () => t('message.file.too_large'),
            invalidTypeMessage: () => t('message.file.not_image')
        });
        if (!file) {
            return;
        }
        beforeCrop?.(file);
        clearInput();
        openCropDialog(file, t('dialog.change_content_image.upload'), aspectRatio, async (blob) => {
            startUpload();
            try {
                await withUploadTimeout(
                    (async () => {
                        const base64Body = await readFileAsBase64(blob);
                        await upload({
                            file,
                            blob,
                            base64Body
                        });
                    })()
                );
                toast.success(t('message.upload.success'));
            } catch (error) {
                console.error(errorMessage, error);
                toast.error(t('message.upload.error'));
            } finally {
                finishUpload();
            }
        });
    }

    async function uploadGalleryImage(base64Body) {
        const args = await vrcPlusImageRequest.uploadGalleryImage(base64Body);
        handleGalleryImageAdd(args);
    }

    /**
     * @param e
     */
    function onFileChangeGallery(e) {
        openImageUploadFlow(e, {
            inputSelector: '#GalleryUploadButton',
            aspectRatio: 4 / 3,
            upload: async ({ base64Body }) => {
                await uploadGalleryImage(base64Body);
            }
        });
    }

    function displayGalleryUpload() {
        triggerFileInput('GalleryUploadButton');
    }

    /**
     * @param fileId
     */
    function deleteGalleryImage(fileId) {
        deleteFileAndRemove(fileId, galleryTable.value);
    }

    async function uploadVRCPlusIcon(base64Body) {
        const args = await vrcPlusIconRequest.uploadVRCPlusIcon(base64Body);
        if (VRCPlusIconsTable.value.length > 0) {
            VRCPlusIconsTable.value.unshift(args.json);
        }
    }
    /**
     * @param e
     */
    function onFileChangeVRCPlusIcon(e) {
        openImageUploadFlow(e, {
            inputSelector: '#VRCPlusIconUploadButton',
            aspectRatio: 1 / 1,
            errorMessage: 'Failed to upload VRC+ icon',
            upload: async ({ base64Body }) => {
                await uploadVRCPlusIcon(base64Body);
            }
        });
    }

    function displayVRCPlusIconUpload() {
        triggerFileInput('VRCPlusIconUploadButton');
    }

    /**
     * @param fileId
     */
    function setUserIcon(fileId) {
        if (!isLocalUserVrcPlusSupporter.value) {
            toast.error(t('message.vrcplus.required'));
            return;
        }
        let userIcon = '';
        if (fileId) {
            userIcon = `${AppDebug.endpointDomain}/file/${fileId}/1`;
        }
        if (userIcon === currentUser.value.iconUrl) {
            return;
        }
        userRequest
            .saveProfile({
                userIcon
            })
            .then(() => {
                toast.success(t('message.gallery.profile_icon_changed'));
            });
    }

    /**
     * @param userIcon
     */
    function compareCurrentVRCPlusIcon(userIcon) {
        return isCurrentFile(currentUser.value.iconUrl, userIcon);
    }

    /**
     * @param fileId
     */
    function deleteVRCPlusIcon(fileId) {
        deleteFileAndRemove(fileId, VRCPlusIconsTable.value);
    }

    /**
     * @param {'emoji' | 'sticker'} kind
     */
    function openSlotsDialog(kind) {
        slotsDialog.value = { open: true, kind };
    }

    /**
     * @param {'emoji' | 'sticker' | 'print'} kind
     */
    function openUploadDialog(kind) {
        uploadDialog.value = { open: true, kind };
    }

    /**
     * @param {'emoji' | 'sticker'} kind
     * @param {string} fileId
     */
    async function deleteInventoryImage(kind, fileId) {
        await miscRequest.deleteFile(fileId);
        const table = kind === 'emoji' ? emojiTable : stickerTable;
        table.value = table.value.filter((entry) => entry.fileId !== fileId);
    }

    /**
     * @param printId
     */
    function deletePrint(printId) {
        if (favoritePrintIds.value.has(printId)) {
            toast.warning('This print is in your favorites', {
                description: 'Please remove it from your favorites before deleting it.'
            });
            return;
        }
        vrcPlusImageRequest.deletePrint(printId).then((args) => {
            removeItemById(printTable.value, args.printId);
        });
    }

    async function toggleFavoritePrint(printId) {
        if (favoritePrintIds.value.has(printId)) {
            await database.removePrintFromFavorites(printId);
            favoritePrintIds.value.delete(printId);
        } else {
            await database.addPrintToFavorites(printId);
            favoritePrintIds.value.add(printId);
        }
    }

    async function handleDropGallery(event) {
        event.preventDefault();
        for (const file of event.dataTransfer.files) {
            const b64str = await readFileToBase64Str(file);
            await uploadGalleryImage(b64str);
        }
    }

    async function handleDropIcon(event) {
        event.preventDefault();
        for (const file of event.dataTransfer.files) {
            const b64str = await readFileToBase64Str(file);
            await uploadVRCPlusIcon(b64str);
        }
    }

    function readFileAsDataUrlAsync(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    async function readFileToBase64Str(file) {
        if (!file || !file.type.startsWith('image/')) {
            throw new Error(`unrecognized image format: ${file.type}`);
        }
        const b64uri = await readFileAsDataUrlAsync(file);
        return b64uri.split(',', 2)[1]; // strip data:...;base64,
    }

    /**
     * @param inventoryId
     */
    async function consumeInventoryBundle(inventoryId) {
        try {
            await inventoryRequest.consumeInventoryBundle({
                inventoryId
            });
            currentUserInventory.value.delete(inventoryId);
            removeItemById(inventoryTabTable.value, inventoryId);
            getInventory();
            refreshInventoryTab();
        } catch (error) {
            console.error('Error consuming inventory bundle:', error);
        }
        // -- response --
        // errors: []
        // inventoryItems : []
        // inventoryItemsCreated: 0
    }

    async function setInventoryItemArchived(item, archived) {
        try {
            const request = archived ? inventoryRequest.archiveItem : inventoryRequest.unArchiveItem;
            await request({ inventoryId: item.id });
            removeItemById(inventoryTabTable.value, item.id);
            toast.success(t(archived ? 'dialog.gallery_icons.archived' : 'dialog.gallery_icons.unarchived'));
        } catch (error) {
            console.error('Error archiving inventory item:', error);
        }
    }

    async function redeemReward() {
        modalStore
            .prompt({
                title: t('prompt.redeem.header'),
                description: t('prompt.redeem.description'),
                confirmText: t('prompt.redeem.redeem'),
                cancelText: t('prompt.redeem.cancel')
            })
            .then(({ ok, value }) => {
                if (!ok) return;
                if (value) {
                    inventoryRequest
                        .redeemReward({
                            code: value.trim()
                        })
                        .then((args) => {
                            toast.success(t('prompt.redeem.success'));
                            getInventory();
                            refreshInventoryTab();
                            return args;
                        })
                        .catch((error) => {
                            console.error('Error redeeming reward:', error);
                        });
                }
            })
            .catch(() => {});
    }
</script>
