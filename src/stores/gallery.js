import { computed, reactive, ref, shallowReactive, watch } from 'vue';
import { defineStore } from 'pinia';
import { toast } from 'vue-sonner';
import { useI18n } from 'vue-i18n';

import {
    convertFileUrlToImageUrl,
    extractFileId,
    getEmojiFileName,
    getPrintFileName,
    getPrintLocalDate,
    openExternalLink
} from '../shared/utils';
import { inventoryRequest, queryRequest, vrcPlusIconRequest, vrcPlusImageRequest } from '../api';
import { AppDebug } from '../services/appConfig';
import { handleImageUploadInput } from '../coordinators/imageUploadCoordinator';
import { router } from '../plugins/router';
import { useAdvancedSettingsStore } from './settings/advanced';
import { useAuthStore } from './auth';
import { useModalStore } from './modal';
import { watchState } from '../services/watchState';
import { database } from '../services/database';

import configRepository from '../services/config';

export const useGalleryStore = defineStore('Gallery', () => {
    const advancedSettingsStore = useAdvancedSettingsStore();
    const authStore = useAuthStore();
    const { t } = useI18n();
    const modalStore = useModalStore();

    const state = reactive({
        printCache: [],
        printQueue: [],
        printQueueWorker: null,
        instanceInventoryCache: [],
        instanceInventoryQueue: [],
        instanceInventoryQueueWorker: null
    });

    const cachedEmoji = shallowReactive(new Map());

    const galleryTable = ref([]);

    const galleryDialogVisible = ref(false);

    const galleryDialogGalleryLoading = ref(false);

    const galleryDialogIconsLoading = ref(false);

    const galleryDialogEmojisLoading = ref(false);

    const galleryDialogStickersLoading = ref(false);

    const galleryDialogPrintsLoading = ref(false);

    const galleryDialogInventoryLoading = ref(false);

    const uploadImage = ref('');

    const VRCPlusIconsTable = ref([]);

    const printUploadNote = ref('');

    const printCropBorder = ref(true);

    const stickerTable = ref([]);

    const showVrcStickers = ref(false);

    const filteredStickerTable = computed(() =>
        showVrcStickers.value ? stickerTable.value : stickerTable.value.filter((sticker) => sticker.isUgc)
    );

    const ugcStickerCount = computed(() => stickerTable.value.filter((sticker) => sticker.isUgc).length);

    const instanceStickersCache = ref([]);

    const printTable = ref([]);

    const favoritePrintIds = ref(new Set());

    const emojiTable = ref([]);

    const showVrcEmojis = ref(false);

    const filteredEmojiTable = computed(() =>
        showVrcEmojis.value ? emojiTable.value : emojiTable.value.filter((emoji) => emoji.isUgc)
    );

    const ugcEmojiCount = computed(() => emojiTable.value.filter((emoji) => emoji.isUgc).length);

    const inventoryTable = ref([]);

    const inventoryTabTable = ref([]);

    const inventoryTabLoading = ref(false);

    const inventoryTabFilters = reactive({
        type: 'all',
        archived: false,
        sort: 'newest'
    });

    let inventoryTabRequestId = 0;

    const fullscreenImageDialog = ref({
        visible: false,
        imageUrl: '',
        fileName: ''
    });

    watch(
        () => watchState.isLoggedIn,
        (isLoggedIn) => {
            cachedEmoji.clear();
            galleryTable.value = [];
            VRCPlusIconsTable.value = [];
            stickerTable.value = [];
            printTable.value = [];
            emojiTable.value = [];
            inventoryTabTable.value = [];
            galleryDialogVisible.value = false;
            fullscreenImageDialog.value.visible = false;
            if (isLoggedIn) {
                tryDeleteOldPrints();
            }
        },
        { flush: 'sync' }
    );

    configRepository.getBool('VRCX_showVrcEmojis', false).then((value) => {
        showVrcEmojis.value = value;
    });

    function setShowVrcEmojis(value) {
        showVrcEmojis.value = value;
        configRepository.setBool('VRCX_showVrcEmojis', value);
    }

    configRepository.getBool('VRCX_showVrcStickers', false).then((value) => {
        showVrcStickers.value = value;
    });

    function setShowVrcStickers(value) {
        showVrcStickers.value = value;
        configRepository.setBool('VRCX_showVrcStickers', value);
    }

    /**
     * @param args
     */
    function handleFilesList(args) {
        if (args.params.tag === 'gallery') {
            galleryTable.value = args.json.reverse();
        }
        if (args.params.tag === 'icon') {
            VRCPlusIconsTable.value = args.json.reverse();
        }
    }

    /**
     * @param args
     */
    function handleGalleryImageAdd(args) {
        if (Object.keys(galleryTable.value).length !== 0) {
            galleryTable.value.unshift(args.json);
        }
    }

    /**
     * @param {string} [tab]
     */
    function showGalleryPage(tab) {
        galleryDialogVisible.value = true;
        const query = typeof tab === 'string' ? { tab } : {};
        if (router.currentRoute.value?.name === 'gallery') {
            loadGalleryData();
            router.replace({ name: 'gallery', query });
            return;
        }
        router.push({ name: 'gallery', query });
    }

    function loadGalleryData() {
        refreshGalleryTable();
        refreshVRCPlusIconsTable();
        refreshEmojiTable();
        refreshStickerTable();
        refreshPrintTable();
        (refreshPrintFavorites(), getInventory());
        refreshInventoryTab();
    }

    function refreshGalleryTable() {
        galleryDialogGalleryLoading.value = true;
        const params = {
            n: 100,
            tag: 'gallery'
        };
        vrcPlusIconRequest
            .getFileList(params)
            .then((args) => handleFilesList(args))
            .catch((error) => {
                console.error('Error fetching gallery files:', error);
            })
            .finally(() => {
                galleryDialogGalleryLoading.value = false;
            });
    }

    function refreshVRCPlusIconsTable() {
        galleryDialogIconsLoading.value = true;
        const params = {
            n: 100,
            tag: 'icon'
        };
        vrcPlusIconRequest
            .getFileList(params)
            .then((args) => handleFilesList(args))
            .catch((error) => {
                console.error('Error fetching VRC Plus icons:', error);
            })
            .finally(() => {
                galleryDialogIconsLoading.value = false;
            });
    }

    /**
     * @param e
     */
    function inviteImageUpload(e) {
        const { file } = handleImageUploadInput(e, {
            inputSelector: null,
            tooLargeMessage: () => t('message.file.too_large'),
            invalidTypeMessage: () => t('message.file.not_image'),
            onClear: clearInviteImageUpload
        });
        if (!file) {
            return;
        }
        const r = new FileReader();
        r.onload = function () {
            uploadImage.value = btoa(/** @type {string} */ (r.result));
        };
        r.readAsBinaryString(file);
    }

    function clearInviteImageUpload() {
        const buttonList = /** @type {NodeListOf<HTMLInputElement>} */ (
            document.querySelectorAll('.inviteImageUploadButton')
        );
        buttonList.forEach((button) => (button.value = ''));
        uploadImage.value = '';
    }

    async function refreshStickerTable() {
        galleryDialogStickersLoading.value = true;
        try {
            const items = await fetchAllInventoryItems({ order: 'newest', types: 'sticker', archived: false });
            stickerTable.value = items.map(toInventoryImageEntry);
        } catch (error) {
            console.error('Error fetching stickers:', error);
        } finally {
            galleryDialogStickersLoading.value = false;
        }
    }

    /**
     * @param displayName
     * @param userId
     * @param inventoryId
     */
    async function trySaveStickerToFile(displayName, userId, inventoryId) {
        if (instanceStickersCache.value.includes(inventoryId)) {
            return;
        }
        instanceStickersCache.value.push(inventoryId);
        if (instanceStickersCache.value.length > 100) {
            instanceStickersCache.value.shift();
        }
        const args = await queryRequest.fetch('userInventoryItem', {
            inventoryId,
            userId
        });

        if (args.json.itemType !== 'sticker' || !args.json.flags.includes('ugc')) {
            // Not a sticker or ugc, skipping
            return;
        }
        const imageUrl = args.json.metadata?.imageUrl ?? args.json.imageUrl;
        const createdAt = args.json.created_at;
        const monthFolder = createdAt.slice(0, 7);
        const fileNameDate = createdAt.replace(/:/g, '-').replace(/T/g, '_').replace(/Z/g, '');
        const fileName = `${displayName}_${fileNameDate}_${inventoryId}.png`;
        try {
            const filePath = await AppApi.SaveStickerToFile(
                imageUrl,
                advancedSettingsStore.ugcFolderPath,
                monthFolder,
                fileName
            );
            if (filePath) {
                console.log(`Sticker saved to file: ${monthFolder}\\${fileName}`);
            }
        } catch (e) {
            handleFileSaveError(e, 'sticker');
        }
    }

    /**
     * @param {Error} error
     * @param {string} itemType
     */
    function handleFileSaveError(error, itemType) {
        if (error?.message?.includes('Could not find file')) {
            modalStore
                .confirm({
                    description: `Windows has blocked VRCX from creating files on your system. Please allow VRCX to create files to save ${itemType}s, would you like to see instructions on how to fix this?`,
                    title: `Failed to create ${itemType} folder`,
                    cancelText: 'Ignore'
                })
                .then(({ ok }) => {
                    if (!ok) return;
                    openExternalLink('https://www.youtube.com/watch?v=1mwmmCdA4D8&t=213s');
                })
                .catch(() => {});
        }
        console.error(`Failed to save ${itemType} to file:`, error);
    }

    async function refreshPrintTable() {
        galleryDialogPrintsLoading.value = true;
        const params = {
            n: 100
        };
        try {
            const args = await vrcPlusImageRequest.getPrints(params);
            args.json.sort((a, b) => {
                return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
            });
            printTable.value = args.json;
        } catch (error) {
            console.error('Error fetching prints:', error);
        } finally {
            galleryDialogPrintsLoading.value = false;
        }
    }

    async function refreshPrintFavorites() {
        const favorites = await database.getPrintFavorites();

        favoritePrintIds.value = new Set(favorites.map((favorite) => favorite.printId));
    }

    /**
     * @param printId
     */
    function queueSavePrintToFile(printId) {
        if (state.printCache.includes(printId)) {
            return;
        }
        state.printCache.push(printId);
        if (state.printCache.length > 100) {
            state.printCache.shift();
        }

        state.printQueue.push(printId);

        if (!state.printQueueWorker) {
            state.printQueueWorker = setInterval(() => {
                const printId = state.printQueue.shift();
                if (printId) {
                    trySavePrintToFile(printId);
                }
            }, 2_500);
        }
    }

    /**
     * @param printId
     */
    async function trySavePrintToFile(printId) {
        const args = await vrcPlusImageRequest.getPrint({ printId });
        const imageUrl = args.json?.files?.image;
        if (!imageUrl) {
            console.error('Print image URL is missing', args);
            return;
        }
        const print = args.json;
        const createdAt = getPrintLocalDate(print);
        try {
            const owner = await queryRequest.fetch('user.dialog', {
                userId: print.ownerId
            });
            console.log(
                `Print spawned by ${owner?.json?.displayName} id:${print.id} note:${print.note} authorName:${print.authorName} at:${new Date().toISOString()}`
            );
        } catch (err) {
            console.error(err);
        }
        const monthFolder = createdAt.toISOString().slice(0, 7);
        const fileName = getPrintFileName(print);
        try {
            const filePath = await AppApi.SavePrintToFile(
                imageUrl,
                advancedSettingsStore.ugcFolderPath,
                monthFolder,
                fileName
            );
            if (filePath) {
                console.log(`Print saved to file: ${monthFolder}\\${fileName}`);
                if (advancedSettingsStore.cropInstancePrints) {
                    if (!(await AppApi.CropPrintImage(filePath))) {
                        console.error('Failed to crop print image');
                    }
                }
            }
        } catch (e) {
            handleFileSaveError(e, 'print');
        }

        if (state.printQueue.length === 0) {
            clearInterval(state.printQueueWorker);
            state.printQueueWorker = null;
        }
    }

    // #endregion
    // #region | Emoji

    /**
     * @param {import('vrchat').GetInventory['query']} query
     * @param {() => boolean} [isStale]
     * @returns {Promise<any[] | null>} Null when isStale() turned true mid-fetch
     */
    async function fetchAllInventoryItems(query, isStale = () => false) {
        const params = { ...query, n: 100, offset: 0 };
        const items = [];
        for (let i = 0; i < 100; i++) {
            params.offset = i * params.n;
            const args = await inventoryRequest.getInventoryItems(params);
            if (isStale()) {
                return null;
            }
            items.push(...args.json.data);
            if (args.json.data.length === 0) {
                break;
            }
        }
        return items;
    }

    /**
     * @param {object} item Inventory item
     */
    function toInventoryImageEntry(item) {
        const metadata = item.metadata ?? {};
        const imageUrl = metadata.imageUrl ?? item.imageUrl ?? '';
        return {
            id: item.id,
            fileId: metadata.fileId ?? extractFileId(imageUrl),
            name: item.name,
            imageUrl,
            frames: metadata.frames,
            framesOverTime: metadata.framesOverTime,
            loopStyle: metadata.loopStyle,
            animationStyle: metadata.animationStyle,
            isUgc: item.flags?.includes('ugc') ?? false,
            created_at: item.created_at
        };
    }

    async function refreshEmojiTable() {
        galleryDialogEmojisLoading.value = true;
        try {
            const items = await fetchAllInventoryItems({ order: 'newest', types: 'emoji', archived: false });
            emojiTable.value = items.map(toInventoryImageEntry);
        } catch (error) {
            console.error('Error fetching emojis:', error);
        } finally {
            galleryDialogEmojisLoading.value = false;
        }
    }

    async function getInventory() {
        inventoryTable.value = [];
        advancedSettingsStore.currentUserInventory.clear();
        /** @type {import('vrchat').GetInventory['query']} */
        const params = {
            n: 100,
            offset: 0,
            order: 'newest',
            notFlags: 'ugc'
        };
        galleryDialogInventoryLoading.value = true;
        try {
            for (let i = 0; i < 100; i++) {
                params.offset = i * params.n;
                const args = await inventoryRequest.getInventoryItems(params);
                for (const item of args.json.data) {
                    advancedSettingsStore.currentUserInventory.set(item.id, item);
                    inventoryTable.value.push(item);
                }
                if (args.json.data.length === 0) {
                    break;
                }
            }
            const globalInventory = await inventoryRequest.getGlobalInventory();
            for (const item of globalInventory.json) {
                inventoryTable.value.push(item);
            }
        } catch (error) {
            console.error('Error fetching inventory items:', error);
        } finally {
            galleryDialogInventoryLoading.value = false;
        }
    }

    async function refreshInventoryTab() {
        const requestId = ++inventoryTabRequestId;
        const { type, archived } = inventoryTabFilters;
        /** @type {import('vrchat').GetInventory['query']} */
        const params = {
            order: 'newest',
            notFlags: 'ugc',
            archived
        };
        if (type !== 'all') {
            params.types = type;
        }
        inventoryTabLoading.value = true;
        try {
            const isStale = () => requestId !== inventoryTabRequestId;
            const [items, globalItems] = await Promise.all([
                fetchAllInventoryItems(params, isStale),
                archived ? [] : fetchGlobalInventoryItems(type)
            ]);
            if (items && !isStale()) {
                inventoryTabTable.value = [...items, ...globalItems];
            }
        } catch (error) {
            console.error('Error fetching inventory tab items:', error);
        } finally {
            if (requestId === inventoryTabRequestId) {
                inventoryTabLoading.value = false;
            }
        }
    }

    /**
     * @param {string} type
     */
    async function fetchGlobalInventoryItems(type) {
        const args = await inventoryRequest.getGlobalInventory();
        return args.json
            .filter((item) => type === 'all' || item.itemType === type)
            .map((item) => ({ ...item, isGlobal: true }));
    }

    watch(() => [inventoryTabFilters.type, inventoryTabFilters.archived], refreshInventoryTab);

    /**
     * @param {object} item Inventory item
     */
    async function markInventoryItemSeen(item) {
        if (item.isSeen || item.isGlobal) {
            return;
        }
        item.isSeen = true;
        try {
            await inventoryRequest.markItemSeen({ inventoryId: item.id });
            const cached = advancedSettingsStore.currentUserInventory.get(item.id);
            if (cached) {
                cached.isSeen = true;
            }
        } catch (error) {
            item.isSeen = false;
            console.error('Error marking inventory item seen:', error);
        }
    }

    async function tryDeleteOldPrints() {
        if (!advancedSettingsStore.autoDeleteOldPrints) {
            return;
        }
        try {
            await authStore.getPermissions();
        } catch (err) {
            console.error('Skipping old print deletion, failed to load print limit:', err);
            return;
        }
        await refreshPrintTable();
        await refreshPrintFavorites();
        const printLimit = authStore.cachedPermissions.maxUserPrints - 2; // 2 reserved for new prints
        const printCount = printTable.value.length;
        if (printCount <= printLimit) {
            return;
        }
        const deleteCount = printCount - printLimit;
        if (deleteCount <= 0) {
            return;
        }
        const idList = [];
        for (let i = printCount - 1; i >= 0 && idList.length < deleteCount; i--) {
            const print = printTable.value[i];
            if (favoritePrintIds.value.has(print.id)) {
                continue;
            }
            idList.push(print.id);
        }
        console.log(`Deleting ${idList.length} old prints`, idList);
        if (idList.length < deleteCount) {
            console.log(
                `Unable to automatically delete enough old prints because ${deleteCount - idList.length} print(s) are protected by favorites.`
            );
        }
        try {
            for (const printId of idList) {
                await vrcPlusImageRequest.deletePrint(printId);
                const text = `Old print automatically deleted: ${printId}`;
                if (AppDebug.errorNoty) {
                    toast.dismiss(AppDebug.errorNoty);
                }
                AppDebug.errorNoty = toast.info(text);
            }
        } catch (err) {
            console.error('Failed to delete old print:', err);
        }
        await refreshPrintTable();
    }

    /**
     * @param imageUrl
     * @param fileName
     */
    function showFullscreenImageDialog(imageUrl, fileName) {
        if (!imageUrl) {
            return;
        }
        const D = fullscreenImageDialog.value;
        D.imageUrl = convertFileUrlToImageUrl(imageUrl, 10_000);
        D.fileName = fileName;
        D.visible = true;
    }

    /**
     * @param inventoryId
     * @param userId
     */
    function queueCheckInstanceInventory(inventoryId, userId) {
        if (state.instanceInventoryCache.includes(inventoryId) || instanceStickersCache.value.includes(inventoryId)) {
            return;
        }
        state.instanceInventoryCache.push(inventoryId);
        if (state.instanceInventoryCache.length > 100) {
            state.instanceInventoryCache.shift();
        }

        state.instanceInventoryQueue.push({ inventoryId, userId });

        if (!state.instanceInventoryQueueWorker) {
            state.instanceInventoryQueueWorker = setInterval(() => {
                const item = state.instanceInventoryQueue.shift();
                if (item?.inventoryId) {
                    trySaveEmojiToFile(item.inventoryId, item.userId);
                }
            }, 2_500);
        }
    }

    /**
     * @param inventoryId
     * @param userId
     */
    async function trySaveEmojiToFile(inventoryId, userId) {
        const args = await queryRequest.fetch('userInventoryItem', {
            inventoryId,
            userId
        });

        if (args.json.itemType !== 'emoji' || !args.json.flags.includes('ugc')) {
            // Not an emoji or ugc, skipping
            return;
        }

        const userArgs = await queryRequest.fetch('user.dialog', {
            userId: args.json.holderId
        });
        const displayName = userArgs.json?.displayName ?? '';

        const emoji = args.json.metadata;
        emoji.name = `${displayName}_${inventoryId}`;

        const emojiFileName = getEmojiFileName(emoji);
        const imageUrl = args.json.metadata?.imageUrl ?? args.json.imageUrl;
        const createdAt = args.json.created_at;
        const monthFolder = createdAt.slice(0, 7);

        try {
            const filePath = await AppApi.SaveEmojiToFile(
                imageUrl,
                advancedSettingsStore.ugcFolderPath,
                monthFolder,
                emojiFileName
            );
            if (filePath) {
                console.log(`Emoji saved to file: ${monthFolder}\\${emojiFileName}`);
            }
        } catch (e) {
            handleFileSaveError(e, 'emoji');
        }

        if (state.instanceInventoryQueue.length === 0) {
            clearInterval(state.instanceInventoryQueueWorker);
            state.instanceInventoryQueueWorker = null;
        }
    }

    /**
     * @param fileId
     */
    async function getCachedEmoji(fileId) {
        return new Promise((resolve, reject) => {
            let ref = cachedEmoji.get(fileId);
            if (typeof ref !== 'undefined') {
                resolve(ref);
                return;
            }
            queryRequest
                .fetch('file', { fileId })
                .then((args) => {
                    cachedEmoji.set(fileId, args.json);
                    resolve(args.json);
                })
                .catch(reject);
        });
    }

    return {
        state,

        galleryTable,
        galleryDialogVisible,
        galleryDialogGalleryLoading,
        galleryDialogIconsLoading,
        galleryDialogEmojisLoading,
        galleryDialogStickersLoading,
        galleryDialogPrintsLoading,
        galleryDialogInventoryLoading,
        uploadImage,
        VRCPlusIconsTable,
        printUploadNote,
        printCropBorder,
        stickerTable,
        showVrcStickers,
        filteredStickerTable,
        ugcStickerCount,
        instanceStickersCache,
        printTable,
        favoritePrintIds,
        emojiTable,
        showVrcEmojis,
        filteredEmojiTable,
        ugcEmojiCount,
        inventoryTable,
        inventoryTabTable,
        inventoryTabLoading,
        inventoryTabFilters,
        fullscreenImageDialog,
        cachedEmoji,

        showGalleryPage,
        loadGalleryData,
        refreshGalleryTable,
        refreshVRCPlusIconsTable,
        inviteImageUpload,
        clearInviteImageUpload,
        refreshStickerTable,
        setShowVrcStickers,
        trySaveStickerToFile,
        refreshPrintTable,
        refreshPrintFavorites,
        queueSavePrintToFile,
        refreshEmojiTable,
        setShowVrcEmojis,
        getInventory,
        refreshInventoryTab,
        markInventoryItemSeen,
        tryDeleteOldPrints,
        showFullscreenImageDialog,
        handleGalleryImageAdd,
        handleFilesList,
        queueCheckInstanceInventory,
        getCachedEmoji
    };
});
