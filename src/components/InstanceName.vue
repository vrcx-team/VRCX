<template>
    <div class="flex min-w-0 items-center gap-2 text-muted-foreground">
        <span :class="cn('flags inline-block shrink-0', region)" :title="regionTitle"></span>
        <span
            class="min-w-0 cursor-pointer truncate text-foreground"
            :title="`#${instanceName}`"
            @click="showLaunchDialog(locationObject.tag, locationObject.shortName)">
            <Unlock v-if="isUnlocked" class="inline-block mr-1.25" />
            <span>#{{ instanceName }}</span>
        </span>
        <Badge
            variant="outline"
            class="shrink-0 border-muted-foreground/30 bg-transparent font-medium text-foreground/75">
            {{ accessTypeName }}
        </Badge>
        <Lock v-if="locationObject.strict" class="text-muted-foreground" />
    </div>
</template>

<script setup>
    import { Lock, Unlock } from 'lucide-vue-next';
    import { Badge } from '@/components/ui/badge';
    import { computed } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { cn } from '@/lib/utils';

    import { accessTypeLocaleKeyMap, regionLocaleKeyMap } from '../shared/constants';
    import { translateAccessType } from '../shared/utils';
    import { useLaunchStore } from '../stores';

    const props = defineProps({
        locationObject: {
            type: Object,
            required: true
        },
        displayName: {
            type: String,
            default: ''
        },
        currentUserId: {
            type: String,
            default: ''
        },
        worldDialogShortName: {
            type: String,
            default: ''
        }
    });

    const { t } = useI18n();
    const { showLaunchDialog } = useLaunchStore();

    const instanceName = computed(() => props.displayName || props.locationObject.instanceName);

    const region = computed(() => props.locationObject.region || 'us');
    const regionTitle = computed(() => (regionLocaleKeyMap[region.value] ? t(regionLocaleKeyMap[region.value]) : ''));

    const accessTypeName = computed(() =>
        translateAccessType(props.locationObject.accessTypeName, t, accessTypeLocaleKeyMap)
    );

    const isUnlocked = computed(() => {
        const { shortName, userId } = props.locationObject;
        return (
            (!!shortName && props.worldDialogShortName === shortName) || (!!userId && props.currentUserId === userId)
        );
    });
</script>
