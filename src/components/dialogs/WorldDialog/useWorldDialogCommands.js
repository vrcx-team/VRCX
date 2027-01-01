import { nextTick, ref, watch } from 'vue';

import { favoriteRequest, miscRequest, userRequest, worldRequest } from '../../../api';
import { openExternalLink, replaceVrcPackageUrl } from '../../../shared/utils';
import { removeWorldFromCache } from '../../../coordinators/worldCoordinator';

/**
 * Composable for WorldDialog commands.
 *
 * @param {import('vue').Ref} worldDialog - Reactive ref to the world dialog state
 * @param {object} deps - External dependencies
 * @param {Function} deps.t - I18n translation function
 * @param {{ success: Function; error: Function }} deps.toast - Toast notification API
 * @param {object} deps.modalStore - Modal store for confirm/prompt dialogs
 * @param {import('vue').Ref} deps.userDialog - Reactive ref to the user dialog state
 * @param {Map} deps.cachedWorlds - Cached worlds map
 * @param {Function} deps.showWorldDialog - Function to show world dialog
 * @param {Function} deps.showFavoriteDialog - Function to show favorite dialog
 * @param {Function} deps.newInstanceSelfInvite - Function for new instance self invite
 * @param {Function} deps.showPreviousInstancesListDialog - Function to show previous instances
 * @param {Function} deps.showFullscreenImageDialog - Function to show fullscreen image
 * @param {Function} deps.showModerationReportDialog - Function to show the report dialog
 * @returns {object} Commands composable API
 */
