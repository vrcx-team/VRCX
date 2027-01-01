import { nextTick, reactive } from 'vue';
import { toast } from 'vue-sonner';
import { i18n } from '../plugins/i18n';

import {
    convertFileUrlToImageUrl,
    createDefaultGroupRef,
    hasGroupPermission,
    sanitizeEntityJson
} from '../shared/utils';
import { groupRequest, queryRequest } from '../api';
import { database } from '../services/database';
import { FILTER_EVERYONE } from '../shared/constants/';
import { patchGroupFromEvent } from '../queries';
import { useGameStore } from '../stores/game';
import { useInstanceStore } from '../stores/instance';
import { useModalStore } from '../stores/modal';
import { useNotificationStore } from '../stores/notification';
import { useUiStore } from '../stores/ui';
import { useUserStore } from '../stores/user';
import { useGroupStore } from '../stores/group';
import { getGroupMemo } from './memoCoordinator';
import { syncGroupSearchIndex, removeGroupSearchIndex, clearGroupSearchIndex } from './searchIndexCoordinator';
import { watchState } from '../services/watchState';

import configRepository from '../services/config';

/**
 * @param ref
 */
function applyGroupLanguage(ref) {
    const userStore = useUserStore();
    ref.$languages = [];
    const { languages } = ref;
    if (!languages) {
        return;
    }
    for (const language of languages) {
        const value = userStore.subsetOfLanguages[language];
        if (typeof value === 'undefined') {
            continue;
        }
        ref.$languages.push({
            key: language,
            value
        });
    }
}

/**
 * @param {object} json
 * @returns {import('@/types/vrcx').VrcxGroup}
 */
export function applyGroup(json) {
    const groupStore = useGroupStore();
    let ref = groupStore.cachedGroups.get(json.id);
    sanitizeEntityJson(json, ['rules', 'name', 'description']);
    if (Array.isArray(json.roles)) {
        for (const role of json.roles) {
            sanitizeEntityJson(role, ['name', 'description']);
        }
    }
    if (typeof ref === 'undefined') {
        ref = reactive(createDefaultGroupRef(json));
        groupStore.cachedGroups.set(ref.id, ref);
    } else {
        if (groupStore.currentUserGroups.has(ref.id)) {
            // compare group props
            if (ref.ownerId && json.ownerId && ref.ownerId !== json.ownerId) {
                // owner changed
                groupOwnerChange(json, ref.ownerId, json.ownerId);
            }
            if (ref.name && json.name && ref.name !== json.name) {
                // name changed
                groupChange(json, `Name changed from ${ref.name} to ${json.name}`);
            }
            if (ref.myMember?.roleIds && json.myMember?.roleIds) {
                const oldRoleIds = ref.myMember.roleIds;
                const newRoleIds = json.myMember.roleIds;
                if (
                    oldRoleIds.length !== newRoleIds.length ||
                    !oldRoleIds.every((value, index) => value === newRoleIds[index])
                ) {
                    // roleIds changed
                    groupRoleChange(json, ref.roles, json.roles, oldRoleIds, newRoleIds);
                }
            }
        }
        if (json.myMember) {
            if (typeof json.myMember.roleIds === 'undefined') {
                // keep roleIds
                json.myMember.roleIds = ref.myMember.roleIds;
            }
            Object.assign(ref.myMember, json.myMember);
        }
        Object.assign(ref, json);
    }
    // update myMember without fetching member
    if (typeof json.memberVisibility !== 'undefined') {
        ref.myMember.visibility = json.memberVisibility;
    }
    if (typeof json.isRepresenting !== 'undefined') {
        ref.myMember.isRepresenting = json.isRepresenting;
    }
    if (typeof json.membershipStatus !== 'undefined') {
        ref.myMember.membershipStatus = json.membershipStatus;
    }
    if (typeof json.roleIds !== 'undefined') {
        ref.myMember.roleIds = json.roleIds;
    }
    applyGroupLanguage(ref);

    const currentUserGroupRef = groupStore.currentUserGroups.get(ref.id);
    if (currentUserGroupRef) {
        groupStore.currentUserGroups.set(ref.id, ref);
    }

    const D = groupStore.groupDialog;
    if (D.visible && D.id === ref.id) {
        D.inGroup = ref.membershipStatus === 'member';
        D.ref = ref;
    }
    patchGroupFromEvent(ref);
    if (groupStore.currentUserGroups.has(ref.id)) {
        syncGroupSearchIndex(ref);
    }
    return ref;
}

/**
 * @param {object} json
 * @returns {any}
 */
