<template>
    <Dialog v-model:open="isVisible">
        <DialogContent>
            <DialogHeader>
                <DialogTitle>{{ t('dialog.favorite.header') }}</DialogTitle>
            </DialogHeader>
            <div>
                <span style="display: block; text-align: center">{{ t('dialog.favorite.vrchat_favorites') }}</span>
                <Button
                    variant="outline"
                    v-for="group in groups"
                    :key="group.key"
                    style="width: 100%; white-space: initial"
                    class="my-1"
                    :disabled="loading || (!isCurrentGroup(group) && group.count >= group.capacity)"
                    @click="selectGroup(group)">
                    <Check v-if="isCurrentGroup(group)" />{{ group.displayName }} ({{ group.count }} /
                    {{ group.capacity }})
                </Button>
            </div>
            <div v-if="favoriteDialog.type === 'friend'" style="margin-top: 20px">
                <span style="display: block; text-align: center">{{ t('dialog.favorite.local_favorites') }}</span>
                <template v-for="group in localFriendFavoriteGroups" :key="group">
                    <Button
                        variant="outline"
                        v-if="hasLocalFriendFavorite(favoriteDialog.objectId, group)"
                        style="width: 100%; white-space: initial"
                        class="my-1"
                        @click="removeLocalFriendFavorite(favoriteDialog.objectId, group)">
                        <Check />{{ group }} ({{ localFriendFavGroupLength(group) }})
                    </Button>
                    <Button
                        variant="outline"
                        v-else
                        style="width: 100%; white-space: initial"
                        class="my-1"
                        @click="addLocalFriendFavorite(favoriteDialog.objectId, group)">
                        {{ group }} ({{ localFriendFavGroupLength(group) }})
                    </Button>
                </template>
            </div>
            <div v-if="favoriteDialog.type === 'world'" style="margin-top: 20px">
                <span style="display: block; text-align: center">{{ t('dialog.favorite.local_favorites') }}</span>
                <template v-for="group in localWorldFavoriteGroups" :key="group">
                    <Button
                        variant="outline"
                        v-if="hasLocalWorldFavorite(favoriteDialog.objectId, group)"
                        style="width: 100%; white-space: initial"
                        class="my-1"
                        @click="removeLocalWorldFavorite(favoriteDialog.objectId, group)">
                        <Check />{{ group }} ({{ localWorldFavGroupLength(group) }})
                    </Button>
                    <Button
                        variant="outline"
                        v-else
                        style="width: 100%; white-space: initial"
                        class="my-1"
                        @click="addLocalWorldFavorite(favoriteDialog.objectId, group)">
                        {{ group }} ({{ localWorldFavGroupLength(group) }})
                    </Button>
                </template>
            </div>
            <div v-if="favoriteDialog.type === 'avatar'" style="margin-top: 20px">
                <span style="display: block; text-align: center">{{
                    t('dialog.favorite.local_avatar_favorites')
                }}</span>
                <template v-for="group in localAvatarFavoriteGroups" :key="group">
                    <Button
                        variant="outline"
                        v-if="hasLocalAvatarFavorite(favoriteDialog.objectId, group)"
                        style="width: 100%; white-space: initial"
                        class="my-1"
                        @click="removeLocalAvatarFavorite(favoriteDialog.objectId, group)">
                        <Check />{{ group }} ({{ localAvatarFavGroupLength(group) }})
                    </Button>
                    <Button
                        variant="outline"
                        v-else
                        style="width: 100%; white-space: initial"
                        class="my-1"
                        :disabled="!isLocalUserVrcPlusSupporter"
                        @click="addLocalAvatarFavorite(favoriteDialog.objectId, group)">
                        {{ group }} ({{ localAvatarFavGroupLength(group) }})
                    </Button>
                </template>
            </div>
        </DialogContent>
    </Dialog>
</template>

