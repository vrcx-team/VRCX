import { replaceBioSymbols } from '../../../shared/utils';

const worldEditOptionGroups = [
    {
        labelKey: 'dialog.set_world_tags.default_content_settings',
        options: [
            { key: 'emoji', disabledTag: 'feature_emoji_disabled', labelKey: 'dialog.new_instance.content_emoji' },
            {
                key: 'stickers',
                disabledTag: 'feature_stickers_disabled',
                labelKey: 'dialog.new_instance.content_stickers'
            },
            {
                key: 'pedestals',
                disabledTag: 'feature_pedestals_disabled',
                labelKey: 'dialog.new_instance.content_pedestals'
            },
            { key: 'prints', disabledTag: 'feature_prints_disabled', labelKey: 'dialog.new_instance.content_prints' },
            { key: 'drones', disabledTag: 'feature_drones_disabled', labelKey: 'dialog.new_instance.content_drones' },
            { key: 'props', disabledTag: 'feature_props_disabled', labelKey: 'dialog.new_instance.content_items' },
            {
                key: 'thirdPerson',
                disabledTag: 'feature_third_person_view_disabled',
                labelKey: 'dialog.new_instance.content_third_person'
            },
            // stored in disabledPropAbilities instead of tags
            { key: 'propMovement', labelKey: 'dialog.new_instance.content_prop_movement' }
        ]
    },
    {
        labelKey: 'dialog.set_world_tags.content_tags',
        options: [
            { key: 'contentHorror', tag: 'content_horror', labelKey: 'dialog.set_world_tags.content_horror' },
            { key: 'contentGore', tag: 'content_gore', labelKey: 'dialog.set_world_tags.content_gore' },
            { key: 'contentViolence', tag: 'content_violence', labelKey: 'dialog.set_world_tags.content_violence' },
            { key: 'contentAdult', tag: 'content_adult', labelKey: 'dialog.set_world_tags.content_adult' },
            { key: 'contentSex', tag: 'content_sex', labelKey: 'dialog.set_world_tags.content_sex' }
        ]
    },
    {
        labelKey: 'dialog.world_edit.world_settings',
        options: [
            {
                key: 'avatarScalingDisabled',
                tag: 'feature_avatar_scaling_disabled',
                labelKey: 'dialog.set_world_tags.avatar_scaling_disabled'
            },
            {
                key: 'focusViewDisabled',
                tag: 'feature_focus_view_disabled',
                labelKey: 'dialog.set_world_tags.focus_view_disabled'
            },
            { key: 'debugAllowed', tag: 'debug_allowed', labelKey: 'dialog.set_world_tags.enable_debugging' }
        ]
    },
    {
        labelKey: 'dialog.set_world_tags.ai_tags',
        options: [
            { key: 'aiAssets', tag: 'ai_assets', labelKey: 'dialog.set_world_tags.ai_assets' },
            { key: 'aiCode', tag: 'ai_code', labelKey: 'dialog.set_world_tags.ai_code' },
            { key: 'aiOther', tag: 'ai_other', labelKey: 'dialog.set_world_tags.ai_other' },
            { key: 'aiNone', tag: 'ai_none', labelKey: 'dialog.set_world_tags.ai_none' }
        ]
    }
];

const worldEditOptions = worldEditOptionGroups.flatMap((group) => group.options);

/**
 * @param {Partial<import('vrchat').World>} world
 */