export function applyGroupMember(json) {
    const userStore = useUserStore();
    const groupStore = useGroupStore();
    let ref;
    if (typeof json?.user !== 'undefined') {
        if (json.userId === userStore.currentUser.id) {
            json.user = userStore.currentUser;
            json.$displayName = userStore.currentUser.displayName;
        } else {
            ref = userStore.cachedUsers.get(json.user.id);
            if (typeof ref !== 'undefined') {
                json.user = ref;
                json.$displayName = ref.displayName;
            } else {
                json.$displayName = json.user?.displayName;
            }
        }
    }
    // update myMember without fetching member
    if (json?.userId === userStore.currentUser.id) {
        ref = groupStore.cachedGroups.get(json.groupId);
        if (typeof ref !== 'undefined') {
            /** @type {import('@/types/vrcx').Json<import('vrchat').GroupMyMember>} */
            const groupMember = {
                ...ref.myMember,
                id: json.id,
                isRepresenting: json.isRepresenting,
                isSubscribedToAnnouncements: json.isSubscribedToAnnouncements,
                isSubscribedToEventAnnouncements: json.isSubscribedToEventAnnouncements,
                joinedAt: json.joinedAt,
                lastPostReadAt: json.lastPostReadAt,
                mRoleIds: json.mRoleIds,
                membershipStatus: json.membershipStatus,
                roleIds: json.roleIds,
                userId: json.userId,
                visibility: json.visibility
            };
            applyGroup({
                id: json.groupId,
                myMember: groupMember
            });
        }
    }

    return json;
}

/**
 * @param ref
 * @param message
 */
function groupChange(ref, message) {
    const groupStore = useGroupStore();
    const notificationStore = useNotificationStore();
    if (!groupStore.currentUserGroupsInit) {
        return;
    }
    // oh the level of cursed for compibility
    const json = {
        id: Math.random().toString(36),
        type: 'groupChange',
        senderUserId: ref.id,
        senderUsername: ref.name,
        imageUrl: ref.iconUrl,
        details: {
            imageUrl: ref.iconUrl
        },
        message,
        created_at: new Date().toJSON()
    };
    notificationStore.handleNotification({
        json,
        params: {
            notificationId: json.id
        }
    });

    // delay to wait for json to be assigned to ref
    setTimeout(() => saveCurrentUserGroups(), 100);
}

/**
 * @param {object} ref
 * @param {string} oldUserId
 * @param {string} newUserId
 * @returns {Promise<void>}
 */
async function groupOwnerChange(ref, oldUserId, newUserId) {
    const oldUser = await queryRequest.fetch('user.dialog', {
        userId: oldUserId
    });
    const newUser = await queryRequest.fetch('user.dialog', {
        userId: newUserId
    });
    const oldDisplayName = oldUser?.ref?.displayName;
    const newDisplayName = newUser?.ref?.displayName;

    groupChange(ref, `Owner changed from ${oldDisplayName} to ${newDisplayName}`);
}

/**
 * @param {object} ref
 * @param {Array} oldRoles
 * @param {Array} newRoles
 * @param {Array} oldRoleIds
 * @param {Array} newRoleIds
 */
function groupRoleChange(ref, oldRoles, newRoles, oldRoleIds, newRoleIds) {
    // check for removed/added roleIds
    for (const roleId of oldRoleIds) {
        if (!newRoleIds.includes(roleId)) {
            let roleName = '';
            const role = oldRoles.find((fineRole) => fineRole.id === roleId);
            if (role) {
                roleName = role.name;
            }
            groupChange(ref, `Role ${roleName} removed`);
        }
    }
    if (typeof newRoles !== 'undefined') {
        for (const roleId of newRoleIds) {
            if (!oldRoleIds.includes(roleId)) {
                let roleName = '';
                const role = newRoles.find((fineRole) => fineRole.id === roleId);
                if (role) {
                    roleName = role.name;
                }
                groupChange(ref, `Role ${roleName} added`);
            }
        }
    }
}

/**
 * @param {string} ownerId
 */
function loadGroupDialogOwnerName(ownerId) {
    const D = useGroupStore().groupDialog;
    D.ownerDisplayName = useUserStore().cachedUsers.get(ownerId)?.displayName ?? '';
    if (!ownerId) {
        return;
    }
    queryRequest.fetch('user.dialog', { userId: ownerId }).then((args) => {
        if (D.ref.ownerId === ownerId) {
            D.ownerDisplayName = args.ref.displayName;
        }
    });
}

/**
 * @param groupId
 * @param options
 */
