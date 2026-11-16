import { ref } from 'vue';
import * as workerTimers from 'worker-timers';

import { useGeneralSettingsStore } from '../stores/settings/general';

/**
 * Key: `${userId}:${actionType}`, Value: timestamp (ms).
 */
const recentActions = ref({});

export const INVITE_ACTIONS = [
    'Invite',
    'Invite Photo',
    'Invite Message',
    'Request Invite',
    'Request Invite Photo',
    'Request Invite Message'
];

const TRACKED_ACTIONS = new Set(INVITE_ACTIONS);

const RECENT_ACTIONS_PURGE_MS = 30000;
let recentActionsPurgeTimer = null;

function purgeExpiredRecentActions() {
    const cooldownMs = useGeneralSettingsStore().recentActionCooldownMinutes * 60 * 1000;
    const now = Date.now();
    for (const key of Object.keys(recentActions.value)) {
        if (!recentActions.value[key] || now - recentActions.value[key] >= cooldownMs) {
            delete recentActions.value[key];
        }
    }
}

function ensureRecentActionsPurge() {
    if (recentActionsPurgeTimer !== null) {
        return;
    }
    recentActionsPurgeTimer = workerTimers.setInterval(purgeExpiredRecentActions, RECENT_ACTIONS_PURGE_MS);
}

/**
 * @param {string} userId
 * @param {string} actionType
 */
export function recordRecentAction(userId, actionType) {
    if (!TRACKED_ACTIONS.has(actionType)) {
        return;
    }
    ensureRecentActionsPurge();
    recentActions.value[`${userId}:${actionType}`] = Date.now();
}

/**
 * @param {string} userId
 * @param {string} actionType
 * @returns {boolean}
 */
export function isActionRecent(userId, actionType) {
    const generalSettings = useGeneralSettingsStore();
    if (!generalSettings.recentActionCooldownEnabled) {
        return false;
    }
    ensureRecentActionsPurge();
    const ts = recentActions.value[`${userId}:${actionType}`];
    if (!ts) {
        return false;
    }
    const cooldownMs = generalSettings.recentActionCooldownMinutes * 60 * 1000;
    return Date.now() - ts < cooldownMs;
}

/**
 * @param {string} userId
 * @param {string[]} actionTypes
 * @returns {boolean}
 */
export function isAnyActionRecent(userId, actionTypes) {
    return actionTypes.some((actionType) => isActionRecent(userId, actionType));
}

export function clearRecentActions() {
    recentActions.value = {};
}