<script setup>
    import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
    import { computed, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Check } from 'lucide-vue-next';
    import { storeToRefs } from 'pinia';
    import { toast } from 'vue-sonner';
    import { useI18n } from 'vue-i18n';

    import { useFavoriteStore, useUserStore } from '../../stores';
    import {
        addLocalWorldFavorite,
        removeLocalWorldFavorite,
        addLocalAvatarFavorite,
        removeLocalAvatarFavorite,
        addLocalFriendFavorite,
        removeLocalFriendFavorite
    } from '../../coordinators/favoriteCoordinator';
    import { favoriteRequest } from '../../api';

    const { t } = useI18n();

    const favoriteStore = useFavoriteStore();
    const {
        favoriteFriendGroups,
        favoriteAvatarGroups,
        favoriteWorldGroups,
        favoriteDialog,
        localWorldFavoriteGroups,
        localAvatarFavoriteGroups,
        localFriendFavoriteGroups
    } = storeToRefs(favoriteStore);
    const {
        localWorldFavGroupLength,
        hasLocalWorldFavorite,
        hasLocalAvatarFavorite,
        localAvatarFavGroupLength,
        deleteFavoriteNoConfirm,
        updateFavoriteDialog,
        localFriendFavGroupLength,
        hasLocalFriendFavorite
    } = favoriteStore;
    const { isLocalUserVrcPlusSupporter } = storeToRefs(useUserStore());

    const groups = ref([]);
    const loading = ref(false);

    const isVisible = computed({
        get: () => favoriteDialog.value.visible,
        set: (v) => {
            favoriteDialog.value.visible = v;
        }
    });

    watch(
        () => favoriteDialog.value.visible,
        (value) => {
            if (value) {
                initFavoriteDialog();
            }
        }
    );

    /**
     * @returns {void}
     */
    function initFavoriteDialog() {
        if (favoriteDialog.value.type === 'friend') {
            groups.value = favoriteFriendGroups.value;
        } else if (favoriteDialog.value.type === 'world') {
            groups.value = favoriteWorldGroups.value;
        } else if (favoriteDialog.value.type === 'avatar') {
            groups.value = favoriteAvatarGroups.value;
        }
    }

    /**
     * @param {object} group
     * @returns {boolean}
     */
    function isCurrentGroup(group) {
        return favoriteDialog.value.currentGroup?.key === group.key;
    }

    /**
     * @param {object} group
     * @returns {void}
     */
    function selectGroup(group) {
        const { objectId, currentGroup } = favoriteDialog.value;
        if (isCurrentGroup(group)) {
            deleteFavoriteNoConfirm(objectId);
        } else if (currentGroup?.key) {
            moveFavorite(objectId, currentGroup, group);
        } else {
            addFavorite(objectId, group);
        }
    }

    /**
     * @param {string} objectId
     * @param {object} group
     * @returns {Promise<object>}
     */
    function requestAddFavorite(objectId, group) {
        return favoriteRequest.addFavorite({
            type: group.type,
            favoriteId: objectId,
            tags: [group.name]
        });
    }

    /**
     * @param {string} objectId
     * @param {object} group
     * @returns {void}
     */
    function addFavorite(objectId, group) {
        loading.value = true;
        requestAddFavorite(objectId, group)
            .then(() => {
                isVisible.value = false;
                toast.success('Favorite added!');
            })
            .finally(() => {
                loading.value = false;
            });
    }

    /**
     * @param {string} objectId
     * @param {object} fromGroup
     * @param {object} toGroup
     * @returns {Promise<void>}
     */
    async function moveFavorite(objectId, fromGroup, toGroup) {
        loading.value = true;
        try {
            await favoriteRequest.deleteFavorite({ objectId });
            try {
                await requestAddFavorite(objectId, toGroup);
            } catch (err) {
                // put it back so a failed move doesn't lose the favorite
                await requestAddFavorite(objectId, fromGroup);
                throw err;
            }
            isVisible.value = false;
            toast.success('Favorite moved!');
        } catch (err) {
            console.error('Failed to move favorite:', err);
            updateFavoriteDialog(objectId);
        } finally {
            loading.value = false;
        }
    }
</script>