export function showGroupDialog(groupId, options = {}) {
    const t = i18n.global.t;
    const groupStore = useGroupStore();
    const uiStore = useUiStore();
    const instanceStore = useInstanceStore();
    if (!groupId) {
        return;
    }
    const forceRefresh = Boolean(options?.forceRefresh);
    const isMainDialogOpen = uiStore.openDialog({
        type: 'group',
        id: groupId
    });
    const D = groupStore.groupDialog;
    D.visible = true;
    if (isMainDialogOpen && D.id === groupId && !forceRefresh) {
        uiStore.setDialogCrumbLabel('group', D.id, D.ref?.name || D.id);
        instanceStore.applyGroupDialogInstances();
        D.loading = false;
        return;
    }
    D.loading = true;
    D.id = groupId;
    D.ref = groupStore.cachedGroups.get(groupId) ?? {};
    uiStore.setDialogCrumbLabel('group', D.id, D.ref.name);
    D.inGroup = D.ref.membershipStatus === 'member';
    loadGroupDialogOwnerName(D.ref.ownerId);
    D.announcement = {};
    D.posts = [];
    D.postsFiltered = [];
    D.instances = [];
    D.memberRoles = [];
    D.lastVisit = '';
    D.joinCount = 0;
    D.memberSearch = '';
    D.memberSearchResults = [];
    D.galleries = {};
    D.listings = [];
    D.members = [];
    D.memberFilter = FILTER_EVERYONE;
    D.calendar = [];
    D.calendarNextCursor = null;
    D.isCalendarLoadingMore = false;
    D.memo = '';
    getGroupMemo(groupId).then((memo) => {
        if (memo.groupId === D.id) {
            D.memo = memo.memo;
        }
    });
    const loadGroupRequest = groupRequest.getGroup({
        groupId,
        includeRoles: true
    });

    loadGroupRequest
        .catch((err) => {
            if (D.id !== groupId) {
                throw err;
            }
            D.loading = false;
            D.id = null;
            D.visible = false;
            uiStore.jumpBackDialogCrumb();
            toast.error(t('message.group.load_failed'));
            throw err;
        })
        .then((args) => {
            const ref = args.ref || applyGroup(args.json);
            if (groupId === ref.id) {
                D.ref = ref;
                uiStore.setDialogCrumbLabel('group', D.id, D.ref?.name || D.id);
                D.inGroup = ref.membershipStatus === 'member';
                D.visible = true;
                D.loading = false;
                loadGroupDialogOwnerName(ref.ownerId);
                database.getLastGroupVisit(D.id).then((r) => {
                    if (D.id === ref.id) {
                        D.lastVisit = r.created_at;
                    }
                });
                database.getGroupJoinCount(D.id).then((r) => {
                    if (D.id === ref.id) {
                        D.joinCount = r.joinCount;
                    }
                });
                instanceStore.applyGroupDialogInstances();
                getGroupDialogGroup(groupId, ref);
            }
        });
}

export function clearGroupMemberModerationDialog() {
    const groupStore = useGroupStore();
    const D = groupStore.groupMemberModeration;
    D.selectedUsers = {};
    D.selectedUsersArray = [];
    D.tables.members.data = [];
    D.tables.members.pageIndex = 0;
    D.tables.bans.data = [];
    D.tables.bans.pageIndex = 0;
    D.tables.invites.data = [];
    D.tables.invites.pageIndex = 0;
    D.tables.joinRequests.data = [];
    D.tables.joinRequests.pageIndex = 0;
    D.tables.blocked.data = [];
    D.tables.blocked.pageIndex = 0;
    D.tables.logs.data = [];
    D.tables.logs.pageIndex = 0;
    D.tables.logs.eventTypes = [];
    D.tables.logs.startDate = '';
    D.tables.logs.endDate = '';
    D.tables.logs.targetIds = [];
    D.tables.logs.targetDisplayName = '';
    D.tables.logs.actorIds = [];
    D.tables.logs.actorDisplayName = '';
    D.tables.logs.requestId++;
    if (D.activeTab === 'invites') {
        D.activeTab = 'members';
    }
}

let moderationOpenRequestId = 0;

/**
 * @param groupId
 * @param userId
 * @param {string} [inviteTab] Open on the Invites tab at this sub-tab ('sent' | 'join' | 'blocked')
 * @param {{ id: string; displayName: string }} [historyUser] Open on the Logs tab filtered to this user
 */
