import dayjs from 'dayjs';

import { isToolNavKey } from '../../shared/constants';
import { collectLayoutKeys } from './navLayoutHelpers';

export const NAV_CONFIG_KEY = 'VRCX_customNavMenuLayoutList';

export function generateNavFolderId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `nav-folder-${crypto.randomUUID()}`;
    }

    return `nav-folder-${dayjs().toISOString()}-${Math.random().toString().slice(2, 4)}`;
}

export function createNavDefinitionMap(definitions = []) {
    const map = new Map();
    definitions.forEach((definition) => {
        if (definition?.key) {
            map.set(definition.key, definition);
        }
    });
    return map;
}

export function buildNavDefinitionsForLayout(
    baseDefinitions = [],
    dashboardDefinitions = [],
    layout = [],
    hiddenKeys = []
) {
    const keysInLayout = collectLayoutKeys(layout);
    const hiddenSet = new Set(Array.isArray(hiddenKeys) ? hiddenKeys : []);
    const visibleBaseDefinitions = baseDefinitions.filter(
        (definition) => !isToolNavKey(definition.key) || keysInLayout.has(definition.key)
    );
    const visibleDashboardDefinitions = dashboardDefinitions.filter(
        (definition) => keysInLayout.has(definition.key) || hiddenSet.has(definition.key)
    );

    return [...visibleBaseDefinitions, ...visibleDashboardDefinitions];
}

/**
 * @param {any} repository
 * @param {any} fallbackLayout
 * @param {object} config
 * @param {string} config.configKey
 * @param {(key: string) => boolean} config.filterHiddenKey
 * @returns {Promise<{ layout: any; hiddenKeys: any[] }>}
 */
export async function loadStoredNavConfig(
    repository,
    fallbackLayout,
    { configKey = NAV_CONFIG_KEY, filterHiddenKey = (_key) => true }
) {
    let layout = fallbackLayout;
    let hiddenKeys = [];

    const storedValue = await repository.getString(configKey);
    if (!storedValue) {
        return { layout, hiddenKeys };
    }

    try {
        const parsed = JSON.parse(storedValue);
        if (Array.isArray(parsed)) {
            layout = parsed;
        } else if (Array.isArray(parsed?.layout)) {
            layout = parsed.layout;
            hiddenKeys = Array.isArray(parsed.hiddenKeys) ? parsed.hiddenKeys.filter(filterHiddenKey) : [];
        }
    } catch {
        // keep defaults
    }

    return { layout, hiddenKeys };
}

function insertInventoryNavItem(layout) {
    const findItemIndex = (key) => layout.findIndex((entry) => entry?.type === 'item' && entry.key === key);
    const anchorIndex = [findItemIndex('my-avatars'), findItemIndex('tools')].find((index) => index !== -1);
    return layout.toSpliced((anchorIndex ?? layout.length - 1) + 1, 0, { type: 'item', key: 'tool-gallery' });
}

/**
 * Adds Inventory once to layouts saved before it became a default item.
 *
 * @param {any} repository
 */
export async function migrateInventoryNavItem(repository) {
    if (await repository.getBool('VRCX_inventoryNavMigrated', false)) {
        return;
    }

    const { layout, hiddenKeys } = await loadStoredNavConfig(repository, null, {});
    if (layout?.length && !collectLayoutKeys(layout).has('tool-gallery')) {
        await repository.setString(
            NAV_CONFIG_KEY,
            JSON.stringify({ layout: insertInventoryNavItem(layout), hiddenKeys })
        );
    }

    await repository.setBool('VRCX_inventoryNavMigrated', true);
}
