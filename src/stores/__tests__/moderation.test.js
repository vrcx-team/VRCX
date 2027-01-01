import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    getPlayerModerations: vi.fn(),
    getAvatarModerations: vi.fn(),
    userStore: {}
}));

vi.mock('../../api', () => ({
    playerModerationRequest: { getPlayerModerations: mocks.getPlayerModerations },
    avatarModerationRequest: { getAvatarModerations: mocks.getAvatarModerations }
}));
vi.mock('../user', () => ({ useUserStore: () => mocks.userStore }));
vi.mock('../avatar', () => ({
    useAvatarStore: () => ({ resetCachedAvatarModerations: vi.fn(), applyAvatarModeration: vi.fn() })
}));
vi.mock('../../services/watchState', () => ({ watchState: { isLoggedIn: false } }));

import { runRefreshPlayerModerationsFlow } from '../../coordinators/moderationCoordinator';
import { useModerationStore } from '../moderation';

const moderation = (id, type, targetUserId = 'usr_bob') => ({ id, type, sourceUserId: 'usr_me', targetUserId });

describe('refreshing player moderations', () => {
    let store;
    let bob;

    async function refresh(json) {
        mocks.getPlayerModerations.mockResolvedValueOnce({ json });
        await runRefreshPlayerModerationsFlow();
        await flushPromises();
    }

    beforeEach(async () => {
        setActivePinia(createPinia());
        bob = { id: 'usr_bob' };
        mocks.userStore = {
            currentUser: { id: 'usr_me' },
            cachedUsers: new Map([['usr_bob', bob]]),
            userDialog: { visible: true, id: 'usr_bob', isBlock: true, isMute: true }
        };
        mocks.getAvatarModerations.mockResolvedValue({ json: [] });
        store = useModerationStore();
        await refresh([
            moderation('pmod_1', 'block'),
            moderation('pmod_2', 'mute'),
            moderation('pmod_3', 'block', 'usr_eve')
        ]);
    });

    test('a removed moderation is no longer active, the others stay', async () => {
        await refresh([moderation('pmod_2', 'mute')]);

        expect([...store.cachedPlayerModerations.keys()]).toEqual(['pmod_2']);
        expect(store.playerModerationTable.data.map((row) => row.id)).toEqual(['pmod_2']);
        expect(store.getUserModerations('usr_eve').isBlocked).toBe(false);
        expect(bob.$moderations).toMatchObject({ isBlocked: false, isMuted: true });
        expect(mocks.userStore.userDialog).toMatchObject({ isBlock: false, isMute: true });
    });

    test('an empty list removes every moderation', async () => {
        await refresh([]);

        expect(store.cachedPlayerModerations.size).toBe(0);
        expect(bob.$moderations).toMatchObject({ isBlocked: false, isMuted: false });
    });

    test.each([
        ['the player request fails', () => mocks.getPlayerModerations.mockRejectedValueOnce(new Error('500'))],
        [
            'the avatar request fails',
            () => {
                mocks.getPlayerModerations.mockResolvedValueOnce({ json: [] });
                mocks.getAvatarModerations.mockRejectedValueOnce(new Error('500'));
            }
        ],
        ['the response has no body', () => mocks.getPlayerModerations.mockResolvedValueOnce({ json: '' })]
    ])('keeps everything when %s', async (_name, arrange) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        arrange();
        await runRefreshPlayerModerationsFlow();
        await flushPromises();

        expect(store.cachedPlayerModerations.size).toBe(3);
        expect(store.playerModerationTable.data).toHaveLength(3);
        expect(store.playerModerationTable.loading).toBe(false);
        expect(bob.$moderations).toMatchObject({ isBlocked: true, isMuted: true });
        expect(mocks.userStore.userDialog.isBlock).toBe(true);
    });
});
