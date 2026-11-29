<template>
    <div class="timeline-view flex flex-col gap-4 pt-2 pr-2">
        <div v-for="group in timeGroups" :key="group.key">
            <div class="mb-2 flex items-center gap-2 text-sm font-semibold">
                <Clock class="size-4 text-muted-foreground" />
                {{ group.label }}
            </div>
            <div class="grid gap-3" style="grid-template-columns: repeat(auto-fill, minmax(280px, 1fr))">
                <GroupCalendarEventCard
                    v-for="event in group.events"
                    :key="event.id"
                    :event="event"
                    :is-following="event.userInterest?.isFollowing"
                    mode="timeline"
                    @update-following-calendar-data="emit('update-event', $event)"
                    @click-action="showGroupDialog(event.ownerId)" />
            </div>
        </div>
    </div>
</template>

<script setup>
    import { computed } from 'vue';
    import { Clock } from 'lucide-vue-next';
    import dayjs from 'dayjs';

    import { formatDateFilter } from '@/shared/utils';
    import { showGroupDialog } from '@/coordinators/groupCoordinator';
    import GroupCalendarEventCard from '../../Tools/components/GroupCalendarEventCard.vue';

    const props = defineProps({
        events: {
            type: /** @type {import('vue').PropType<any[]>} */ (Array),
            required: true
        }
    });

    const emit = defineEmits(['update-event']);

    const timeGroups = computed(() => {
        const groups = new Map();
        for (const event of props.events) {
            const key = event.startsAt;
            if (!groups.has(key)) {
                groups.set(key, {
                    key,
                    label: `${dayjs(event.startsAt).format('ddd')} ${formatDateFilter(event.startsAt, 'time')}`,
                    events: []
                });
            }
            groups.get(key).events.push(event);
        }
        return [...groups.values()].sort((a, b) => Date.parse(a.key) - Date.parse(b.key));
    });
</script>
