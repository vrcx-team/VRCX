<template>
    <div class="screenshot-metadata-page x-container flex flex-col overflow-hidden">
        <div class="flex items-center gap-2 ml-2">
            <Button variant="ghost" size="sm" class="mr-3" @click="goBack">
                <ArrowLeft />
                {{ t('nav_tooltip.tools') }}
            </Button>
            <span class="header">{{ t('dialog.screenshot_metadata.header') }}</span>
        </div>

        <div class="flex items-center gap-2 my-2 flex-wrap">
            <Button size="sm" variant="outline" @click="getAndDisplayScreenshotFromFile">
                <FolderSearch />
                {{ t('dialog.screenshot_metadata.browse') }}
            </Button>
            <Button size="sm" variant="outline" @click="getAndDisplayLastScreenshot">
                <ImageIcon />
                {{ t('dialog.screenshot_metadata.last_screenshot') }}
            </Button>
            <Button
                v-if="screenshotMetadataDialog.metadata.filePath"
                size="sm"
                variant="outline"
                @click="openImageFolder(screenshotMetadataDialog.metadata.filePath)">
                <FolderOpen />
                {{ t('dialog.screenshot_metadata.open_folder') }}
            </Button>
            <ToggleGroup
                variant="outline"
                type="single"
                size="sm"
                :model-value="currentCategory"
                @update:modelValue="switchCategory">
                <ToggleGroupItem v-for="category in IMAGE_CATEGORIES" :key="category" :value="category" class="px-2.5">
                    {{ t(`dialog.screenshot_metadata.category_${category.toLowerCase()}`) }}
                </ToggleGroupItem>
            </ToggleGroup>
            <div class="flex-1" />
            <InputGroupSearch
                size="sm"
                v-model="screenshotMetadataDialog.search"
                :placeholder="t('dialog.screenshot_metadata.search_placeholder')"
                style="width: 200px"
                @input="screenshotMetadataSearch" />
            <Select :model-value="screenshotMetadataDialog.searchType" @update:modelValue="handleSearchTypeChange">
                <SelectTrigger size="sm" style="width: 150px">
                    <SelectValue :placeholder="t('dialog.screenshot_metadata.search_type_placeholder')" />
                </SelectTrigger>
                <SelectContent>
                    <SelectGroup>
                        <SelectItem v-for="type in screenshotMetadataDialog.searchTypes" :key="type" :value="type">
                            {{ t(screenshotMetadataSearchTypeLabels[type] ?? type) }}
                        </SelectItem>
                    </SelectGroup>
                </SelectContent>
            </Select>
            <span v-if="viewMode !== 'detail' && searchResultsData.length" class="whitespace-pre-wrap text-xs">{{
                t('dialog.screenshot_metadata.result_count', { count: searchResultsData.length })
            }}</span>
            <span v-else-if="screenshotMetadataDialog.searchIndex !== null" class="whitespace-pre-wrap text-xs">{{
                screenshotMetadataDialog.searchIndex + 1 + '/' + screenshotMetadataDialog.searchResults.length
            }}</span>
            <ToggleGroup
                variant="outline"
                type="single"
                size="sm"
                :model-value="viewMode"
                @update:modelValue="setViewMode">
                <ToggleGroupItem value="detail" :title="t('dialog.screenshot_metadata.view_detail')">
                    <ImageIcon />
                </ToggleGroupItem>
                <ToggleGroupItem value="grid" :title="t('dialog.screenshot_metadata.view_grid')">
                    <LayoutGrid />
                </ToggleGroupItem>
                <ToggleGroupItem
                    v-if="searchResultsData.length"
                    value="table"
                    :title="t('dialog.screenshot_metadata.view_table')">
                    <List />
                </ToggleGroupItem>
            </ToggleGroup>
        </div>

        <!-- Search Results Table View -->
        <div v-if="viewMode === 'table'" class="flex-1 min-h-0 overflow-auto">
            <table class="w-full border-collapse text-[13px]">
                <thead class="sticky top-0 z-1 bg-background">
                    <tr>
                        <th
                            class="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground text-left px-3 py-2 border-b whitespace-nowrap select-none cursor-pointer hover:text-foreground"
                            @click="toggleSearchSort('dateTime')">
                            {{ t('dialog.screenshot_metadata.col_date') }}
                            <span v-if="searchSort.key === 'dateTime'" class="ml-1 text-[10px]">{{
                                searchSort.asc ? '↑' : '↓'
                            }}</span>
                        </th>
                        <th
                            class="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground text-left px-3 py-2 border-b whitespace-nowrap select-none cursor-pointer hover:text-foreground"
                            @click="toggleSearchSort('world')">
                            {{ t('dialog.screenshot_metadata.col_world') }}
                            <span v-if="searchSort.key === 'world'" class="ml-1 text-[10px]">{{
                                searchSort.asc ? '↑' : '↓'
                            }}</span>
                        </th>
                        <th
                            v-if="searchHasMatchColumn"
                            class="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground text-left px-3 py-2 border-b whitespace-nowrap select-none cursor-pointer hover:text-foreground"
                            @click="toggleSearchSort('match')">
                            {{ t('dialog.screenshot_metadata.col_match') }}
                            <span v-if="searchSort.key === 'match'" class="ml-1 text-[10px]">{{
                                searchSort.asc ? '↑' : '↓'
                            }}</span>
                        </th>
                        <th
                            class="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground text-left px-3 py-2 border-b whitespace-nowrap select-none cursor-pointer hover:text-foreground"
                            @click="toggleSearchSort('author')">
                            {{ t('dialog.screenshot_metadata.col_author') }}
                            <span v-if="searchSort.key === 'author'" class="ml-1 text-[10px]">{{
                                searchSort.asc ? '↑' : '↓'
                            }}</span>
                        </th>
                        <th
                            class="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground text-left px-3 py-2 border-b whitespace-nowrap select-none cursor-pointer hover:text-foreground w-20"
                            @click="toggleSearchSort('players')">
                            {{ t('dialog.screenshot_metadata.col_players') }}
                            <span v-if="searchSort.key === 'players'" class="ml-1 text-[10px]">{{
                                searchSort.asc ? '↑' : '↓'
                            }}</span>
                        </th>
                        <th
                            class="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground text-left px-3 py-2 border-b whitespace-nowrap select-none w-[100px]">
                            {{ t('dialog.screenshot_metadata.col_resolution') }}
                        </th>
                        <th class="w-8 border-b"></th>
                    </tr>
                </thead>
                <tbody>
                    <tr
                        v-for="(row, idx) in sortedSearchResults"
                        :key="row.filePath"
                        class="group/row cursor-pointer transition-colors duration-100 hover:bg-accent"
                        :class="
                            row.filePath === selectedSearchFilePath ? 'bg-accent border-l-[3px] border-l-primary' : ''
                        "
                        @click="selectSearchResult(idx)">
                        <td
                            class="text-sm px-3 py-2 border-b whitespace-nowrap overflow-hidden text-ellipsis"
                            :class="row.filePath === selectedSearchFilePath ? 'pl-[9px]' : ''">
                            {{ row.dateFormatted }}
                        </td>
                        <td class="text-sm px-3 py-2 border-b whitespace-nowrap overflow-hidden text-ellipsis">
                            {{ row.world || '—' }}
                        </td>
                        <td
                            v-if="searchHasMatchColumn"
                            class="text-sm px-3 py-2 border-b whitespace-nowrap overflow-hidden text-ellipsis text-primary">
                            {{ row.match || '—' }}
                        </td>
                        <td
                            class="text-sm px-3 py-2 border-b whitespace-nowrap overflow-hidden text-ellipsis text-muted-foreground">
                            {{ row.author || '—' }}
                        </td>
                        <td class="text-sm px-3 py-2 border-b whitespace-nowrap overflow-hidden text-ellipsis">
                            <span class="inline-flex items-center gap-1">
                                <Users class="size-3 text-muted-foreground" />
                                {{ row.playerCount }}
                            </span>
                        </td>
                        <td
                            class="text-xs text-muted-foreground px-3 py-2 border-b whitespace-nowrap overflow-hidden text-ellipsis">
                            {{ row.resolution }}
                        </td>
                        <td class="py-2 pr-2 border-b">
                            <ChevronRight
                                class="size-4 text-muted-foreground opacity-0 group-hover/row:opacity-100 transition-opacity duration-150" />
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>

        <!-- Grid View -->
        <div v-else-if="viewMode === 'grid'" class="flex flex-col flex-1 min-h-0 gap-2">
            <div v-if="!isSearchGrid && currentFolderName" class="flex items-center gap-2">
                <ButtonGroup>
                    <Button
                        variant="outline"
                        size="sm"
                        :disabled="!screenshotMetadataDialog.metadata.previousFolderFilePath"
                        @click="navigateCarousel('previousFolderFilePath', 'nextFilePath')">
                        <ChevronsLeft />
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        :disabled="!screenshotMetadataDialog.metadata.nextFolderFilePath"
                        @click="navigateCarousel('nextFolderFilePath', 'nextFilePath')">
                        <ChevronsRight />
                    </Button>
                </ButtonGroup>
                <span class="flex items-center gap-1 text-sm text-muted-foreground">
                    <FolderOpen class="size-3.5" />
                    {{ currentFolderName }}
                    <Badge variant="secondary" class="ml-1">{{ folderFiles.length }}</Badge>
                </span>
            </div>
            <ScreenshotGrid
                :items="gridItems"
                :current-file-path="screenshotMetadataDialog.metadata.filePath"
                @select="selectGridItem" />
        </div>

        <!-- Detail View -->
        <div v-else class="grid flex-1 min-h-0 overflow-hidden gap-4" style="grid-template-columns: 1fr 380px">
            <div class="flex flex-col items-center min-h-0" @dragover.prevent @dragenter.prevent @drop="handleDrop">
                <div class="relative flex-1 w-full min-h-0 flex items-center justify-center">
                    <template v-if="screenshotMetadataDialog.metadata.filePath">
                        <img
                            class="cursor-pointer max-w-full max-h-full object-contain"
                            :src="screenshotImageUrl"
                            @click="showFullscreenImageDialog(screenshotImageUrl)" />
                        <Button
                            variant="ghost"
                            size="icon"
                            class="absolute left-2 top-1/2 -translate-y-1/2 opacity-0 hover:opacity-100 transition-opacity bg-background/50 rounded-full"
                            @click="navigatePrev">
                            <ChevronLeft />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            class="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 hover:opacity-100 transition-opacity bg-background/50 rounded-full"
                            @click="navigateNext">
                            <ChevronRight />
                        </Button>
                    </template>
                    <span v-else class="text-muted-foreground text-sm">{{ t('dialog.screenshot_metadata.drag') }}</span>
                </div>
                <div class="shrink-0 flex flex-col items-center justify-center gap-1 py-2">
                    <span v-if="currentFolderName" class="flex items-center gap-1 text-xs text-muted-foreground">
                        <FolderOpen class="size-3.5" />
                        {{ currentFolderName }}
                    </span>
                    <ButtonGroup class="shadow-lg rounded-lg">
                        <Button
                            v-if="screenshotMetadataDialog.searchIndex === null"
                            variant="outline"
                            size="sm"
                            :disabled="!screenshotMetadataDialog.metadata.previousFolderFilePath"
                            @click="navigateCarousel('previousFolderFilePath', 'nextFilePath')">
                            <ChevronsLeft />
                            <FolderOpen />
                        </Button>
                        <Button variant="outline" size="sm" @click="navigatePrev">
                            <ArrowLeft />
                            <Kbd class="ml-1">{{ isMac ? '⌥' : 'Alt' }}</Kbd>
                            <Kbd>←</Kbd>
                        </Button>
                        <Button variant="outline" size="sm" @click="navigateNext">
                            <Kbd class="ml-1">{{ isMac ? '⌥' : 'Alt' }}</Kbd>
                            <Kbd>→</Kbd>
                            <ArrowRight />
                        </Button>
                        <Button
                            v-if="screenshotMetadataDialog.searchIndex === null"
                            variant="outline"
                            size="sm"
                            :disabled="!screenshotMetadataDialog.metadata.nextFolderFilePath"
                            @click="navigateCarousel('nextFolderFilePath', 'nextFilePath')">
                            <FolderOpen />
                            <ChevronsRight />
                        </Button>
                    </ButtonGroup>
                </div>
            </div>

            <div class="overflow-y-auto pr-1">
                <Button
                    v-if="searchResultsData.length"
                    variant="ghost"
                    size="sm"
                    class="mb-2"
                    @click="viewMode = listViewMode">
                    <ArrowLeft class="size-3.5" />
                    {{ t('dialog.screenshot_metadata.back_to_results', { count: searchResultsData.length }) }}
                </Button>
                <pre
                    v-if="screenshotMetadataDialog.metadata.error"
                    class="whitespace-pre-wrap text-xs pb-4"
                    v-text="screenshotMetadataDialog.metadata.error"></pre>
                <div
                    v-if="screenshotMetadataDialog.metadata.world || screenshotMetadataDialog.metadata.author"
                    class="pb-4">
                    <h4 class="text-[11px] font-medium uppercase tracking-[0.08em] mb-1.5 text-muted-foreground">
                        {{ t('dialog.screenshot_metadata.section_location') }}
                    </h4>
                    <Location
                        v-if="screenshotMetadataDialog.metadata.world"
                        :location="screenshotMetadataDialog.metadata.world.instanceId"
                        :hint="screenshotMetadataDialog.metadata.world.name" />
                    <div
                        v-if="screenshotMetadataDialog.metadata.author"
                        class="flex items-center gap-1 text-muted-foreground">
                        <Camera class="size-3.5 shrink-0" />
                        <DisplayName
                            :userid="screenshotMetadataDialog.metadata.author.id"
                            :hint="screenshotMetadataDialog.metadata.author.displayName" />
                    </div>
                </div>

                <div v-if="screenshotMetadataDialog.metadata.filePath" class="border-t pt-4 pb-4">
                    <h4 class="text-[11px] font-medium uppercase tracking-[0.08em] mb-1.5 text-muted-foreground">
                        {{ t('dialog.screenshot_metadata.section_file_info') }}
                    </h4>
                    <span v-if="screenshotMetadataDialog.metadata.dateTime" class="text-sm">{{
                        formatDateFilter(screenshotMetadataDialog.metadata.dateTime, 'long')
                    }}</span>
                    <br />
                    <span class="text-xs text-muted-foreground">
                        <span
                            v-if="screenshotMetadataDialog.metadata.fileResolution"
                            v-text="screenshotMetadataDialog.metadata.fileResolution"></span>
                        <span
                            v-if="
                                screenshotMetadataDialog.metadata.fileResolution &&
                                screenshotMetadataDialog.metadata.fileSize
                            ">
                            ·
                        </span>
                        <span v-if="screenshotMetadataDialog.metadata.fileSize">{{
                            screenshotMetadataDialog.metadata.fileSize
                        }}</span>
                    </span>
                    <br />
                    <span
                        class="text-xs text-muted-foreground/60"
                        v-text="screenshotMetadataDialog.metadata.fileName"></span>
                </div>

                <div v-if="screenshotMetadataDialog.metadata.note" class="border-t pt-4 pb-4">
                    <h4 class="text-[11px] font-medium uppercase tracking-[0.08em] mb-1.5 text-muted-foreground">
                        {{ t('dialog.screenshot_metadata.section_note') }}
                    </h4>
                    <span class="text-sm text-muted-foreground" v-text="screenshotMetadataDialog.metadata.note"></span>
                </div>

                <div v-if="screenshotMetadataDialog.metadata.filePath" class="border-t pt-4 pb-4">
                    <h4 class="text-[11px] font-medium uppercase tracking-[0.08em] mb-1.5 text-muted-foreground">
                        {{ t('dialog.screenshot_metadata.section_actions') }}
                    </h4>
                    <div class="flex flex-wrap gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            @click="copyImageToClipboard(screenshotMetadataDialog.metadata.filePath)">
                            <Copy />
                            {{ t('dialog.screenshot_metadata.copy_image') }}
                        </Button>
                        <Button
                            v-if="isLocalUserVrcPlusSupporter && screenshotMetadataDialog.metadata.filePath"
                            size="sm"
                            variant="outline"
                            @click="uploadScreenshotToGallery">
                            <Upload />
                            {{ t('dialog.screenshot_metadata.upload') }}
                        </Button>
                        <Button v-if="canReport" size="sm" variant="outline" @click="reportImage">
                            <Flag />
                            {{ t(`dialog.screenshot_metadata.report_${reportTarget.type}`) }}
                        </Button>
                        <Button
                            v-if="!screenshotMetadataDialog.metadata.error"
                            size="sm"
                            variant="destructive"
                            @click="deleteMetadata(screenshotMetadataDialog.metadata.filePath)">
                            <Trash2 />
                            {{ t('dialog.screenshot_metadata.delete_metadata') }}
                        </Button>
                    </div>
                </div>

                <div v-if="screenshotMetadataDialog.metadata.players?.length" class="border-t pt-4 pb-4">
                    <h4 class="text-[11px] font-medium uppercase tracking-[0.08em] mb-1.5 text-muted-foreground">
                        {{ t('dialog.screenshot_metadata.section_players') }} ({{
                            screenshotMetadataDialog.metadata.players.length
                        }})
                    </h4>
                    <div class="flex flex-wrap gap-1">
                        <Badge
                            v-for="user in screenshotMetadataDialog.metadata.players"
                            :key="user.id"
                            variant="secondary"
                            class="cursor-pointer hover:bg-accent transition-colors"
                            @click="lookupUser(user)">
                            {{ user.displayName }}
                            <span v-if="friends.has(user.id)">{{
                                localFavoriteFriends.has(user.id) ? '⭐' : '💚'
                            }}</span>
                        </Badge>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
    import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { useMagicKeys, whenever } from '@vueuse/core';
    import { onMounted, onUnmounted, reactive, ref, computed, watch } from 'vue';
    import {
        useAdvancedSettingsStore,
        useFriendStore,
        useGalleryStore,
        useModerationStore,
        useUserStore,
        useVrcxStore
    } from '@/stores';
    import {
        ArrowLeft,
        ArrowRight,
        Camera,
        ChevronLeft,
        ChevronRight,
        ChevronsLeft,
        ChevronsRight,
        Copy,
        Flag,
        FolderOpen,
        FolderSearch,
        ImageIcon,
        LayoutGrid,
        List,
        Trash2,
        Upload,
        Users
    } from 'lucide-vue-next';
    import { Badge } from '@/components/ui/badge';
    import { Button } from '@/components/ui/button';
    import { ButtonGroup } from '@/components/ui/button-group';
    import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
    import ScreenshotGrid from './components/ScreenshotGrid.vue';
    import { InputGroupSearch } from '@/components/ui/input-group';
    import { Kbd } from '@/components/ui/kbd';

    import { extractFileId, formatDateFilter } from '@/shared/utils';
    import { database } from '@/services/database';
    import { storeToRefs } from 'pinia';
    import { toast } from 'vue-sonner';
    import { useI18n } from 'vue-i18n';
    import { useRouter } from 'vue-router';
    import { queryRequest, vrcPlusImageRequest } from '@/api';
    import { lookupUser } from '@/coordinators/userCoordinator';

    const router = useRouter();
    const { t } = useI18n();

    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;

    const { showFullscreenImageDialog, handleGalleryImageAdd } = useGalleryStore();
    const advancedSettingsStore = useAdvancedSettingsStore();
    const { currentlyDroppingFile } = storeToRefs(useVrcxStore());
    const { showModerationReportDialog } = useModerationStore();
    const { currentUser, isLocalUserVrcPlusSupporter } = storeToRefs(useUserStore());
    const { fullscreenImageDialog } = storeToRefs(useGalleryStore());
    const { friends, localFavoriteFriends } = storeToRefs(useFriendStore());

    const screenshotMetadataDialog = reactive({
        loading: false,
        search: '',
        searchType: 'Player Name',
        searchTypes: ['Player Name', 'Player ID', 'World Name', 'World ID'],
        searchIndex: null,
        searchResults: null,
        metadata: {},
        isUploading: false
    });

    const screenshotMetadataSearchTypeLabels = {
        'Player Name': 'dialog.screenshot_metadata.search_types.player_name',
        'Player ID': 'dialog.screenshot_metadata.search_types.player_id',
        'World Name': 'dialog.screenshot_metadata.search_types.world_name',
        'World ID': 'dialog.screenshot_metadata.search_types.world_id'
    };

    const viewMode = ref('detail');
    const searchResultsData = ref([]);
    const selectedSearchFilePath = ref(null);
    const searchSort = reactive({ key: 'dateTime', asc: false });

    const screenshotImageUrl = ref('');

    const currentFolderName = computed(() => screenshotMetadataDialog.metadata.filePath?.split(/[\\/]/).at(-2) ?? '');

    const IMAGE_CATEGORIES = ['Photos', 'Prints', 'Stickers', 'Emoji'];

    const currentCategory = computed(() => {
        const folders = screenshotMetadataDialog.metadata.filePath?.split(/[\\/]/).slice(-3, -1) ?? [];
        return folders.find((folder) => IMAGE_CATEGORIES.includes(folder)) ?? 'Photos';
    });

    // Matches the file names VRCX gives saved prints, stickers and emoji
    const SAVED_IMAGE_REGEX =
        /^(?<name>.*?)(?:_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:\.\d+)?)?_(?<id>(?<prefix>prnt|inv)_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?<emoji>_.*animationStyle)?/i;

    const reportTarget = computed(() => {
        const groups = screenshotMetadataDialog.metadata.fileName?.match(SAVED_IMAGE_REGEX)?.groups;
        if (!groups) {
            return null;
        }
        const inventoryType = groups.emoji ? 'emoji' : 'sticker';
        return {
            type: groups.prefix === 'prnt' ? 'print' : inventoryType,
            contentId: groups.id,
            displayName: groups.name
        };
    });

    const canReport = computed(() => {
        if (!reportTarget.value) {
            return false;
        }
        if (reportTarget.value.type === 'print') {
            return screenshotMetadataDialog.metadata.author?.id !== currentUser.value.id;
        }
        return reportTarget.value.displayName !== currentUser.value.displayName;
    });

    async function switchCategory(category) {
        if (!category) {
            return;
        }
        const keepGrid = viewMode.value === 'grid';
        const path =
            category === 'Photos'
                ? await AppApi.GetLastScreenshot()
                : await AppApi.GetLastUGCImage(advancedSettingsStore.ugcFolderPath, category);
        if (!path) {
            toast.info(t('dialog.screenshot_metadata.no_images'));
            return;
        }
        screenshotMetadataResetSearch();
        await getAndDisplayScreenshot(path);
        if (keepGrid) {
            setViewMode('grid');
        }
    }

    const listViewMode = ref('table');
    const folderFiles = ref([]);
    const isSearchGrid = computed(() => searchResultsData.value.length > 0);

    const gridItems = computed(() => {
        if (isSearchGrid.value) {
            return sortedSearchResults.value.map((row) => ({
                filePath: row.filePath,
                caption: [row.dateFormatted, row.world].filter(Boolean).join(' · ')
            }));
        }
        return folderFiles.value.map((filePath) => ({ filePath }));
    });

    watch(
        () => screenshotMetadataDialog.metadata.filePath?.replace(/[\\/][^\\/]*$/, ''),
        () => {
            if (viewMode.value === 'grid' && !isSearchGrid.value) {
                loadFolderFiles();
            }
        }
    );

    async function loadFolderFiles() {
        const path = screenshotMetadataDialog.metadata.filePath;
        folderFiles.value = path ? JSON.parse(await AppApi.GetScreenshotFolderFiles(path)) : [];
    }

    function setViewMode(mode) {
        if (!mode) {
            return;
        }
        if (mode !== 'detail') {
            listViewMode.value = mode;
        }
        if (mode === 'grid' && !isSearchGrid.value) {
            loadFolderFiles();
        }
        viewMode.value = mode;
    }

    function selectGridItem(index) {
        if (isSearchGrid.value) {
            selectSearchResult(index);
            return;
        }
        viewMode.value = 'detail';
        getAndDisplayScreenshot(folderFiles.value[index]);
    }

    watch(() => screenshotMetadataDialog.metadata.filePath, loadScreenshotImage, { immediate: true });

    async function loadScreenshotImage(path) {
        const dataUrl = path ? await AppApi.GetImageBase64(path) : null;
        if (path !== screenshotMetadataDialog.metadata.filePath) return;
        screenshotImageUrl.value = dataUrl || '';
        if (fullscreenImageDialog.value.visible) {
            showFullscreenImageDialog(screenshotImageUrl.value);
        }
    }

    const searchHasMatchColumn = computed(() => {
        const type = screenshotMetadataDialog.searchType;
        return type === 'Player Name' || type === 'Player ID';
    });

    const sortedSearchResults = computed(() => {
        const data = [...searchResultsData.value];
        const { key, asc } = searchSort;
        data.sort((a, b) => {
            let va = a[key];
            let vb = b[key];
            if (typeof va === 'string') va = va.toLowerCase();
            if (typeof vb === 'string') vb = vb.toLowerCase();
            if (va < vb) return asc ? -1 : 1;
            if (va > vb) return asc ? 1 : -1;
            return 0;
        });
        return data;
    });

    function toggleSearchSort(key) {
        if (searchSort.key === key) {
            searchSort.asc = !searchSort.asc;
        } else {
            searchSort.key = key;
            searchSort.asc = key === 'dateTime' ? false : true;
        }
    }

    function selectSearchResult(idx) {
        const row = sortedSearchResults.value[idx];
        if (!row) return;
        screenshotMetadataDialog.searchIndex = idx;
        selectedSearchFilePath.value = row.filePath;
        viewMode.value = 'detail';
        getAndDisplayScreenshot(row.filePath, false);
    }

    async function loadSearchResultsMetadata(filePaths, query, searchType) {
        const results = [];
        const lowerQuery = String(query).toLowerCase();
        const promises = filePaths.map(async (filePath) => {
            try {
                const metaJson = await AppApi.GetScreenshotMetadata(filePath);
                const meta = JSON.parse(metaJson);
                const extraJson = await AppApi.GetExtraScreenshotData(filePath, false);
                const extra = JSON.parse(extraJson);

                let dateTime = 0;
                let dateFormatted = '—';
                if (meta.timestamp) {
                    dateTime = Date.parse(meta.timestamp);
                } else if (extra.creationDate) {
                    dateTime = Date.parse(extra.creationDate);
                }
                if (dateTime) {
                    dateFormatted = formatDateFilter(dateTime, 'short');
                }

                let match = '';
                if (searchType === 0) {
                    const matched =
                        meta.players?.filter((p) => p.displayName?.toLowerCase().includes(lowerQuery)) || [];
                    match = matched.map((p) => p.displayName).join(', ');
                } else if (searchType === 1) {
                    const matched = meta.players?.find((p) => p.id === query);
                    match = matched?.displayName || '';
                }

                results.push({
                    filePath,
                    dateTime,
                    dateFormatted,
                    world: meta.world?.name || '',
                    playerCount: meta.players?.length || 0,
                    players: meta.players?.length || 0,
                    resolution: extra.fileResolution || '',
                    match,
                    author: meta.author?.displayName || ''
                });
            } catch (e) {
                console.error('Error loading metadata for', filePath, e);
            }
        });
        await Promise.all(promises);
        return results;
    }

    const screenshotMetadataSearchInputs = ref(0);

    onMounted(() => {
        if (!screenshotMetadataDialog.metadata.filePath) {
            getAndDisplayLastScreenshot();
        }
    });

    // Keyboard shortcuts: Alt+Left (prev) / Alt+Right (next)
    const keys = useMagicKeys();
    const stopPrevWatch = whenever(keys['Alt+ArrowLeft'], () => {
        navigatePrev();
    });
    const stopNextWatch = whenever(keys['Alt+ArrowRight'], () => {
        navigateNext();
    });
    onUnmounted(() => {
        stopPrevWatch();
        stopNextWatch();
    });

    function navigatePrev() {
        const D = screenshotMetadataDialog;

        if (D.searchIndex !== null) {
            const filesArr = D.searchResults;
            let searchIndex = D.searchIndex;
            if (searchIndex > 0) {
                getAndDisplayScreenshot(filesArr[searchIndex - 1], false);
                searchIndex--;
            } else {
                getAndDisplayScreenshot(filesArr[filesArr.length - 1], false);
                searchIndex = filesArr.length - 1;
            }
            D.searchIndex = searchIndex;
            return;
        }

        navigateCarousel('previousFilePath');

        if (fullscreenImageDialog.value.visible) {
            // TODO
        }
    }

    function navigateNext() {
        const D = screenshotMetadataDialog;

        if (D.searchIndex !== null) {
            const filesArr = D.searchResults;
            let searchIndex = D.searchIndex;
            if (searchIndex < filesArr.length - 1) {
                getAndDisplayScreenshot(filesArr[searchIndex + 1], false);
                searchIndex++;
            } else {
                getAndDisplayScreenshot(filesArr[0], false);
                searchIndex = 0;
            }
            D.searchIndex = searchIndex;
            return;
        }

        navigateCarousel('nextFilePath');

        if (fullscreenImageDialog.value.visible) {
            // TODO
        }
    }

    function goBack() {
        router.push({ name: 'tools' });
    }

    /**
     * @param event
     */
    function handleDrop(event) {
        if (currentlyDroppingFile.value === null) {
            return;
        }
        console.log('Dropped file into viewer: ', currentlyDroppingFile.value);

        screenshotMetadataResetSearch();
        getAndDisplayScreenshot(currentlyDroppingFile.value);

        event.preventDefault();
    }

    async function getAndDisplayScreenshotFromFile() {
        let filePath = '';

        if (LINUX) {
            filePath = await window.electron.openFileDialog();
        } else {
            filePath = await AppApi.OpenFileSelectorDialog(
                await AppApi.GetVRChatPhotosLocation(),
                '.png',
                'PNG Files (*.png)|*.png'
            );
        }

        if (filePath === '') {
            return;
        }

        screenshotMetadataResetSearch();
        getAndDisplayScreenshot(filePath);
    }

    function getAndDisplayLastScreenshot() {
        screenshotMetadataResetSearch();
        AppApi.GetLastScreenshot().then((path) => {
            if (!path) {
                return;
            }
            getAndDisplayScreenshot(path);
        });
    }

    /**
     * @param path
     */
    function copyImageToClipboard(path) {
        if (!path) {
            return;
        }
        AppApi.CopyImageToClipboard(path).then(() => {
            toast.success('Image copied to clipboard');
        });
    }
    /**
     * @param path
     */
    function openImageFolder(path) {
        if (!path) {
            return;
        }
        AppApi.OpenFolderAndSelectItem(path).then(() => {
            toast.success('Opened image folder');
        });
    }
    /**
     * @param path
     */
    function deleteMetadata(path) {
        if (!path) {
            return;
        }
        AppApi.DeleteScreenshotMetadata(path).then((result) => {
            if (!result) {
                toast.error(t('message.screenshot_metadata.delete_failed'));
                return;
            }
            toast.success(t('message.screenshot_metadata.deleted'));
            const D = screenshotMetadataDialog;
            getAndDisplayScreenshot(D.metadata.filePath, true);
        });
    }
    async function reportImage() {
        const { type, contentId, displayName } = reportTarget.value;
        const { note } = screenshotMetadataDialog.metadata;
        const details = type === 'print' ? undefined : await getInventoryReportDetails(contentId, displayName);
        showModerationReportDialog({ type, contentId, contentName: note || displayName, details });
    }

    /**
     * @param {string} inventoryId
     * @param {string} displayName
     */
    async function getInventoryReportDetails(inventoryId, displayName) {
        try {
            const userId = await database.getUserIdFromDisplayName(displayName);
            if (!userId) {
                return undefined;
            }
            const { json } = await queryRequest.fetch('userInventoryItem', { inventoryId, userId });
            const fileId = json.metadata?.fileId || extractFileId(json.metadata?.imageUrl ?? json.imageUrl);
            return { holderId: json.holderId, ...(fileId && { fileId }) };
        } catch (err) {
            console.error('Failed to load inventory item for report:', err);
            return undefined;
        }
    }

    function uploadScreenshotToGallery() {
        const D = screenshotMetadataDialog;
        if (D.metadata.fileSizeBytes > 10000000) {
            toast.error(t('message.file.too_large'));
            return;
        }
        D.isUploading = true;
        AppApi.GetScreenshotBase64(D.metadata.filePath)
            .then((base64Body) => {
                vrcPlusImageRequest
                    .uploadGalleryImage(base64Body)
                    .then((args) => {
                        handleGalleryImageAdd(args);
                        toast.success(t('message.gallery.uploaded'));
                        return args;
                    })
                    .finally(() => {
                        D.isUploading = false;
                    });
            })
            .catch((err) => {
                toast.error(t('message.gallery.failed'));
                console.error(err);
                D.isUploading = false;
            });
    }
    function screenshotMetadataSearch() {
        const D = screenshotMetadataDialog;

        screenshotMetadataSearchInputs.value++;
        let current = screenshotMetadataSearchInputs.value;
        setTimeout(() => {
            if (current !== screenshotMetadataSearchInputs.value) {
                return;
            }
            screenshotMetadataSearchInputs.value = 0;

            const search = D.search.trim();
            if (search.length < 3) {
                D.searchIndex = null;
                D.searchResults = null;
                searchResultsData.value = [];
                selectedSearchFilePath.value = null;
                viewMode.value = 'detail';

                if (search.length === 0) {
                    screenshotMetadataResetSearch();
                    if (D.metadata.filePath !== null) {
                        getAndDisplayScreenshot(D.metadata.filePath, true);
                    }
                }
                return;
            }

            const searchType = D.searchTypes.indexOf(D.searchType);
            D.loading = true;
            AppApi.FindScreenshotsBySearch(search, searchType)
                .then(async (json) => {
                    const results = JSON.parse(json);

                    if (results.length === 0) {
                        D.metadata = {};
                        D.metadata.error = t('dialog.screenshot_metadata.no_results');

                        D.searchIndex = null;
                        D.searchResults = null;
                        searchResultsData.value = [];
                        viewMode.value = 'detail';
                        return;
                    }

                    D.searchIndex = 0;
                    D.searchResults = results;

                    const enriched = await loadSearchResultsMetadata(results, search, searchType);
                    searchResultsData.value = enriched;
                    viewMode.value = listViewMode.value;
                })
                .finally(() => {
                    D.loading = false;
                });
        }, 500);
    }

    /**
     * @param value
     */
    function handleSearchTypeChange(value) {
        screenshotMetadataDialog.searchType = value;
        screenshotMetadataSearch();
    }

    function screenshotMetadataResetSearch() {
        const D = screenshotMetadataDialog;

        D.search = '';
        D.searchIndex = null;
        D.searchResults = null;
        searchResultsData.value = [];
        selectedSearchFilePath.value = null;
        viewMode.value = 'detail';
    }

    /**
     * @param path
     * @param needsCarouselFiles
     */
    async function getAndDisplayScreenshot(path, needsCarouselFiles = true) {
        const metadata = await loadScreenshotMetadata(path, needsCarouselFiles);
        if (!metadata) {
            screenshotMetadataDialog.metadata = { error: t('dialog.screenshot_metadata.invalid_file') };
            return;
        }
        displayScreenshotMetadata(metadata);
    }

    /**
     * @param {'previousFilePath' | 'nextFilePath' | 'previousFolderFilePath' | 'nextFolderFilePath'} target
     * @param {'previousFilePath' | 'nextFilePath'} skipDirection - Where to go when a file can't be read
     */
    async function navigateCarousel(target, skipDirection = target) {
        let path = screenshotMetadataDialog.metadata[target];
        while (path) {
            const metadata = await loadScreenshotMetadata(path, true);
            if (metadata) {
                displayScreenshotMetadata(metadata);
                return;
            }
            const extraData = await getExtraScreenshotData(path, true);
            path = extraData?.[skipDirection];
        }
    }

    /**
     * Returns null when the file can't be read as a screenshot. See docs/screenshotMetadata.json for schema
     *
     * @param {string} path
     * @param {boolean} needsCarouselFiles - Whether or not to get the last/next files for the carousel
     */
    async function loadScreenshotMetadata(path, needsCarouselFiles) {
        const D = screenshotMetadataDialog;
        D.loading = true;
        try {
            const metadata = JSON.parse(await AppApi.GetScreenshotMetadata(path));
            if (!metadata?.sourceFile) {
                return null;
            }
            const extraData = await getExtraScreenshotData(metadata.sourceFile, needsCarouselFiles);
            if (!extraData?.filePath) {
                return null;
            }
            return Object.assign(metadata, extraData);
        } catch (err) {
            console.error('Error loading screenshot metadata:', path, err);
            return null;
        } finally {
            D.loading = false;
        }
    }

    /**
     * @param {string} path
     * @param {boolean} needsCarouselFiles
     */
    async function getExtraScreenshotData(path, needsCarouselFiles) {
        try {
            return JSON.parse(await AppApi.GetExtraScreenshotData(path, needsCarouselFiles));
        } catch (err) {
            console.error('Error loading screenshot file data:', path, err);
            return null;
        }
    }

    /**
     * @param {object} metadata - Parsed screenshot metadata merged with extra file data
     */
    function displayScreenshotMetadata(metadata) {
        let time;
        let date;
        const D = screenshotMetadataDialog;
        D.metadata = metadata;

        const regex = metadata.fileName?.match(
            /VRChat_((\d{3,})x(\d{3,})_(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})\.(\d{1,})|(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})\.(\d{3})_(\d{3,})x(\d{3,}))/
        );
        if (regex) {
            if (typeof regex[2] !== 'undefined' && regex[4].length === 4) {
                date = `${regex[4]}-${regex[5]}-${regex[6]}`;
                time = `${regex[7]}:${regex[8]}:${regex[9]}`;
                D.metadata.dateTime = Date.parse(`${date} ${time}`);
            } else if (typeof regex[11] !== 'undefined' && regex[11].length === 4) {
                date = `${regex[11]}-${regex[12]}-${regex[13]}`;
                time = `${regex[14]}:${regex[15]}:${regex[16]}`;
                D.metadata.dateTime = Date.parse(`${date} ${time}`);
            }
        }
        if (metadata.timestamp) {
            D.metadata.dateTime = Date.parse(metadata.timestamp);
        }
        if (!D.metadata.dateTime) {
            D.metadata.dateTime = Date.parse(metadata.creationDate);
        }
    }
</script>
