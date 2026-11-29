<template>
    <div
        :class="
            cn(
                'flex min-w-0 items-center gap-2 overflow-hidden text-muted-foreground rounded-full border border-muted-foreground/10 py-0.5 px-2',
                props.class
            )
        ">
        <InstanceCategory :location="locationobject.tag" />
        <InstanceName
            :location-object="locationobject"
            :display-name="displayName"
            :current-user-id="currentuserid"
            :world-dialog-short-name="worlddialogshortname" />
        <span
            v-if="groupName"
            @click="openLocationGroupDialog"
            class="min-w-0 shrink cursor-pointer truncate"
            :title="groupName"
            >({{ groupName }})</span
        >
        <InstanceClosedWarning class="my-auto" :closed-at="closedAt" />
    </div>
</template>

<script setup>
    import { ref, watch } from 'vue';
    import { storeToRefs } from 'pinia';
    import { cn } from '@/lib/utils';

    import { useInstanceStore } from '../stores';
    import { showGroupDialog } from '../coordinators/groupCoordinator';
    import { getGroupName, parseLocation } from '../shared/utils';

    import InstanceCategory from './InstanceCategory.vue';
    import InstanceClosedWarning from './InstanceClosedWarning.vue';
    import InstanceName from './InstanceName.vue';

    const { cachedInstances } = useInstanceStore();
    const { lastInstanceApplied } = storeToRefs(useInstanceStore());

    const props = defineProps({
        locationobject: Object,
        currentuserid: String,
        worlddialogshortname: String,
        grouphint: {
            type: String,
            default: ''
        },
        class: { type: null, required: false }
    });

    const displayName = ref('');
    const groupName = ref('');
    const closedAt = ref('');
    let groupNameId = '';

    function parse() {
        const locObj = props.locationobject;
        displayName.value = '';
        closedAt.value = '';

        const L = parseLocation(locObj.tag);
        if (!L.isRealInstance) {
            return;
        }

        const instanceRef = cachedInstances.get(L.tag);
        displayName.value = instanceRef?.displayName ?? '';
        closedAt.value = instanceRef?.closedAt ?? '';

        if (props.grouphint) {
            groupNameId = '';
            groupName.value = props.grouphint;
        } else if (locObj.groupId) {
            if (groupNameId === locObj.groupId) {
                return;
            }
            groupNameId = locObj.groupId;
            groupName.value = locObj.groupId;
            getGroupName(locObj.groupId).then((name) => {
                if (name && groupNameId === locObj.groupId) {
                    groupName.value = name;
                }
            });
        } else {
            groupNameId = '';
            groupName.value = '';
        }
    }

    watch(() => props.locationobject, parse, { immediate: true });

    watch(
        () => lastInstanceApplied.value,
        (instanceId) => {
            if (instanceId === props.locationobject.tag) {
                parse();
            }
        },
        { immediate: true, deep: true }
    );

    function openLocationGroupDialog() {
        const L = parseLocation(props.locationobject.tag);
        if (!L.groupId) return;
        showGroupDialog(L.groupId);
    }
</script>