export function showGroupMemberModerationDialog(groupId, userId = '', inviteTab = '', historyUser = null) {
    const uiStore = useUiStore();
    const groupStore = useGroupStore();
    const isMainDialogOpen = uiStore.openDialog({
        type: 'group-member-moderation',
        id: groupId
    });
    const D = groupStore.groupMemberModeration;
    if (!isMainDialogOpen || groupId !== D.id) {
        clearGroupMemberModerationDialog();
    }
    const reopenInviteTab = inviteTab || (groupId === D.id && D.activeTab === 'invites' ? D.activeInviteTab : '');
    D.id = groupId;
    D.openWithUserId = userId;
    D.loadInvitesOnOpen = Boolean(inviteTab);
    D.openWithHistoryUser = historyUser;
    if (D.activeTab === 'invites') {
        D.activeTab = 'members';
    }

    D.groupRef = {};
    D.auditLogTypes = [];
    const requestId = ++moderationOpenRequestId;
    queryRequest.fetch('group.dialog', { groupId }).then((args) => {
        if (requestId !== moderationOpenRequestId) {
            return;
        }
        if (reopenInviteTab && hasGroupPermission(args.ref, 'group-invites-manage')) {
            D.activeTab = 'invites';
            D.activeInviteTab = reopenInviteTab;
        }
        D.groupRef = args.ref;
        uiStore.setDialogCrumbLabel('group-member-moderation', D.id, D.groupRef?.name || D.id);
        if (hasGroupPermission(D.groupRef, 'group-audit-view')) {
            groupRequest.getGroupAuditLogTypes({ groupId }).then((args) => {
                if (D.id !== args.params.groupId) {
                    return;
                }
                D.auditLogTypes = args.json;
            });
        }
    });
    D.visible = true;
}

/**
 * @param groupId
 * @returns {Promise<void>}
 */
export async function loadGroupRolesDialogRoles(groupId) {
    const groupStore = useGroupStore();
    const D = groupStore.groupRolesDialog;
    D.loading = true;
    try {
        if (!canEditGroupRoles(D.groupRef)) {
            const args = await groupRequest.getGroup({ groupId, includeRoles: true });
            if (D.id !== args.params.groupId) {
                return;
            }
            D.groupRef = args.ref;
            setGroupRolesDialogRoles(args.ref.roles);
            await loadViewOnlyGroupPermissions(groupId);
            return;
        }
        const args = await groupRequest.getGroupRoles({ groupId });
        if (D.id !== args.params.groupId) {
            return;
        }
        setGroupRolesDialogRoles(args.json.map((role) => sanitizeEntityJson(role, ['name', 'description'])));
    } finally {
        D.loading = false;
    }
}

/**
 * @param {object} groupRef
 * @returns {boolean}
 */
function canEditGroupRoles(groupRef) {
    return (
        hasGroupPermission(groupRef, 'group-roles-manage') || hasGroupPermission(groupRef, 'group-default-role-manage')
    );
}

/**
 * @param {Array} roles
 */
function setGroupRolesDialogRoles(roles) {
    const groupStore = useGroupStore();
    const D = groupStore.groupRolesDialog;
    D.roles = [...roles].sort((a, b) => a.order - b.order);
}

/**
 * @param {string} groupId
 * @returns {Promise<void>} Jank to load group permission list from another group
 */
async function loadViewOnlyGroupPermissions(groupId) {
    const groupStore = useGroupStore();
    const D = groupStore.groupRolesDialog;
    const managedGroup = Array.from(groupStore.currentUserGroups.values()).find((group) =>
        hasGroupPermission(group, 'group-roles-manage')
    );
    if (managedGroup) {
        try {
            const args = await groupRequest.getGroupPermissionList({ groupId: managedGroup.id });
            if (D.id !== groupId) {
                return;
            }
            D.permissions = args.json.map((permission) => ({ ...permission, allowedToAdd: false }));
            return;
        } catch (error) {
            console.error('Failed to load group permission list:', error);
        }
    }
    if (D.id !== groupId) {
        return;
    }
    const permissionNames = new Set();
    for (const role of D.roles) {
        for (const permission of role.permissions) {
            permissionNames.add(permission);
        }
    }
    D.permissions = Array.from(permissionNames)
        .sort()
        .map((name) => ({ name, allowedToAdd: false }));
}

/**
 * @param groupId
 */
export function showGroupRolesDialog(groupId) {
    const uiStore = useUiStore();
    const groupStore = useGroupStore();
    uiStore.openDialog({
        type: 'group-roles',
        id: groupId
    });
    const D = groupStore.groupRolesDialog;
    if (D.id !== groupId) {
        D.roles = [];
        D.permissions = [];
        D.selectedRoleId = '';
    }
    D.id = groupId;
    D.groupRef = {};
    D.loading = true;
    queryRequest
        .fetch('group.dialog', { groupId, includeRoles: true })
        .then((args) => {
            if (D.id !== groupId) {
                return;
            }
            D.groupRef = args.ref;
            uiStore.setDialogCrumbLabel('group-roles', D.id, D.groupRef?.name || D.id);
            if (!canEditGroupRoles(D.groupRef)) {
                setGroupRolesDialogRoles(D.groupRef.roles);
                loadViewOnlyGroupPermissions(groupId).finally(() => {
                    D.loading = false;
                });
                return;
            }
            loadGroupRolesDialogRoles(groupId);
            groupRequest.getGroupPermissionList({ groupId }).then((args) => {
                if (D.id !== args.params.groupId) {
                    return;
                }
                D.permissions = args.json;
            });
        })
        .catch((error) => {
            D.loading = false;
            throw error;
        });
    D.visible = true;
}

