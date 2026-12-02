import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    userStore: {
        currentUser: { id: 'usr_me' },
        userDialog: { visible: false, id: '', isFriend: true }
    },
    friendStore: {
        friendLog: new Map(),
        deleteFriend: vi.fn()
    },
    removeFriendSearchIndex: vi.fn(),
    getFriendStatus: vi.fn(() => new Promise(() => {}))
}));

vi.mock('../../plugins/i18n', () => ({ i18n: { global: { t: (key) => key } } }));
vi.mock('../../services/database', () => ({ database: {} }));
vi.mock('../../services/config', () => ({ default: {} }));
vi.mock('../../services/watchState', () => ({ watchState: {} }));
vi.mock('../../shared/utils', () => ({ getNameColour: vi.fn() }));
vi.mock('../../api', () => ({
    friendRequest: { getFriendStatus: (...args) => mocks.getFriendStatus(...args) },
    userRequest: {}
}));
vi.mock('../favoriteCoordinator', () => ({ handleFavoriteDelete: vi.fn() }));
vi.mock('../searchIndexCoordinator', () => ({
    removeFriendSearchIndex: (...args) => mocks.removeFriendSearchIndex(...args),
    syncFriendSearchIndex: vi.fn()
}));
vi.mock('../../stores/user', () => ({ useUserStore: () => mocks.userStore }));
vi.mock('../../stores/friend', () => ({ useFriendStore: () => mocks.friendStore }));
vi.mock('../../stores/settings/appearance', () => ({ useAppearanceSettingsStore: () => ({}) }));
vi.mock('../../stores/modal', () => ({ useModalStore: () => ({}) }));
vi.mock('../../stores/notification', () => ({ useNotificationStore: () => ({}) }));
vi.mock('../../stores/sharedFeed', () => ({ useSharedFeedStore: () => ({}) }));
vi.mock('../../stores/ui', () => ({ useUiStore: () => ({}) }));
vi.mock('pinia', () => ({ storeToRefs: () => ({ friendLogTable: { value: { data: [] } } }) }));

import { handleFriendDelete } from '../friendRelationshipCoordinator';

const args = (userId) => ({ params: { userId } });

describe('handleFriendDelete', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.userStore.userDialog = { visible: false, id: '', isFriend: true };
        mocks.friendStore.friendLog = new Map([['usr_a', { userId: 'usr_a', displayName: 'A' }]]);
    });

    test('removes the friend even when no UserDialog is open', () => {
        handleFriendDelete(args('usr_a'));

        expect(mocks.friendStore.deleteFriend).toHaveBeenCalledWith('usr_a');
        expect(mocks.removeFriendSearchIndex).toHaveBeenCalledWith('usr_a');
        expect(mocks.getFriendStatus).toHaveBeenCalledWith({ userId: 'usr_a', currentUserId: 'usr_me' });
        expect(mocks.userStore.userDialog.isFriend).toBe(true);
    });

    test("removes the friend but leaves another user's open dialog untouched", () => {
        mocks.userStore.userDialog = { visible: true, id: 'usr_b', isFriend: true };
        handleFriendDelete(args('usr_a'));

        expect(mocks.friendStore.deleteFriend).toHaveBeenCalledWith('usr_a');
        expect(mocks.removeFriendSearchIndex).toHaveBeenCalledWith('usr_a');
        expect(mocks.getFriendStatus).toHaveBeenCalled();
        expect(mocks.userStore.userDialog.isFriend).toBe(true);
    });

    test("removes the friend and marks the user's open dialog as not a friend", () => {
        mocks.userStore.userDialog = { visible: true, id: 'usr_a', isFriend: true };
        handleFriendDelete(args('usr_a'));

        expect(mocks.friendStore.deleteFriend).toHaveBeenCalledWith('usr_a');
        expect(mocks.removeFriendSearchIndex).toHaveBeenCalledWith('usr_a');
        expect(mocks.getFriendStatus).toHaveBeenCalled();
        expect(mocks.userStore.userDialog.isFriend).toBe(false);
    });
});
