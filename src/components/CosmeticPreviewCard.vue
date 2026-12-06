<template>
    <div class="relative flex w-77 flex-col overflow-hidden rounded-b-lg rounded-t-[15px] bg-(--profile-card)">
        <ProfileEffect v-if="profileEffect" :metadata="profileEffect.metadata" :enabled="true" class="z-1" />
        <div class="relative aspect-17/6">
            <img
                v-if="currentUser.bannerType !== 'color' && currentUser.bannerUrl"
                class="absolute inset-0 block h-full w-full object-cover"
                :src="currentUser.bannerUrl" />
            <div
                v-else
                class="absolute inset-0"
                :style="{
                    backgroundColor: currentUser.bannerColor ? `#${currentUser.bannerColor}` : 'hsl(var(--muted))'
                }"></div>
            <div class="absolute bottom-0 left-3 z-20 size-24 translate-y-1/2">
                <div
                    class="h-full w-full overflow-hidden rounded-full"
                    style="
                        filter: drop-shadow(0 0 1px rgb(0 0 0 / 0.95)) drop-shadow(0 0 4px rgb(0 0 0 / 0.75))
                            drop-shadow(0 2px 8px rgb(0 0 0 / 0.55));
                    ">
                    <img class="h-full w-full object-cover" :src="userImage(currentUser, true)" />
                </div>
                <IconFrame v-if="iconFrame" :metadata="iconFrame.metadata" :enabled="true" class="z-2" />
            </div>
        </div>

        <NameplateEffect v-if="nameplateEffect" :metadata="nameplateEffect.metadata" :enabled="true" />

        <div class="relative z-40 flex flex-col gap-1 px-3 pb-3 pt-15">
            <span class="truncate font-bold">{{ currentUser.displayName }}</span>
            <span v-if="currentUser.pronouns" class="truncate text-xs text-muted-foreground">
                {{ currentUser.pronouns }}
            </span>
            <span v-if="currentUser.statusDescription" class="truncate text-xs">
                {{ currentUser.statusDescription }}
            </span>
        </div>
    </div>
</template>

<script setup>
    import { computed } from 'vue';
    import { storeToRefs } from 'pinia';

    import { useUserDisplay } from '../composables/useUserDisplay';
    import { useUserStore } from '../stores';

    import IconFrame from './IconFrame.vue';
    import NameplateEffect from './NameplateEffect.vue';
    import ProfileEffect from './ProfileEffect.vue';

    const props = defineProps({
        items: { type: /** @type {import('vue').PropType<any[]>} */ (Array), required: true }
    });

    const iconFrame = computed(() => props.items.find((item) => item.itemType === 'iconFrame'));
    const profileEffect = computed(() => props.items.find((item) => item.itemType === 'profileEffect'));
    const nameplateEffect = computed(() => props.items.find((item) => item.itemType === 'nameplateEffect'));

    const { currentUser } = storeToRefs(useUserStore());
    const { userImage } = useUserDisplay();
</script>