/**
 * @param groupId
 */
export function getGroupDialogCalendar(groupId) {
    const D = useGroupStore().groupDialog;
    queryRequest.fetch('groupCalendar', { groupId }).then((args) => {
        if (D.id === args.params.groupId) {
            D.calendar = [];
            appendGroupDialogCalendar(groupId, args.json);
        }
    });
}

/**
 * @param {string} groupId
 */
export async function loadMoreGroupDialogCalendar(groupId) {
    const D = useGroupStore().groupDialog;
    const nextCursor = D.calendarNextCursor;
    if (!nextCursor || D.isCalendarLoadingMore) {
        return;
    }
    D.isCalendarLoadingMore = true;
    try {
        const args = await groupRequest.getGroupCalendar(groupId, { nextCursor });
        if (D.id === groupId && D.calendarNextCursor === nextCursor) {
            appendGroupDialogCalendar(groupId, args.json);
        }
    } catch (err) {
        console.error('Failed to load more group events:', err);
    } finally {
        if (D.id === groupId) {
            D.isCalendarLoadingMore = false;
        }
    }
}

/**
 * @param {string} groupId
 * @param {import('@/types/vrcx').Json<import('vrchat').PaginatedCalendarEventList>} json
 */
function appendGroupDialogCalendar(groupId, json) {
    const groupStore = useGroupStore();
    const D = groupStore.groupDialog;
    const offset = D.calendar.length;
    D.calendar = [...D.calendar, ...(json.results ?? [])];
    D.calendarNextCursor = json.hasNext === false ? null : (json.nextCursor ?? null);
    for (const event of D.calendar.slice(offset)) {
        Object.assign(event, groupStore.applyGroupEvent(event));
        // fetch again for isFollowing
        queryRequest
            .fetch('groupCalendarEvent', {
                groupId,
                eventId: event.id
            })
            .then((args) => {
                Object.assign(event, groupStore.applyGroupEvent(args.json));
            });
    }
}

/**
 * @param groupId
 * @param {object} [existingRef]
 * @returns {Promise<object>}
 */
export function getGroupDialogGroup(groupId, existingRef) {
    const groupStore = useGroupStore();
    const instanceStore = useInstanceStore();
    const D = groupStore.groupDialog;
    D.isGetGroupDialogGroupLoading = false;

    const refPromise = existingRef
        ? Promise.resolve({ ref: existingRef, args: undefined })
        : queryRequest
              .fetch('group.dialog', { groupId, includeRoles: true })
              .then((args) => ({ ref: applyGroup(args.json), args }));

    return refPromise
        .catch((err) => {
            throw err;
        })
        .then((result) => {
            const ref = result.ref;
            if (D.id === ref.id) {
                D.loading = false;
                D.ref = ref;
                D.inGroup = ref.membershipStatus === 'member';
                D.memberRoles = [];
                for (const role of ref.roles) {
                    if (
                        D.ref &&
                        D.ref.myMember &&
                        Array.isArray(D.ref.myMember.roleIds) &&
                        D.ref.myMember.roleIds.includes(role.id)
                    ) {
                        D.memberRoles.push(role);
                    }
                }
                groupStore.getAllGroupPosts({
                    groupId
                });
                D.isGetGroupDialogGroupLoading = true;
                const canManageInstances = hasGroupPermission(ref, 'group-instance-manage');
                (canManageInstances
                    ? groupRequest.getGroupModerationInstances({ groupId })
                    : groupRequest.getGroupInstances({ groupId })
                ).then((args) => {
                    const instances = canManageInstances ? args.json : args.json.instances;
                    if (groupStore.groupDialog.id === args.params.groupId) {
                        instanceStore.applyGroupDialogInstances(instances);
                    }
                    for (const json of instances) {
                        instanceStore.applyInstance(json);
                        queryRequest
                            .fetch('world.dialog', {
                                worldId: json.world.id
                            })
                            .then((args1) => {
                                json.world = args1.ref;
                            });
                    }
                });
                getGroupDialogCalendar(groupId);
            }
            nextTick(() => (D.isGetGroupDialogGroupLoading = false));
            return result.args || result;
        });
}

