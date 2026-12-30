<template>
    <div @click="confirm" class="cursor-pointer align-top flex min-w-0 items-center">
        <span v-if="avatarName" class="flex items-center mr-1"
            >{{ avatarName }} <Lock v-if="avatarType && avatarType === '(own)'" class="h-4 w-4 ml-1"
        /></span>
        <span v-else class="flex items-center mr-1 text-muted-foreground">{{
            t('dialog.user.info.unknown_avatar')
        }}</span>
        <TooltipWrapper v-if="contentTags" class="min-w-0 flex-1">
            <template #content>
                <span class="block max-w-80">{{ contentTags }}</span>
            </template>
            <span class="block truncate text-xs text-muted-foreground">{{ contentTags }}</span>
        </TooltipWrapper>
        <TooltipWrapper v-if="authorTags" class="min-w-0 flex-1">
            <template #content>
                <span class="block max-w-80">{{ authorTags }}</span>
            </template>
            <span class="block truncate text-xs text-muted-foreground">{{ authorTags }}</span>
        </TooltipWrapper>
    </div>
</template>

<script setup>
    import { ref, watch } from 'vue';
    import { Lock } from 'lucide-vue-next';
    import { useI18n } from 'vue-i18n';

    import { TooltipWrapper } from './ui/tooltip';
    import { getAvatarName, showAvatarAuthorDialog } from '../coordinators/avatarCoordinator';

    const { t } = useI18n();

    const props = defineProps({
        imageurl: String,
        userid: String,
        hintownerid: String,
        hintavatarname: [String, Object],
        avatartags: Array
    });

    const avatarName = ref('');
    const avatarType = ref('');
    const contentTags = ref('');
    const authorTags = ref('');
    let ownerId = '';

    const parse = async () => {
        ownerId = '';
        avatarName.value = '';
        avatarType.value = '';
        contentTags.value = '';
        authorTags.value = '';

        if (!props.imageurl) {
            avatarName.value = '';
        } else if (props.hintownerid) {
            if (typeof props.hintavatarname === 'string') {
                avatarName.value = props.hintavatarname;
            }
            ownerId = props.hintownerid;
        } else {
            try {
                const info = await getAvatarName(props.imageurl);
                avatarName.value = info.avatarName;
                ownerId = info.ownerId;
            } catch {
                console.error('Failed to fetch avatar name');
            }
        }

        if (typeof props.userid === 'undefined' || !ownerId) {
            avatarType.value = '';
        } else if (ownerId === props.userid) {
            avatarType.value = '(own)';
        } else {
            avatarType.value = '(public)';
        }

        if (Array.isArray(props.avatartags)) {
            contentTags.value = props.avatartags.filter((tag) => tag.startsWith('content_')).map((tag) => {
                if (tag === 'content_horror') return t('dialog.avatar.tags.content_horror');
                else if (tag === 'content_gore') return t('dialog.avatar.tags.content_gore');
                else if (tag === 'content_violence') return t('dialog.avatar.tags.content_violence');
                else if (tag === 'content_adult') return t('dialog.avatar.tags.content_adult');
                else if (tag === 'content_sex') return t('dialog.avatar.tags.content_sex');
                return String(tag).replace('content_', '');
            }).join(', ');
            authorTags.value = props.avatartags.filter((tag) => tag.startsWith('author_tag_')).map((tag) => String(tag).replace('author_tag_', '')).join(', ');
        }
    };

    const confirm = () => {
        if (!props.imageurl) return;
        showAvatarAuthorDialog(props.userid, ownerId, props.imageurl);
    };

    watch([() => props.imageurl, () => props.userid, () => props.avatartags], parse, { immediate: true });
</script>
