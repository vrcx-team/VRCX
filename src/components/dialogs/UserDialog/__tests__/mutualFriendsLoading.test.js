import { beforeEach, describe, expect, test, vi } from 'vitest';
import { flushPromises, shallowMount } from '@vue/test-utils';
import { ref } from 'vue';

const mocks = vi.hoisted(() => ({
    userStore: {},
    getMutualFriends: vi.fn(),
    updateMutualsForFriend: vi.fn()
}));

vi.mock('pinia', async (importOriginal) => ({ ...(await importOriginal()), storeToRefs: (store) => store }));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal()),
    useI18n: () => ({ t: (key) => key })
}));
vi.mock('../../../../stores', () => ({ useUserStore: () => mocks.userStore }));
vi.mock('../../../../api', () => ({ userRequest: { getMutualFriends: mocks.getMutualFriends } }));
vi.mock('../../../../services/database', () => ({
    database: { updateMutualsForFriend: mocks.updateMutualsForFriend }
}));
vi.mock('../../../../composables/useUserDisplay', () => ({ useUserDisplay: () => ({ userImage: () => '' }) }));
vi.mock('../../../../coordinators/userCoordinator', () => ({ showUserDialog: vi.fn() }));

import { userDialogMutualFriendSortingOptions } from '../../../../shared/constants';
import UserDialogMutualFriendsTab from '../UserDialogMutualFriendsTab.vue';

const friend = (name) => ({ id: `usr_${name}`, displayName: name });

describe('loading mutual friends', () => {
    let userDialog;
    let currentUser;
    let requests;

    const load = (userId) => {
        userDialog.value.id = userId;
        // the dialog is mounted again when coming back from another dialog
        shallowMount(UserDialogMutualFriendsTab).vm.getUserMutualFriends(userId);
    };
    const respond = async (request, names) => {
        request.resolve({ json: names.map(friend) });
        await flushPromises();
    };
    const shown = () => userDialog.value.mutualFriends.map((user) => user.displayName);
    const saved = () => mocks.updateMutualsForFriend.mock.calls.map(([id, ids]) => [id, [...ids].sort()]);

    beforeEach(() => {
        userDialog = ref({
            id: '',
            mutualFriends: [],
            mutualFriendSorting: userDialogMutualFriendSortingOptions.alphabetical,
            isMutualFriendsLoading: false
        });
        currentUser = ref({ id: 'usr_me' });
        mocks.userStore = { userDialog, currentUser, cachedUsers: new Map() };
        mocks.updateMutualsForFriend.mockReset();
        requests = [];
        mocks.getMutualFriends.mockReset().mockImplementation(
            () =>
                new Promise((resolve, reject) => {
                    requests.push({ resolve, reject });
                })
        );
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    test('shows every page sorted while loading and saves the full list', async () => {
        load('usr_a');
        await respond(requests[0], ['Zoe', 'Bob']);
        expect(shown()).toEqual(['Bob', 'Zoe']);
        expect(userDialog.value.isMutualFriendsLoading).toBe(true);

        await respond(requests[1], ['Amy', 'Bob']);
        await respond(requests[2], []);
        expect(shown()).toEqual(['Amy', 'Bob', 'Zoe']);
        expect(userDialog.value.isMutualFriendsLoading).toBe(false);
        expect(saved()).toEqual([['usr_a', ['usr_Amy', 'usr_Bob', 'usr_Zoe']]]);
    });

    test('opening another user while loading keeps both lists apart', async () => {
        load('usr_a');
        await respond(requests[0], ['A1']);
        load('usr_b');
        await respond(requests[2], ['B1']);
        await respond(requests[1], ['A2']);
        await respond(requests[4], []);

        expect(saved()).toEqual([['usr_a', ['usr_A1', 'usr_A2']]]);
        expect(shown()).toEqual(['B1']);
        expect(userDialog.value.isMutualFriendsLoading).toBe(true);

        await respond(requests[3], []);
        expect(saved()[1]).toEqual(['usr_b', ['usr_B1']]);
        expect(shown()).toEqual(['B1']);
        expect(userDialog.value.isMutualFriendsLoading).toBe(false);
    });

    test('keeps loading the list when the next user does not load mutual friends', async () => {
        load('usr_a');
        await respond(requests[0], ['A1']);
        userDialog.value.id = 'usr_b';
        await respond(requests[1], ['A2']);
        await respond(requests[2], []);

        // going back does not fetch again
        userDialog.value.id = 'usr_a';
        expect(shown()).toEqual(['A1', 'A2']);
        expect(userDialog.value.isMutualFriendsLoading).toBe(false);
    });

    test('a second load of the same user is not touched by the first one', async () => {
        load('usr_a');
        await respond(requests[0], ['A1']);
        load('usr_a');
        await respond(requests[1], ['A2']);
        await respond(requests[3], []);
        expect(shown()).toEqual([]);
        expect(userDialog.value.isMutualFriendsLoading).toBe(true);

        await respond(requests[2], ['A1', 'A2']);
        await respond(requests[4], []);
        expect(shown()).toEqual(['A1', 'A2']);
        expect(userDialog.value.isMutualFriendsLoading).toBe(false);
        expect(saved()).toEqual([
            ['usr_a', ['usr_A1', 'usr_A2']],
            ['usr_a', ['usr_A1', 'usr_A2']]
        ]);
    });

    test('a failed load is not saved', async () => {
        load('usr_a');
        await respond(requests[0], ['A1']);
        requests[1].reject(new Error('429'));
        await flushPromises();

        expect(mocks.updateMutualsForFriend).not.toHaveBeenCalled();
        expect(userDialog.value.isMutualFriendsLoading).toBe(false);
    });

    test('a load finishing after an account switch is not saved', async () => {
        load('usr_a');
        await respond(requests[0], ['A1']);
        currentUser.value = { id: 'usr_other' };
        await respond(requests[1], []);

        expect(mocks.updateMutualsForFriend).not.toHaveBeenCalled();
    });
});