/**
 * @param {object} ref
 */
export function applyPresenceGroups(ref) {
    const groupStore = useGroupStore();
    if (!groupStore.currentUserGroupsInit) {
        // wait for init before diffing
        return;
    }
    const groups = ref.presence?.groups;
    if (!groups) {
        console.error('applyPresenceGroups: invalid groups', ref);
        return;
    }
    if (groups.length === 0) {
        // as it turns out, this is not the most trust worthly source of info
        return;
    }

    // update group list
    for (const groupId of groups) {
        if (!groupStore.currentUserGroups.has(groupId)) {
            onGroupJoined(groupId);
        }
    }
    for (const groupId of groupStore.currentUserGroups.keys()) {
        if (!groups.includes(groupId)) {
            onGroupLeft(groupId);
        }
    }
}

/**
 * @param {string} groupId
 */
export function onGroupJoined(groupId) {
    const groupStore = useGroupStore();
    if (!groupStore.currentUserGroups.has(groupId)) {
        groupStore.currentUserGroups.set(groupId, {
            id: groupId,
            name: '',
            iconUrl: ''
        });
        syncGroupSearchIndex({
            id: groupId,
            name: '',
            ownerId: '',
            iconUrl: ''
        });
        groupRequest.getGroup({ groupId, includeRoles: true }).then((args) => {
            applyGroup(args.json);
            saveCurrentUserGroups();
            return args;
        });
    }
}

/**
 * @param {string} groupId
 */
export async function onGroupLeft(groupId) {
    const groupStore = useGroupStore();
    const args = await groupRequest.getGroup({ groupId });
    const ref = applyGroup(args.json);
    if (ref.membershipStatus === 'member') {
        // wtf, not trusting presence
        console.error(`onGroupLeft: presence lied, still a member of ${groupId}`);
        return;
    }
    if (groupStore.groupDialog.visible && groupStore.groupDialog.id === groupId) {
        showGroupDialog(groupId);
    }
    if (groupStore.currentUserGroups.has(groupId)) {
        groupStore.currentUserGroups.delete(groupId);
        removeGroupSearchIndex(groupId);
        groupChange(ref, 'Left group');

        // delay to wait for json to be assigned to ref
        setTimeout(() => saveCurrentUserGroups(), 100);
    }
}

export function saveCurrentUserGroups() {
    const groupStore = useGroupStore();
    const userStore = useUserStore();
    if (!groupStore.currentUserGroupsInit) {
        return;
    }
    const groups = [];
    for (const ref of groupStore.currentUserGroups.values()) {
        groups.push({
            id: ref.id,
            name: ref.name,
            ownerId: ref.ownerId,
            iconUrl: ref.iconUrl,
            roles: ref.roles,
            roleIds: ref.myMember?.roleIds
        });
    }
    configRepository.setString(`VRCX_currentUserGroups_${userStore.currentUser.id}`, JSON.stringify(groups));
}

/**
 * @param userId
 * @param groups
 */
export async function loadCurrentUserGroups(userId, groups) {
    const groupStore = useGroupStore();
    const savedGroups = JSON.parse(await configRepository.getString(`VRCX_currentUserGroups_${userId}`, '[]'));
    groupStore.cachedGroups.clear();
    groupStore.currentUserGroups.clear();
    clearGroupSearchIndex();
    for (const group of savedGroups) {
        const json = {
            id: group.id,
            name: group.name,
            iconUrl: group.iconUrl,
            ownerId: group.ownerId,
            roles: group.roles,
            myMember: {
                roleIds: group.roleIds
            }
        };
        const ref = applyGroup(json);
        groupStore.currentUserGroups.set(group.id, ref);
        syncGroupSearchIndex(ref);
    }

    if (groups) {
        const promises = groups.map(async (groupId) => {
            const groupRef = groupStore.cachedGroups.get(groupId);

            if (typeof groupRef !== 'undefined' && groupRef.roles?.length > 0) {
                return;
            }

            try {
                console.log(`Fetching group with missing roles ${groupId}`);
                const args = await groupRequest.getGroup({
                    groupId,
                    includeRoles: true
                });
                const ref = applyGroup(args.json);
                groupStore.currentUserGroups.set(groupId, ref);
                syncGroupSearchIndex(ref);
            } catch (err) {
                console.error(err);
            }
        });

        await Promise.allSettled(promises);
    }

    groupStore.setCurrentUserGroupsInit(true);
    getCurrentUserGroups();
}

