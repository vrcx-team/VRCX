<script setup>
    import { computed } from 'vue';
    import { Input } from '@/components/ui/input';

    import RadialSlot from './RadialSlot.vue';
    import SlotDropZone from './SlotDropZone.vue';

    const RING_SIZE = 240;
    const OUTER_RADIUS = 118;
    const INNER_RADIUS = 50;
    const SLOT_SIZE = 40;
    const BACK_ANGLE = -90;

    const props = defineProps({
        group: { type: Object, required: true },
        groupIndex: { type: Number, required: true },
        maxSlots: { type: Number, required: true },
        getEntry: { type: Function, required: true },
        kind: { type: String, required: true },
        unknownLabel: { type: String, required: true },
        overLimitLabel: { type: String, required: true },
        disabled: { type: Boolean, default: false }
    });

    const emit = defineEmits(['rename']);

    const center = RING_SIZE / 2;
    const slotRadius = (OUTER_RADIUS + INNER_RADIUS) / 2;

    const segmentCount = computed(() => props.group.ids.length + 1);
    const step = computed(() => 360 / segmentCount.value);

    function polar(radius, angle) {
        const radians = (angle * Math.PI) / 180;
        return [center + radius * Math.cos(radians), center + radius * Math.sin(radians)];
    }

    function segmentPath(segment) {
        if (segmentCount.value === 1) {
            return [
                `M ${center - OUTER_RADIUS} ${center}`,
                `a ${OUTER_RADIUS} ${OUTER_RADIUS} 0 1 0 ${OUTER_RADIUS * 2} 0`,
                `a ${OUTER_RADIUS} ${OUTER_RADIUS} 0 1 0 ${-OUTER_RADIUS * 2} 0`,
                `M ${center - INNER_RADIUS} ${center}`,
                `a ${INNER_RADIUS} ${INNER_RADIUS} 0 1 1 ${INNER_RADIUS * 2} 0`,
                `a ${INNER_RADIUS} ${INNER_RADIUS} 0 1 1 ${-INNER_RADIUS * 2} 0`
            ].join(' ');
        }
        const middle = BACK_ANGLE + segment * step.value;
        const start = middle - step.value / 2;
        const end = middle + step.value / 2;
        const largeArc = step.value > 180 ? 1 : 0;
        const [x1, y1] = polar(OUTER_RADIUS, start);
        const [x2, y2] = polar(OUTER_RADIUS, end);
        const [x3, y3] = polar(INNER_RADIUS, end);
        const [x4, y4] = polar(INNER_RADIUS, start);
        return [
            `M ${x1} ${y1}`,
            `A ${OUTER_RADIUS} ${OUTER_RADIUS} 0 ${largeArc} 1 ${x2} ${y2}`,
            `L ${x3} ${y3}`,
            `A ${INNER_RADIUS} ${INNER_RADIUS} 0 ${largeArc} 0 ${x4} ${y4}`,
            'Z'
        ].join(' ');
    }

    function segmentCenter(segment) {
        return polar(slotRadius, BACK_ANGLE + segment * step.value);
    }

    const slots = computed(() =>
        props.group.ids.map((id, index) => {
            const [x, y] = segmentCenter(index + 1);
            return { id, index, x, y, path: segmentPath(index + 1) };
        })
    );

    const isOverLimit = computed(() => props.group.ids.length > props.maxSlots);
</script>

<template>
    <div class="flex flex-col items-center gap-2">
        <Input
            :model-value="group.name"
            :disabled="disabled"
            class="h-8 w-40 text-center text-sm"
            @update:model-value="emit('rename', String($event))" />
        <div class="relative" :style="{ width: `${RING_SIZE}px`, height: `${RING_SIZE}px` }">
            <svg class="pointer-events-none absolute inset-0 size-full" :viewBox="`0 0 ${RING_SIZE} ${RING_SIZE}`">
                <path :d="segmentPath(0)" class="fill-muted/50 stroke-background stroke-2" fill-rule="evenodd" />
            </svg>

            <RadialSlot
                v-for="slot in slots"
                :key="slot.id"
                :group-index="groupIndex"
                :index="slot.index"
                :item-id="slot.id"
                :entry="getEntry(slot.id)"
                :kind="kind"
                :unknown-label="unknownLabel"
                :path="slot.path"
                :x="slot.x"
                :y="slot.y"
                :ring-size="RING_SIZE"
                :slot-size="SLOT_SIZE"
                :disabled="disabled" />

            <SlotDropZone
                :id="`center:${groupIndex}`"
                :data="{ group: groupIndex }"
                class="absolute flex flex-col items-center justify-center gap-0.5 rounded-full data-drop-target:bg-primary/20"
                :style="{
                    left: `${center - INNER_RADIUS + 4}px`,
                    top: `${center - INNER_RADIUS + 4}px`,
                    width: `${(INNER_RADIUS - 4) * 2}px`,
                    height: `${(INNER_RADIUS - 4) * 2}px`
                }">
                <span class="text-sm" :class="isOverLimit ? 'text-destructive' : 'text-muted-foreground'">
                    {{ group.ids.length }}/{{ maxSlots }}
                </span>
            </SlotDropZone>
        </div>
        <span v-if="isOverLimit" class="text-xs text-destructive">
            {{ overLimitLabel }}
        </span>
    </div>
</template>