function createWorldEditForm(world) {
    const tags = world.tags ?? [];
    const disabledPropAbilities = world.disabledPropAbilities ?? [];

    /** @type {Record<string, boolean>} */
    const options = {};
    for (const option of worldEditOptions) {
        if (option.disabledTag) {
            options[option.key] = !tags.includes(option.disabledTag);
        } else {
            options[option.key] = tags.includes(option.tag);
        }
    }
    options.propMovement = !disabledPropAbilities.includes('player_movement');

    const authorTags = [];
    const customContentTags = [];
    for (const tag of tags) {
        if (tag.startsWith('author_tag_')) {
            authorTags.push(tag.substring(11));
        } else if (tag.startsWith('content_') && !worldEditOptions.some((option) => option.tag === tag)) {
            customContentTags.push(tag);
        }
    }

    return {
        name: world.name ?? '',
        description: world.description ?? '',
        capacity: world.capacity ?? 0,
        recommendedCapacity: world.recommendedCapacity ?? 0,
        previewYoutubeId: world.previewYoutubeId ?? '',
        authorTags: authorTags.join(','),
        customContentTags,
        disabledPropAbilities,
        options,
        aiDisclosure: replaceBioSymbols(world.aiDisclosure),
        urlList: Array.from(world.urlList ?? [])
    };
}

function getTags(form) {
    const tags = [];
    for (const authorTag of form.authorTags.split(',')) {
        if (authorTag.trim()) {
            tags.push(`author_tag_${authorTag.trim()}`);
        }
    }
    for (const tag of form.customContentTags) {
        tags.push(tag);
    }
    for (const option of worldEditOptions) {
        const enabled = form.options[option.key];
        if (option.tag && enabled) {
            tags.push(option.tag);
        }
        if (option.disabledTag && !enabled) {
            tags.push(option.disabledTag);
        }
    }
    return tags;
}

function getDisabledPropAbilities(form) {
    const abilities = form.disabledPropAbilities.filter((ability) => ability !== 'player_movement');
    if (!form.options.propMovement) {
        abilities.push('player_movement');
    }
    return abilities;
}

/**
 * @param {string} value - Video ID or YouTube URL
 * @returns {string | null} The video ID, or null if none was found
 */
function parseYouTubeId(value) {
    const idPattern = /^[\w-]{11}$/;
    if (idPattern.test(value)) {
        return value;
    }
    try {
        const url = new URL(value);
        const id = url.searchParams.get('v') ?? url.pathname.substring(1);
        return idPattern.test(id) ? id : null;
    } catch {
        return null;
    }
}

function getWorldParams(form) {
    const previewYoutubeId = form.previewYoutubeId.trim();
    return {
        name: form.name.trim(),
        description: form.description,
        capacity: Number(form.capacity),
        recommendedCapacity: Number(form.recommendedCapacity),
        previewYoutubeId: parseYouTubeId(previewYoutubeId) ?? previewYoutubeId,
        tags: getTags(form),
        disabledPropAbilities: getDisabledPropAbilities(form),
        aiDisclosure: replaceBioSymbols(form.aiDisclosure),
        urlList: form.urlList.map((url) => url.trim()).filter(Boolean)
    };
}

/**
 * @param {ReturnType<typeof createWorldEditForm>} initialForm
 * @param {ReturnType<typeof createWorldEditForm>} form
 * @returns {Partial<ReturnType<typeof getWorldParams>>} Only the params that differ
 */
function getWorldEditChanges(initialForm, form) {
    const initialParams = getWorldParams(initialForm);
    const params = getWorldParams(form);
    const changes = {};
    for (const key in params) {
        if (JSON.stringify(params[key]) !== JSON.stringify(initialParams[key])) {
            changes[key] = params[key];
        }
    }
    return changes;
}

function isValidCapacity(capacity) {
    return Number.isInteger(capacity) && capacity > 0;
}

/**
 * @param {ReturnType<typeof getWorldEditChanges>} changes
 */
function getWorldEditErrors(changes) {
    return {
        name: changes.name === '',
        capacity: 'capacity' in changes && !isValidCapacity(changes.capacity),
        recommendedCapacity: 'recommendedCapacity' in changes && !isValidCapacity(changes.recommendedCapacity),
        previewYoutubeId: Boolean(changes.previewYoutubeId) && !parseYouTubeId(changes.previewYoutubeId)
    };
}

export { worldEditOptionGroups, createWorldEditForm, getWorldEditChanges, getWorldEditErrors };