export async function getCurrentUserGroups() {
    const groupStore = useGroupStore();
    const userStore = useUserStore();
    const args = await groupRequest.getGroups({
        userId: userStore.currentUser.id
    });
    handleGroupList(args);
    groupStore.currentUserGroups.clear();
    clearGroupSearchIndex();
    for (const group of args.json) {
        const ref = applyGroup(group);
        if (!groupStore.currentUserGroups.has(group.id)) {
            groupStore.currentUserGroups.set(group.id, ref);
            syncGroupSearchIndex(ref);
        }
    }
    const args1 = await groupRequest.getGroupPermissions({
        userId: userStore.currentUser.id
    });
    handleGroupPermissions(args1);
    saveCurrentUserGroups();
}

export function getCurrentUserRepresentedGroup() {
    const userStore = useUserStore();
    return groupRequest
        .getRepresentedGroup({
            userId: userStore.currentUser.id
        })
        .then((args) => {
            handleGroupRepresented(args);
            return args;
        });
}

export async function initUserGroups() {
    const userStore = useUserStore();
    updateInGameGroupOrder();
    loadCurrentUserGroups(userStore.currentUser.id, userStore.currentUser?.presence?.groups);
}

export async function updateInGameGroupOrder() {
    const groupStore = useGroupStore();
    const gameStore = useGameStore();
    const userStore = useUserStore();
    groupStore.setInGameGroupOrder([]);
    try {
        const json = await gameStore.getVRChatRegistryKey(`VRC_GROUP_ORDER_${userStore.currentUser.id}`);
        if (!json) {
            return;
        }
        groupStore.setInGameGroupOrder(JSON.parse(String(json)));
    } catch (err) {
        console.error(err);
    }
}

/**
 * @param {object} group
 * @param {string} userId
 * @returns {boolean}
 */
export function isSoleGroupOwner(group, userId) {
    return group?.ownerId === userId && typeof group.memberCount === 'number' && group.memberCount <= 1;
}

/**
 * @param groupId
 */
export function leaveGroup(groupId) {
    const groupStore = useGroupStore();
    const userStore = useUserStore();
    const group = groupStore.cachedGroups.get(groupId) ?? groupStore.currentUserGroups.get(groupId);
    const deleteOwnedGroup = isSoleGroupOwner(group, userStore.currentUser.id);
    const request = deleteOwnedGroup
        ? groupRequest.deleteGroup({
              groupId,
              hardDelete: false
          })
        : groupRequest.leaveGroup({
              groupId
          });
    return request.then((args) => {
        const groupId = args.params.groupId;
        if (groupStore.groupDialog.visible && groupStore.groupDialog.id === groupId) {
            if (deleteOwnedGroup) {
                groupStore.groupDialog.visible = false;
            } else {
                groupStore.groupDialog.inGroup = false;
                getGroupDialogGroup(groupId);
            }
        }
        if (deleteOwnedGroup) {
            groupStore.currentUserGroups.delete(groupId);
            groupStore.cachedGroups.delete(groupId);
            removeGroupSearchIndex(groupId);
            saveCurrentUserGroups();
        }
        if (
            userStore.userDialog.visible &&
            userStore.userDialog.id === userStore.currentUser.id &&
            userStore.userDialog.representedGroup.id === groupId
        ) {
            getCurrentUserRepresentedGroup();
        }
    });
}

/**
 * @param groupId
 */
export function leaveGroupPrompt(groupId) {
    const t = i18n.global.t;
    const modalStore = useModalStore();
    const groupStore = useGroupStore();
    const userStore = useUserStore();
    const group = groupStore.currentUserGroups.get(groupId) ?? groupStore.cachedGroups.get(groupId);
    const deleteOwnedGroup = isSoleGroupOwner(group, userStore.currentUser.id);
    modalStore
        .confirm({
            description: deleteOwnedGroup ? t('confirm.delete_group', { name: group.name }) : t('confirm.leave_group'),
            title: t('confirm.title'),
            destructive: true
        })
        .then(({ ok }) => {
            if (!ok) return;
            leaveGroup(groupId);
        })
        .catch(() => {});
}

/**
 * @param groupId
 * @param visibility
 */
export function setGroupVisibility(groupId, visibility) {
    const t = i18n.global.t;
    const userStore = useUserStore();
    return groupRequest
        .setGroupMemberProps(userStore.currentUser.id, groupId, {
            visibility
        })
        .then((args) => {
            handleGroupMemberProps(args);
            toast.success(t('message.group.visibility_updated'));
            return args;
        });
}

/**
 * @param groupId
 * @param subscribe
 */
export function setGroupSubscription(groupId, subscribe) {
    const t = i18n.global.t;
    const userStore = useUserStore();
    return groupRequest
        .setGroupMemberProps(userStore.currentUser.id, groupId, {
            isSubscribedToAnnouncements: subscribe
        })
        .then((args) => {
            handleGroupMemberProps(args);
            toast.success(t('message.group.subscription_updated'));
            return args;
        });
}

