import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    favoriteStore: {
        localAvatarFavoriteGroups: ['Favorites'],
        localAvatarFavorites: {}
    },
    getAvatar: vi.fn()
}));

vi.mock('vue-sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('../../api', () => ({
    avatarRequest: { getAvatar: mocks.getAvatar },
    favoriteRequest: {},
    queryRequest: {}
}));
vi.mock('../../plugins/i18n', () => ({ i18n: { global: { t: (key) => key } } }));
vi.mock('../../services/database', () => ({ database: {} }));
vi.mock('../../services/request', () => ({ processBulk: vi.fn() }));
vi.mock('../../services/watchState', () => ({ watchState: {} }));
vi.mock('../../shared/utils', () => ({}));
vi.mock('../../stores/favorite', () => ({ useFavoriteStore: () => mocks.favoriteStore }));
vi.mock('../../stores/settings/appearance', () => ({ useAppearanceSettingsStore: () => ({}) }));
vi.mock('../../stores/settings/general', () => ({ useGeneralSettingsStore: () => ({}) }));
vi.mock('../../stores/avatar', () => ({ useAvatarStore: () => ({}) }));
vi.mock('../../stores/friend', () => ({ useFriendStore: () => ({}) }));
vi.mock('../../stores/user', () => ({ useUserStore: () => ({}) }));
vi.mock('../../stores/world', () => ({ useWorldStore: () => ({}) }));
vi.mock('../avatarCoordinator', () => ({ applyAvatar: vi.fn() }));
vi.mock('../friendPresenceCoordinator', () => ({ runUpdateFriendFlow: vi.fn() }));
vi.mock('../searchIndexCoordinator', () => ({ rebuildFavoriteSearchIndex: vi.fn() }));
vi.mock('../worldCoordinator', () => ({ applyWorld: vi.fn() }));

import { checkInvalidLocalAvatars } from '../favoriteCoordinator';

function respondWith(statusByAvatarId) {
    mocks.favoriteStore.localAvatarFavorites = {
        Favorites: Object.keys(statusByAvatarId).map((id) => ({ id }))
    };
    mocks.getAvatar.mockImplementation(async ({ avatarId }) => {
        const status = statusByAvatarId[avatarId];
        if (status !== 200) {
            throw Object.assign(new Error(`status ${status}`), { status });
        }
        return {};
    });
}

describe('checkInvalidLocalAvatars', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mocks.getAvatar.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    test('reports only avatars that are deleted or private', async () => {
        respondWith({ avtr_ok: 200, avtr_deleted: 404, avtr_private: 403, avtr_known: -1 });

        const check = checkInvalidLocalAvatars();
        await vi.runAllTimersAsync();

        expect(await check).toEqual({
            total: 4,
            invalid: 3,
            invalidIds: ['avtr_deleted', 'avtr_private', 'avtr_known']
        });
    });

    test.each([0, 401, 429, 500])('stops instead of reporting a valid avatar on status %i', async (status) => {
        respondWith({ avtr_ok: status, avtr_next: 200 });

        await expect(checkInvalidLocalAvatars()).rejects.toMatchObject({ status });
        expect(mocks.getAvatar).toHaveBeenCalledTimes(1);
    });

    test('waits between requests after an unavailable avatar', async () => {
        respondWith({ avtr_deleted: 404, avtr_ok: 200 });

        const check = checkInvalidLocalAvatars();
        await vi.advanceTimersByTimeAsync(499);
        expect(mocks.getAvatar).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(mocks.getAvatar).toHaveBeenCalledTimes(2);

        await vi.runAllTimersAsync();
        await check;
    });
});