export function useWorldDialogCommands(
    worldDialog,
    {
        t,
        toast,
        modalStore,
        userDialog,
        cachedWorlds,
        showWorldDialog,
        showFavoriteDialog,
        newInstanceSelfInvite,
        showPreviousInstancesListDialog: openPreviousInstancesListDialog,
        showFullscreenImageDialog,
        showModerationReportDialog
    }
) {
    const isWorldEditDialogVisible = ref(false);
    const newInstanceDialogLocationTag = ref('');

    watch([() => worldDialog.value.id, () => worldDialog.value.visible], () => {
        isWorldEditDialogVisible.value = false;
    });

    /**
     * @param tag
     */
    function showNewInstanceDialog(tag) {
        // trigger watcher
        newInstanceDialogLocationTag.value = '';
        nextTick(() => (newInstanceDialogLocationTag.value = tag));
    }

    function copyWorldUrl() {
        navigator.clipboard
            .writeText(`https://vrchat.com/home/world/${worldDialog.value.id}`)
            .then(() => {
                toast.success(t('message.world.url_copied'));
            })
            .catch((err) => {
                console.error('copy failed:', err);
                toast.error(t('message.copy_failed'));
            });
    }

    function copyWorldName() {
        navigator.clipboard
            .writeText(worldDialog.value.ref.name)
            .then(() => {
                toast.success(t('message.world.name_copied'));
            })
            .catch((err) => {
                console.error('copy failed:', err);
                toast.error(t('message.copy_failed'));
            });
    }

    function copyWorldId() {
        navigator.clipboard
            .writeText(worldDialog.value.id)
            .then(() => {
                toast.success(t('message.world.id_copied'));
            })
            .catch((err) => {
                console.error('copy failed:', err);
                toast.error(t('message.copy_failed'));
            });
    }

    /**
     * @param worldRef
     */
    function showPreviousInstancesListDialog(worldRef) {
        openPreviousInstancesListDialog('world', worldRef);
    }

    // --- Command map ---
    // Direct commands: function
    // Confirmed commands: { confirm: () => ({title, description, ...}), handler: fn }

    function buildCommandMap() {
        const D = () => worldDialog.value;

        return {
            // --- Direct commands ---
            Refresh: () => {
                const { tag, shortName } = D().$location;
                showWorldDialog(tag, shortName, { forceRefresh: true });
            },
            Share: () => {
                copyWorldUrl();
            },
            'Copy World Name': () => {
                copyWorldName();
            },
            'Copy World ID': () => {
                copyWorldId();
            },
            'Previous Instances': () => {
                showPreviousInstancesListDialog(D().ref);
            },
            'New Instance': () => {
                showNewInstanceDialog(D().$location.tag);
            },
            'New Instance and Self Invite': () => {
                newInstanceSelfInvite(D().id);
            },
            'Add Favorite': () => {
                showFavoriteDialog('world', D().id);
            },
            'Report World': () => {
                showModerationReportDialog({
                    type: 'world',
                    contentId: D().id,
                    contentName: D().ref.name
                });
            },
            'Download Unity Package': () => {
                openExternalLink(replaceVrcPackageUrl(D().ref.unityPackageUrl));
            },
            'Edit World': () => {
                isWorldEditDialogVisible.value = true;
            },

            // --- Confirmed commands ---
            'Delete Favorite': {
                confirm: () => ({
                    title: t('confirm.title'),
                    description: t('confirm.command_question', {
                        command: t('dialog.world.actions.favorites_tooltip')
                    })
                }),
                handler: (id) => {
                    favoriteRequest.deleteFavorite({ objectId: id });
                }
            },
            'Make Home': {
                confirm: () => ({
                    title: t('confirm.title'),
                    description: t('confirm.command_question', {
                        command: t('dialog.world.actions.make_home')
                    })
                }),
                handler: (id) => {
                    userRequest.saveCurrentUser({ homeLocation: id }).then((args) => {
                        toast.success(t('message.world.home_updated'));
                        return args;
                    });
                }
            },
            'Reset Home': {
                confirm: () => ({
                    title: t('confirm.title'),
                    description: t('confirm.command_question', {
                        command: t('dialog.world.actions.reset_home')
                    })
                }),
                handler: () => {
                    userRequest.saveCurrentUser({ homeLocation: '' }).then((args) => {
                        toast.success(t('message.world.home_reset'));
                        return args;
                    });
                }
            },
            Publish: {
                confirm: () => ({
                    title: t('confirm.title'),
                    description: t('confirm.command_question', {
                        command: t('dialog.world.actions.publish_to_labs')
                    })
                }),
                handler: (id) => {
                    worldRequest.publishWorld({ worldId: id }).then((args) => {
                        toast.success(t('message.world.published'));
                        return args;
                    });
                }
            },
            Unpublish: {
                confirm: () => ({
                    title: t('confirm.title'),
                    description: t('confirm.command_question', {
                        command: t('dialog.world.actions.unpublish')
                    })
                }),
                handler: (id) => {
                    worldRequest.unpublishWorld({ worldId: id }).then((args) => {
                        toast.success(t('message.world.unpublished'));
                        return args;
                    });
                }
            },
            'Delete Persistent Data': {
                confirm: () => ({
                    title: t('confirm.title'),
                    description: t('confirm.command_question', {
                        command: t('dialog.world.actions.delete_persistent_data')
                    })
                }),
                handler: (id) => {
                    miscRequest.deleteWorldPersistData({ worldId: id }).then((args) => {
                        if (args.params.worldId === worldDialog.value.id && worldDialog.value.visible) {
                            worldDialog.value.hasPersistData = false;
                        }
                        toast.success(t('message.world.persistent_data_deleted'));
                        return args;
                    });
                }
            },
            Delete: {
                confirm: () => ({
                    title: t('confirm.title'),
                    description: t('confirm.command_question', {
                        command: t('dialog.world.actions.delete')
                    }),
                    destructive: true
                }),
                handler: (id) => {
                    worldRequest.deleteWorld({ worldId: id }).then((args) => {
                        const { json } = args;
                        removeWorldFromCache(json.id);
                        if (worldDialog.value.ref.authorId === json.authorId) {
                            const map = new Map();
                            for (const ref of cachedWorlds.values()) {
                                if (ref.authorId === json.authorId) {
                                    map.set(ref.id, ref);
                                }
                            }
                            const array = Array.from(map.values());
                            userDialog.value.worlds = array;
                        }
                        toast.success(t('message.world.deleted'));
                        worldDialog.value.visible = false;
                        return args;
                    });
                }
            }
        };
    }

    const commandMap = buildCommandMap();

    /**
     * Dispatch a world dialog command.
     *
     * @param {string} command
     */
    function worldDialogCommand(command) {
        const D = worldDialog.value;
        if (D.visible === false) {
            return;
        }

        const entry = commandMap[command];

        if (!entry) {
            return;
        }

        // Direct function
        if (typeof entry === 'function') {
            entry();
            return;
        }

        // Confirmed command
        if (entry.confirm) {
            modalStore.confirm(entry.confirm()).then(({ ok }) => {
                if (ok) {
                    entry.handler(D.id);
                }
            });
        }
    }

    return {
        isWorldEditDialogVisible,
        newInstanceDialogLocationTag,
        worldDialogCommand,
        showNewInstanceDialog,
        copyWorldUrl,
        copyWorldName,
        copyWorldId,
        showPreviousInstancesListDialog,
        showFullscreenImageDialog
    };
}
