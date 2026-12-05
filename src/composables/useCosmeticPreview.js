import { useUserStore } from '../stores';

const COSMETIC_TYPES = new Set(['iconFrame', 'profileEffect', 'nameplateEffect']);

export function useCosmeticPreview() {
    const userStore = useUserStore();

    function getCosmeticTemplate(templateId) {
        return (
            userStore.cachedIconFrames.get(templateId) ??
            userStore.cachedProfileEffects.get(templateId) ??
            userStore.cachedNameplateEffects.get(templateId) ??
            null
        );
    }

    /**
     * @param {object} item Inventory item or template
     * @returns {object[]} Cosmetics to preview
     */
    function getPreviewCosmetics(item) {
        if (COSMETIC_TYPES.has(item?.itemType)) {
            return item.metadata ? [item] : [];
        }
        if (item?.itemType === 'bundle') {
            return (item.metadata?.inventoryItemsToInstantiate ?? []).map(getCosmeticTemplate).filter(Boolean);
        }
        return [];
    }

    return { getPreviewCosmetics };
}
