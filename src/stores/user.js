import { computed, reactive, ref, shallowReactive, watch } from 'vue';
import { defineStore } from 'pinia';
import { useI18n } from 'vue-i18n';

import {
    compareByCreatedAt,
    compareByDisplayName,
    compareByLocationAt,
    compareByName,
    compareByUpdatedAt,
    isRealInstance,
    parseLocation,
    replaceBioSymbols
} from '../shared/utils';
import { getAllGroupMemos, getAllUserMemos } from '../coordinators/memoCoordinator';
import { queryRequest, userRequest, cosmeticsRequest, marketplaceRequest, miscRequest } from '../api';
import { AppDebug } from '../services/appConfig';
import { database } from '../services/database';
import { processBulk } from '../services/request';
import { runUpdateCurrentUserLocationFlow } from '../coordinators/locationCoordinator';
import { useAppearanceSettingsStore } from './settings/appearance';
import { useFriendStore } from './friend';
import { useInstanceStore } from './instance';
import { useLocationStore } from './location';
import { useModalStore } from './modal';
import { syncFriendSearchIndex } from '../coordinators/searchIndexCoordinator';
import { useUiStore } from './ui';
import { watchState } from '../services/watchState';

export const useUserStore = defineStore('User', () => {
    const appearanceSettingsStore = useAppearanceSettingsStore();
    const friendStore = useFriendStore();
    const locationStore = useLocationStore();
    const instanceStore = useInstanceStore();
    const modalStore = useModalStore();
    const uiStore = useUiStore();
    const { t } = useI18n();

    const currentUser = ref(
        /** @type {import('@/types/vrcx').VrcxCurrentUser} */ {
            acceptedPrivacyVersion: 0,
            acceptedTOSVersion: 0,
            accountDeletionDate: null,
            accountDeletionLog: null,
            accountStanding: '',
            activeFriends: [],
            ageVerificationStatus: '',
            ageVerified: false,
            allowAvatarCopying: false,
            appleDetails: {},
            appleId: '',
            badges: [],
            bannerColor: '',
            bannerType: 'color',
            bannerUrl: '',
            bio: '',
            bioLinks: [],
            completedTutorials: [],
            currentAvatar: '',
            currentAvatarImageUrl: '',
            currentAvatarTags: [],
            currentAvatarThumbnailImageUrl: '',
            date_joined: '',
            developerType: '',
            discordDetails: {
                global_name: '',
                id: ''
            },
            discordId: '',
            displayName: '',
            emailVerified: false,
            fallbackAvatar: '',
            friendGroupNames: [],
            friendKey: '',
            friends: [],
            googleDetails: {},
            googleId: '',
            hasAcceptedDiscordSocialSDKPerms: false,
            hasBirthday: false,
            hasDiscordFriendsOptOut: false,
            hasEmail: false,
            hasLoggedInFromClient: false,
            hasPendingEmail: false,
            hasSharedConnectionsOptOut: false,
            hideContentFilterSettings: false,
            homeLocation: '',
            id: '',
            isAdult: true,
            isBoopingEnabled: false,
            isEconomyCreator: false,
            isFriend: false,
            isTemporary: false,
            iconFrame: '',
            iconUrl: '',
            last_activity: '',
            last_login: '',
            last_mobile: null,
            last_platform: '',
            nameplateEffect: '',
            obfuscatedEmail: '',
            obfuscatedPendingEmail: '',
            oculusId: '',
            offlineFriends: [],
            onlineFriends: [],
            pastDisplayNames: [],
            picoId: '',
            platform_history: [],
            presence: {
                avatarThumbnail: '',
                currentAvatarTags: '',
                debugflag: '',
                displayName: '',
                groups: [],
                id: '',
                instance: '',
                instanceType: '',
                platform: '',
                profilePicOverride: '',
                status: '',
                travelingToInstance: '',
                travelingToWorld: '',
                userIcon: '',
                world: ''
            },
            profileEffect: '',
            profilePicOverride: '',
            profilePicOverrideThumbnail: '',
            pronouns: '',
            pronounsHistory: [],
            queuedInstance: '',
            receiveMobileInvitations: false,
            state: '',
            status: '',
            statusDescription: '',
            statusFirstTime: false,
            statusHistory: [],
            steamDetails: {},
            steamId: '',
            tags: [],
            temporaryExpiryDate: null,
            twitchDetails: {
                display_name: '',
                id: '',
                login: '',
                profile_image_url: ''
            },
            twitchId: '',
            twoFactorAuthEnabled: false,
            twoFactorAuthEnabledDate: null,
            unsubscribe: false,
            updated_at: '',
            userIcon: '',
            userLanguage: '',
            userLanguageCode: '',
            username: '',
            usesGeneratedPassword: false,
            viveId: '',
            // VRCX
            $online_for: Date.now(),
            $offline_for: null,
            $location_at: Date.now(),
            $travelingToTime: Date.now(),
            $previousAvatarSwapTime: null,
            $homeLocation: {},
            $isVRCPlus: false,
            $isModerator: false,
            $isTroll: false,
            $isProbableTroll: false,
            $trustLevel: 'Visitor',
            $trustClass: 'x-tag-untrusted',
            $userColour: '',
            $trustSortNum: 1,
            $languages: [],
            $locationTag: '',
            $travelingToLocation: ''
        }
    );

    const currentUserCredits = ref(null);

    const userDialog = ref({
        visible: false,
        loading: false,
        activeTab: 'Info',
        lastActiveTab: 'Info',
        id: '',
        ref: {},
        publicProfileRef: {},
        theme: {
            iconColor: '',
            buttonColor: '',
            subtextColor: ''
        },
        friend: {},
        isFriend: false,
        note: '',
        incomingRequest: false,
        outgoingRequest: false,
        isBlock: false,
        isMute: false,
        isHideAvatar: false,
        isShowAvatar: false,
        isInteractOff: false,
        isMuteChat: false,
        isFavorite: false,
        $location: {},
        $homeLocationName: '',
        users: [],
        instance: {
            id: '',
            tag: '',
            $location: {},
            friendCount: 0,
            users: [],
            shortName: '',
            ref: {}
        },
        worlds: [],
        avatars: [],
        licensedAvatars: [],
        isWorldsLoading: false,
        isFavoriteWorldsLoading: false,
        isAvatarsLoading: false,
        isGroupsLoading: false,
        userFavoriteWorlds: [],
        userGroups: {
            groups: [],
            ownGroups: [],
            mutualGroups: [],
            remainingGroups: []
        },

        worldSorting: {
            name: 'dialog.user.worlds.sorting.updated',
            value: 'updated'
        },
        worldOrder: {
            name: 'dialog.user.worlds.order.descending',
            value: 'descending'
        },
        groupSorting: {
            name: 'dialog.user.groups.sorting.alphabetical',
            value: 'alphabetical'
        },
        mutualFriendSorting: {
            name: 'dialog.user.mutual_friends.sorting.alphabetical',
            value: 'alphabetical'
        },
        avatarSorting: 'update',
        avatarReleaseStatus: 'all',
        activityPeriodDays: '30',
        memo: '',
        $avatarInfo: {
            ownerId: '',
            avatarName: '',
            fileCreatedAt: ''
        },
        representedGroup: {
            bannerId: '',
            bannerUrl: '',
            description: '',
            discriminator: '',
            groupId: '',
            iconUrl: '',
            id: '',
            isRepresenting: false,
            memberCount: 0,
            memberVisibility: '',
            name: '',
            ownerId: '',
            privacy: '',
            shortCode: '',
            $thumbnailUrl: '',
            $memberId: ''
        },
        isRepresentedGroupLoading: false,
        joinCount: 0,
        timeSpent: 0,
        lastSeen: '',
        avatarModeration: 0,
        previousDisplayNames: [],
        dateFriended: '',
        unFriended: false,
        dateFriendedInfo: [],
        mutualFriendCount: 0,
        mutualGroupCount: 0,
        mutualFriends: [],
        isMutualFriendsLoading: false
    });

    const editProfileDialog = ref({
        visible: false,
        loading: false,
        selfProfileRef: {},
        status: '',
        statusDescription: '',
        pronouns: '',
        bio: '',
        bioLinks: [],
        socialStatusHistoryTable: [],
        bannerColor: '',
        bannerUrl: '',
        bannerType: '',
        userIcon: '',
        iconUrl: '',
        themes: [],
        themeId: '',
        themeName: '',
        themeButtonColor: '',
        themeIconColor: '',
        themeSubtextColor: '',
        backgroundType: 'default',
        backgroundTextureId: '',
        backgroundGradientBottom: '',
        backgroundGradientTop: '',
        nameplateEffect: '',
        profileEffect: '',
        iconFrame: ''
    });

    const currentTravelers = reactive(new Map());
    const subsetOfLanguages = ref([]);
    const sendBoopDialog = ref({
        visible: false,
        userId: ''
    });
    const showUserDialogHistory = reactive(new Set());
    const customUserTags = reactive(new Map());

    const state = reactive({
        instancePlayerCount: new Map(),
        lastNoteCheck: null,
        lastDbNoteDate: null,
        notes: new Map()
    });

    const cachedUsers = shallowReactive(new Map());
    const cachedProfiles = ref(new Map());
    const cachedUserIdsByDisplayName = shallowReactive(new Map());

    const cachedProfileEffects = shallowReactive(new Map());
    const cachedIconFrames = shallowReactive(new Map());
    const cachedNameplateEffects = shallowReactive(new Map());

    const cachedPurchases = ref(new Map());
    const activePurchases = computed(() =>
        Array.from(cachedPurchases.value.values()).filter(
            (purchase) => purchase.purchaseActive && purchase.buyerId === currentUser.value.id
        )
    );
    const ownedListingIds = computed(() => new Set(activePurchases.value.map((purchase) => purchase.listingId)));
    const ownedProductIds = computed(
        () =>
            new Set(activePurchases.value.flatMap((purchase) => (purchase.products ?? []).map((product) => product.id)))
    );

    const currentUserClientConfig = ref({
        accessReduceDecorAnim: false,
        configString: ''
    });

    function addCachedUserDisplayNameEntry(displayName, userId) {
        if (!displayName || !userId) {
            return;
        }
        let userIds = cachedUserIdsByDisplayName.get(displayName);
        if (!userIds) {
            userIds = new Set();
            cachedUserIdsByDisplayName.set(displayName, userIds);
        }
        userIds.add(userId);
    }

    function removeCachedUserDisplayNameEntry(displayName, userId) {
        if (!displayName || !userId) {
            return;
        }
        const userIds = cachedUserIdsByDisplayName.get(displayName);
        if (!userIds) {
            return;
        }
        userIds.delete(userId);
        if (userIds.size === 0) {
            cachedUserIdsByDisplayName.delete(displayName);
        }
    }

    function syncCachedUserDisplayName(ref, previousDisplayName = '') {
        if (!ref?.id) {
            return;
        }
        if (previousDisplayName && previousDisplayName !== ref.displayName) {
            removeCachedUserDisplayNameEntry(previousDisplayName, ref.id);
        }
        addCachedUserDisplayNameEntry(ref.displayName, ref.id);
    }

    function setCachedUser(ref, previousDisplayName = '', { skipIndex = false } = {}) {
        if (!ref?.id) {
            return;
        }
        cachedUsers.set(ref.id, ref);
        if (!skipIndex) {
            syncCachedUserDisplayName(ref, previousDisplayName);
        }
    }

    function deleteCachedUser(userId) {
        const ref = cachedUsers.get(userId);
        if (!ref) {
            return false;
        }
        removeCachedUserDisplayNameEntry(ref.displayName, userId);
        return cachedUsers.delete(userId);
    }

    function deleteCachedProfile(userId) {
        const ref = cachedProfiles.value.get(userId);
        if (!ref) {
            return false;
        }
        return cachedProfiles.value.delete(userId);
    }

    function clearCachedUsers() {
        cachedUsers.clear();
        cachedProfiles.value.clear();
        cachedUserIdsByDisplayName.clear();
        cachedPurchases.value.clear();
    }

    function setCachedPurchases(purchases) {
        for (const purchase of purchases) {
            cachedPurchases.value.set(purchase.purchaseId, purchase);
        }
    }

    async function getAllProductPurchases() {
        await processBulk({
            fn: marketplaceRequest.getProductPurchases,
            N: 0,
            params: {
                buyerId: currentUser.value.id,
                order: 'desc',
                sort: 'purchaseDate',
                n: 50,
                offset: 0
            }
        });
    }

    function rebuildCachedUserDisplayNameIndex() {
        cachedUserIdsByDisplayName.clear();
        for (const ref of cachedUsers.values()) {
            addCachedUserDisplayNameEntry(ref.displayName, ref.id);
        }
    }

    const isLocalUserVrcPlusSupporter = computed(() => currentUser.value.$isVRCPlus || AppDebug.debugVrcPlus);

    watch(
        () => watchState.isLoggedIn,
        (isLoggedIn) => {
            if (!isLoggedIn) {
                currentTravelers.clear();
                showUserDialogHistory.clear();
                state.instancePlayerCount.clear();
                customUserTags.clear();
                state.notes.clear();
                subsetOfLanguages.value = [];
                uiStore.clearDialogCrumbs();
            }
        },
        { flush: 'sync' }
    );

    watch(
        () => watchState.isFriendsLoaded,
        (isFriendsLoaded) => {
            if (isFriendsLoaded) {
                getAllUserMemos();
                getAllGroupMemos();
                initUserNotes();
            }
        },
        { flush: 'sync' }
    );

    /**
     * @param {object} ref
     */
    function applyUserLanguage(ref) {
        if (!ref || !ref.tags || !subsetOfLanguages.value) {
            return;
        }

        ref.$languages = [];
        const languagePrefix = 'language_';
        const prefixLength = languagePrefix.length;

        for (const tag of ref.tags) {
            if (tag.startsWith(languagePrefix)) {
                const key = tag.substring(prefixLength);
                const value = subsetOfLanguages.value[key];

                if (value !== undefined) {
                    ref.$languages.push({ key, value });
                }
            }
        }
    }

    /**
     * @param {object} ref
     */
    function applyPresenceLocation(ref) {
        const presence = ref.presence;
        if (isRealInstance(presence.world)) {
            ref.$locationTag = `${presence.world}:${presence.instance}`;
        } else {
            ref.$locationTag = presence.world;
        }
        if (isRealInstance(presence.travelingToWorld)) {
            ref.$travelingToLocation = `${presence.travelingToWorld}:${presence.travelingToInstance}`;
        } else {
            ref.$travelingToLocation = presence.travelingToWorld;
        }
        runUpdateCurrentUserLocationFlow();
    }

    /**
     * @param {boolean} updateInstanceOccupants
     */
    function applyUserDialogLocation(updateInstanceOccupants = false) {
        let addUser;
        let friend;
        let ref;
        const D = userDialog.value;
        if (!D.visible) {
            return;
        }
        const L = parseLocation(D.ref.$location?.tag);
        if (updateInstanceOccupants && L.isRealInstance) {
            queryRequest.fetch('instance.force', {
                worldId: L.worldId,
                instanceId: L.instanceId
            });
        }
        D.$location = L;
        L.user = {};
        const cachedOwnerId = instanceStore.cachedInstances.get(L.tag)?.ownerId;
        if (!L.userId && cachedOwnerId && !cachedOwnerId.startsWith('grp_')) {
            L.userId = cachedOwnerId;
        }
        if (L.userId) {
            ref = cachedUsers.get(L.userId);
            if (typeof ref === 'undefined') {
                userRequest
                    .getUser({
                        userId: L.userId
                    })
                    .then((args) => {
                        if (args.ref.id === L.userId) {
                            Object.assign(L.user, args.ref);
                            D.$location = L;
                            applyUserDialogLocation();
                        }
                    });
            } else {
                L.user = ref;
            }
        }
        const users = [];
        let friendCount = 0;
        const playersInInstance = locationStore.lastLocation.playerList;
        const cachedCurrentUser = cachedUsers.get(currentUser.value.id);
        const currentLocation = cachedCurrentUser?.$location?.tag;
        if (!L.isOffline && currentLocation === L.tag) {
            ref = cachedUsers.get(currentUser.value.id);
            if (typeof ref !== 'undefined') {
                users.push(ref); // add self
            }
        }
        // dont use gamelog when using api location
        if (locationStore.lastLocation.location === L.tag && playersInInstance.size > 0) {
            const friendsInInstance = locationStore.lastLocation.friendList;
            for (friend of friendsInInstance.values()) {
                // if friend isn't in instance add them
                addUser = !users.some(function (user) {
                    return friend.userId === user.id;
                });
                if (addUser) {
                    ref = cachedUsers.get(friend.userId);
                    if (typeof ref !== 'undefined') {
                        users.push(ref);
                    }
                }
            }
            friendCount = users.length - 1;
        }
        if (!L.isOffline) {
            for (friend of friendStore.friends.values()) {
                if (typeof friend.ref === 'undefined') {
                    continue;
                }
                if (friend.ref.location === locationStore.lastLocation.location) {
                    // don't add friends to currentUser gameLog instance (except when traveling)
                    continue;
                }
                if (friend.ref.$location.tag === L.tag) {
                    if (friend.state !== 'online' && friend.ref.location === 'private') {
                        // don't add offline friends to private instances
                        continue;
                    }
                    // if friend isn't in instance add them
                    addUser = !users.some(function (user) {
                        return friend.name === user.displayName;
                    });
                    if (addUser) {
                        users.push(friend.ref);
                    }
                }
            }
            friendCount = users.length;
        }
        if (appearanceSettingsStore.instanceUsersSortAlphabetical) {
            users.sort(compareByDisplayName);
        } else {
            users.sort(compareByLocationAt);
        }
        D.users = users;
        if ((L.worldId && currentLocation === L.tag && playersInInstance.size > 0) || !L.isRealInstance) {
            D.instance = {
                id: L.instanceId,
                tag: L.tag,
                $location: L,
                friendCount: 0,
                users: [],
                shortName: '',
                ref: {}
            };
        }
        const instanceRef = instanceStore.cachedInstances.get(L.tag) || {};
        Object.assign(D.instance.ref, instanceRef);
        D.instance.friendCount = friendCount;
    }

    /**
     * @param array
     */
    function getUserDialogAvatarComparator() {
        const { avatarSorting } = userDialog.value;
        if (avatarSorting === 'update') {
            return compareByUpdatedAt;
        }
        if (avatarSorting === 'createdAt') {
            return compareByCreatedAt;
        }
        return compareByName;
    }

    function sortUserDialogAvatars(array) {
        userDialog.value.avatars = array.sort(getUserDialogAvatarComparator());
    }

    function sortUserDialogLicensedAvatars(array) {
        userDialog.value.licensedAvatars = array.sort(getUserDialogAvatarComparator());
    }

    /**
     * @param {string} userId
     * @param {string} note
     */
    function applyUserNote(userId, note) {
        if (note) {
            state.notes.set(userId, note);
        } else {
            state.notes.delete(userId);
        }
        if (userDialog.value.id === userId) {
            userDialog.value.note = note;
        }
        const user = cachedUsers.get(userId);
        if (!user) {
            return;
        }
        user.note = note;
        const friendCtx = friendStore.friends.get(userId);
        if (friendCtx) {
            syncFriendSearchIndex(friendCtx);
        }
    }

    /**
     * @param {string} userId
     * @param {string} note
     * @param {string} [displayName]
     */
    async function saveUserNote(userId, note, displayName) {
        const args = await miscRequest.saveNote({ targetUserId: userId, note });
        const json = /** @type {import('@/types/vrcx').Json<import('vrchat').UserNote>} */ (args.json);
        let savedNote = replaceBioSymbols(json?.note);
        if (savedNote !== replaceBioSymbols(note)) {
            // response is cached sadge :<
            const { ref } = await userRequest.getUser({ userId });
            savedNote = ref.note || '';
        }
        applyUserNote(userId, savedNote);
        if (!savedNote) {
            await database.deleteUserNote(userId);
            return;
        }
        await database.addUserNote({
            userId,
            displayName: cachedUsers.get(userId)?.displayName || displayName || userId,
            note: savedNote,
            createdAt: json?.createdAt || new Date().toJSON()
        });
    }

    async function initUserNotes() {
        state.lastNoteCheck = new Date();
        state.lastDbNoteDate = null;
        state.notes.clear();
        try {
            const dbNotes = await database.getAllUserNotes();
            for (const note of dbNotes) {
                applyUserNote(note.userId, note.note);
                if (!state.lastDbNoteDate || state.lastDbNoteDate < note.createdAt) {
                    state.lastDbNoteDate = note.createdAt;
                }
            }
            await getLatestUserNotes();
        } catch (error) {
            console.error('Error initializing user notes:', error);
        }
    }

    /**
     * @param {object} [options]
     * @param {boolean} [options.fullSync] Fetch every note and remove local notes that no longer exist
     * @returns {Promise<boolean>} Whether all wanted notes were fetched
     */
    async function getLatestUserNotes({ fullSync = false } = {}) {
        state.lastNoteCheck = new Date();
        const currentUserId = currentUser.value.id;
        const previousNoteDate = state.lastDbNoteDate;
        const previousUserIds = Array.from(state.notes.keys());
        const params = {
            offset: 0,
            n: fullSync ? 100 : 10
        };
        const newNotes = new Map();
        let done = false;
        let isComplete = false;
        try {
            for (let i = 0; i < 100; i++) {
                const args = await userRequest.getUserNotes(params);
                for (const note of args.json) {
                    if (!fullSync && previousNoteDate && previousNoteDate > note.createdAt) {
                        done = true;
                    }
                    if (!state.lastDbNoteDate || state.lastDbNoteDate < note.createdAt) {
                        state.lastDbNoteDate = note.createdAt;
                    }
                    note.note = replaceBioSymbols(note.note);
                    newNotes.set(note.targetUserId, note);
                }
                if (done || args.json.length === 0) {
                    isComplete = true;
                    break;
                }
                params.offset += params.n;
                params.n = 100;
                await new Promise((resolve) => {
                    setTimeout(resolve, 1000);
                });
            }
        } catch (error) {
            console.error('Error fetching user notes:', error);
        }
        if (!watchState.isLoggedIn || currentUser.value.id !== currentUserId) {
            return false;
        }

        for (const note of newNotes.values()) {
            applyUserNote(note.targetUserId, note.note);
            if (!note.note) {
                await database.deleteUserNote(note.targetUserId);
                continue;
            }
            const newNote = {
                userId: note.targetUserId,
                displayName: note.targetUser?.displayName || note.targetUserId,
                note: note.note,
                createdAt: note.createdAt
            };
            await database.addUserNote(newNote);
        }

        if (fullSync && isComplete) {
            for (const userId of previousUserIds) {
                if (!newNotes.has(userId)) {
                    applyUserNote(userId, '');
                    await database.deleteUserNote(userId);
                }
            }
        }
        return isComplete;
    }

    /**
     * @param userId
     * @param newNote
     */
    async function checkNote(userId, newNote) {
        if (!state.lastNoteCheck || state.lastNoteCheck.getTime() + 5 * 60 * 1000 > Date.now()) {
            return;
        }
        const existingNote = state.notes.get(userId);
        if (typeof existingNote !== 'undefined' && !newNote) {
            console.log('deleting note', userId);
            state.notes.delete(userId);
            await database.deleteUserNote(userId);
            return;
        }
        if (typeof existingNote === 'undefined' || existingNote !== newNote) {
            console.log('detected note change', userId, newNote);
            await getLatestUserNotes();
        }
    }

    /**
     * @param userId
     */
    function showSendBoopDialog(userId) {
        sendBoopDialog.value.userId = userId;
        sendBoopDialog.value.visible = true;
    }

    /**
     * @param {string} value
     */
    function setUserDialogMemo(value) {
        userDialog.value.memo = value;
    }

    /**
     * @param {boolean} value
     */
    function setUserDialogVisible(value) {
        userDialog.value.visible = value;
    }

    /**
     * @param {boolean} value
     */
    function setUserDialogIsFavorite(value) {
        userDialog.value.isFavorite = value;
    }

    /**
     * @param {string} value
     */
    function setCurrentUserColour(value) {
        currentUser.value.$userColour = value;
    }

    /**
     * @param {string} location
     * @param {string} travelingToLocation
     * @param {number} timestamp
     */
    function setCurrentUserLocationState(location, travelingToLocation, timestamp = Date.now()) {
        currentUser.value.$location_at = timestamp;
        currentUser.value.$travelingToTime = timestamp;
        currentUser.value.$locationTag = location;
        currentUser.value.$travelingToLocation = travelingToLocation;
    }

    /**
     * @param {number} value
     */
    function setCurrentUserTravelingToTime(value) {
        currentUser.value.$travelingToTime = value;
    }

    /**
     * @param {object} value
     */
    function setCurrentUser(value) {
        currentUser.value = value;
    }

    /**
     * @param {number | null} value
     */
    function setCurrentUserCredits(value) {
        currentUserCredits.value = value;
    }

    /**
     * @param {object} value
     */
    function setSubsetOfLanguages(value) {
        subsetOfLanguages.value = value;
    }

    function showEditProfileDialog() {
        const D = editProfileDialog.value;
        const statusHistory = currentUser.value?.statusHistory || [];
        const statusHistoryArray = [];
        for (let i = 0; i < statusHistory.length; ++i) {
            statusHistoryArray.push({
                no: i + 1,
                status: statusHistory[i]
            });
        }
        D.socialStatusHistoryTable = statusHistoryArray;

        D.status = currentUser.value.status;
        D.statusDescription = currentUser.value.statusDescription;
        D.pronouns = currentUser.value.pronouns;
        D.bannerColor = currentUser.value.bannerColor;
        D.bannerUrl = currentUser.value.bannerUrl;
        D.bannerType = currentUser.value.bannerType;
        D.iconUrl = currentUser.value.iconUrl;

        D.themeId = '';
        D.themes = [];
        D.themeName = '';
        D.themeButtonColor = '';
        D.themeIconColor = '';
        D.themeSubtextColor = '';

        userRequest.getSelfProfile().then((args) => {
            const ref = args.json;
            D.selfProfileRef = ref;

            D.status = ref.status;
            D.statusDescription = ref.statusDescription;
            D.pronouns = ref.pronouns;
            D.bio = ref.bio;
            D.bioLinks = ref.bioLinks.slice();
            D.bannerColor = ref.bannerColor;
            D.bannerUrl = ref.bannerUrl;
            D.bannerType = ref.bannerType || 'color';
            D.userIcon = ref.userIcon;

            D.themes = ref.themes;
            D.themeId = ref.themeId;
            const selectedTheme = ref.themes.find((theme) => theme.id === ref.themeId);
            D.themeName = selectedTheme?.name ?? '';
            D.themeButtonColor = ref.themeButtonColor;
            D.themeIconColor = ref.themeIconColor;
            D.themeSubtextColor = ref.themeSubtextColor;
            D.backgroundType = ref.backgroundType || 'default';
            D.backgroundTextureId = ref.backgroundTextureId;
            D.backgroundGradientBottom = ref.backgroundGradientBottom;
            D.backgroundGradientTop = ref.backgroundGradientTop;
            D.nameplateEffect = ref.nameplateEffect;
            D.profileEffect = ref.profileEffect;
            D.iconFrame = ref.iconFrame;
        });

        D.visible = true;
    }

    function markCurrentUserGameStarted() {
        currentUser.value.$online_for = Date.now();
        currentUser.value.$offline_for = null;
        currentUser.value.$previousAvatarSwapTime = Date.now();
    }

    function markCurrentUserGameStopped() {
        currentUser.value.$online_for = 0;
        currentUser.value.$offline_for = Date.now();
        currentUser.value.$previousAvatarSwapTime = null;
    }

    /**
     * @param {string} command
     */
    async function confirmCurrentUserToggle(command, isEnableAction) {
        const action = isEnableAction ? t('confirm.enable_action') : t('confirm.disable_action');
        const { ok } = await modalStore.confirm({
            title: t('confirm.title'),
            description: t('confirm.command_question_toggle', {
                action,
                command
            })
        });
        return ok;
    }

    async function toggleAvatarCopying() {
        if (
            !(await confirmCurrentUserToggle(
                t('dialog.user.info.avatar_cloning'),
                !currentUser.value.allowAvatarCopying
            ))
        ) {
            return;
        }
        userRequest.saveCurrentUser({
            allowAvatarCopying: !currentUser.value.allowAvatarCopying
        });
    }

    async function toggleAllowBooping() {
        if (!(await confirmCurrentUserToggle(t('dialog.user.info.booping'), !currentUser.value.isBoopingEnabled))) {
            return;
        }
        userRequest.saveCurrentUser({
            isBoopingEnabled: !currentUser.value.isBoopingEnabled
        });
    }

    async function toggleSharedConnectionsOptOut() {
        if (
            !(await confirmCurrentUserToggle(
                t('dialog.user.info.show_mutual_friends'),
                currentUser.value.hasSharedConnectionsOptOut
            ))
        ) {
            return;
        }
        userRequest.saveCurrentUser({
            hasSharedConnectionsOptOut: !currentUser.value.hasSharedConnectionsOptOut
        });
    }

    async function toggleDiscordFriendsOptOut() {
        if (
            !(await confirmCurrentUserToggle(
                t('dialog.user.info.show_discord_connections'),
                currentUser.value.hasDiscordFriendsOptOut
            ))
        ) {
            return;
        }
        userRequest.saveCurrentUser({
            hasDiscordFriendsOptOut: !currentUser.value.hasDiscordFriendsOptOut
        });
    }

    async function toggleAgeVerificationVisibility() {
        const isHidden = currentUser.value.ageVerificationStatus === 'hidden';
        if (!(await confirmCurrentUserToggle(t('dialog.user.info.display_age_verification'), isHidden))) {
            return;
        }
        userRequest.saveCurrentUser({
            ageVerificationStatus: isHidden ? '18+' : 'hidden'
        });
    }

    async function toggleReducedProfileAnimations() {
        const accessReduceDecorAnim = !currentUserClientConfig.value.accessReduceDecorAnim;
        if (
            !(await confirmCurrentUserToggle(t('dialog.user.info.reduced_profile_animations'), accessReduceDecorAnim))
        ) {
            return;
        }
        const { json } = await userRequest.saveClientConfig({ accessReduceDecorAnim });
        currentUserClientConfig.value = json;
    }

    function getClientConfig() {
        userRequest.getClientConfig().then(({ json }) => {
            currentUserClientConfig.value = json;
        });
    }

    function changePassword(currentPassword, password) {
        return userRequest.saveCurrentUser({
            currentPassword,
            password
        });
    }

    // check `currentUser.hideContentFilterSettings` before showing content filter settings in UI
    function changeContentFilterSettings(contentFilters) {
        return userRequest.saveCurrentUser({
            contentFilters
        });
    }

    watch(
        () => watchState.isLoggedIn,
        (isLoggedIn) => {
            if (isLoggedIn) {
                getCosmetics();
                getClientConfig();
                getAllProductPurchases();
            }
        },
        { flush: 'sync' }
    );

    function getCosmetics() {
        cosmeticsRequest.getProfileEffects().then(({ json }) => {
            json.forEach((effect) => {
                cachedProfileEffects.set(effect.id, effect);
            });
        });
        cosmeticsRequest.getIconFrames().then(({ json }) => {
            json.forEach((frame) => {
                cachedIconFrames.set(frame.id, frame);
            });
        });
        cosmeticsRequest.getNameplateEffects().then(({ json }) => {
            json.forEach((effect) => {
                cachedNameplateEffects.set(effect.id, effect);
            });
        });
    }

    return {
        state,

        currentUser,
        currentUserCredits,
        currentTravelers,
        userDialog,
        editProfileDialog,
        subsetOfLanguages,
        sendBoopDialog,
        showUserDialogHistory,
        customUserTags,
        cachedUsers,
        cachedProfiles,
        cachedUserIdsByDisplayName,
        isLocalUserVrcPlusSupporter,
        cachedProfileEffects,
        cachedIconFrames,
        cachedNameplateEffects,
        cachedPurchases,
        ownedListingIds,
        ownedProductIds,
        currentUserClientConfig,
        applyUserLanguage,
        applyPresenceLocation,
        applyUserDialogLocation,
        setCachedUser,
        setCachedPurchases,
        getAllProductPurchases,
        syncCachedUserDisplayName,
        deleteCachedUser,
        deleteCachedProfile,
        clearCachedUsers,
        rebuildCachedUserDisplayNameIndex,
        sortUserDialogAvatars,
        sortUserDialogLicensedAvatars,
        initUserNotes,
        getLatestUserNotes,
        saveUserNote,
        showSendBoopDialog,
        showEditProfileDialog,
        setUserDialogMemo,
        setUserDialogVisible,
        setUserDialogIsFavorite,
        setCurrentUserColour,
        setCurrentUserLocationState,
        setCurrentUserTravelingToTime,
        setCurrentUser,
        setSubsetOfLanguages,
        setCurrentUserCredits,
        markCurrentUserGameStarted,
        markCurrentUserGameStopped,
        checkNote,
        toggleSharedConnectionsOptOut,
        toggleDiscordFriendsOptOut,
        toggleAgeVerificationVisibility,
        toggleAllowBooping,
        toggleReducedProfileAnimations,
        toggleAvatarCopying,
        changePassword,
        changeContentFilterSettings,
        getCosmetics
    };
});