/**
 * @param groupId
 * @param subscribeToEventAnnouncements
 */
export function setGroupEventAnnouncements(groupId, subscribe) {
    const t = i18n.global.t;
    const userStore = useUserStore();
    return groupRequest
        .setGroupMemberProps(userStore.currentUser.id, groupId, {
            isSubscribedToEventAnnouncements: subscribe
        })
        .then((args) => {
            handleGroupMemberProps(args);
            toast.success(t('message.group.event_announcement_updated'));
            return args;
        });
}

// ─── Event handlers ──────────────────────────────────────────────────────────

/**
 * @param args
 */
export function handleGroupRepresented(args) {
    const userStore = useUserStore();
    const D = userStore.userDialog;
    const json = args.json;
    D.representedGroup = json;
    D.representedGroup.$thumbnailUrl = convertFileUrlToImageUrl(json.iconUrl);
    if (!json || !json.isRepresenting) {
        D.isRepresentedGroupLoading = false;
    }
    if (!json.groupId) {
        // no group
        return;
    }
    if (args.params.userId !== userStore.currentUser.id) {
        // not current user, don't apply someone elses myMember
        return;
    }
    json.$memberId = json.id;
    json.id = json.groupId;
    applyGroup(json);
}

/**
 * @param args
 */
export function handleGroupList(args) {
    for (const json of args.json) {
        json.$memberId = json.id;
        json.id = json.groupId;
        applyGroup(json);
    }
}

/**
 * @param args
 */
export function handleGroupMemberProps(args) {
    const groupStore = useGroupStore();
    const userStore = useUserStore();
    if (args.userId === userStore.currentUser.id) {
        const json = args.json;
        json.$memberId = json.id;
        json.id = json.groupId;
        if (groupStore.groupDialog.visible && groupStore.groupDialog.id === json.groupId) {
            groupStore.groupDialog.ref.myMember.visibility = json.visibility;
            groupStore.groupDialog.ref.myMember.isSubscribedToAnnouncements = json.isSubscribedToAnnouncements;
            groupStore.groupDialog.ref.myMember.isSubscribedToEventAnnouncements =
                json.isSubscribedToEventAnnouncements;
        }
        if (userStore.userDialog.visible && userStore.userDialog.id === userStore.currentUser.id) {
            getCurrentUserRepresentedGroup();
        }
        handleGroupMember({
            json,
            params: {
                groupId: json.groupId
            }
        });
    }
    let member;
    if (groupStore.groupDialog.id === args.json.groupId) {
        let i;
        for (i = 0; i < groupStore.groupDialog.members.length; ++i) {
            member = groupStore.groupDialog.members[i];
            if (member.userId === args.json.userId) {
                Object.assign(member, applyGroupMember(args.json));
                break;
            }
        }
        for (i = 0; i < groupStore.groupDialog.memberSearchResults.length; ++i) {
            member = groupStore.groupDialog.memberSearchResults[i];
            if (member.userId === args.json.userId) {
                Object.assign(member, applyGroupMember(args.json));
                break;
            }
        }
    }
}

/**
 * @param args
 */
export function handleGroupPermissions(args) {
    const groupStore = useGroupStore();
    const userStore = useUserStore();
    if (args.params.userId !== userStore.currentUser.id) {
        return;
    }
    const json = args.json;
    for (const groupId in json) {
        const permissions = json[groupId];
        const group = groupStore.cachedGroups.get(groupId);
        if (group) {
            group.myMember.permissions = permissions;
        }
    }
}

/**
 * @param args
 */
export function handleGroupMember(args) {
    args.ref = applyGroupMember(args.json);
}

/**
 * @param args
 */
export async function handleGroupUserInstances(args) {
    const groupStore = useGroupStore();
    const instanceStore = useInstanceStore();
    groupStore.setGroupInstances([]);
    for (const json of args.json.instances) {
        if (args.json.fetchedAt) {
            // tack on fetchedAt
            json.$fetchedAt = args.json.fetchedAt;
        }
        const instanceRef = instanceStore.applyInstance(json);
        let groupRef = groupStore.cachedGroups.get(json.ownerId);
        if (typeof groupRef === 'undefined') {
            if (!watchState.isFriendsLoaded) {
                continue;
            }
            try {
                const group = await groupRequest.getGroup({ groupId: json.ownerId });
                groupRef = applyGroup(group.json);
            } catch (err) {
                console.error(err);
                continue;
            }
        }
        groupStore.groupInstances.push({
            group: groupRef,
            instance: instanceRef
        });
    }
}
