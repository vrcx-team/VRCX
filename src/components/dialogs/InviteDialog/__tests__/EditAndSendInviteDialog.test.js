import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ref } from 'vue';

const mocks = vi.hoisted(() => ({
    editInviteMessage: vi.fn(),
    sendInvite: vi.fn(() => Promise.resolve({})),
    sendInvitePhoto: vi.fn(() => Promise.resolve({})),
    sendRequestInvite: vi.fn(() => Promise.resolve({})),
    sendRequestInvitePhoto: vi.fn(() => Promise.resolve({})),
    galleryStore: {}
}));

vi.mock('pinia', async (importOriginal) => ({ ...(await importOriginal()), storeToRefs: (store) => store }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../../../stores', () => ({
    useGalleryStore: () => mocks.galleryStore,
    useUserStore: () => ({ currentUser: ref({ id: 'usr_me' }) })
}));
vi.mock('../../../../api', () => ({
    instanceRequest: {},
    inviteMessagesRequest: { editInviteMessage: mocks.editInviteMessage },
    notificationRequest: {
        sendInvite: mocks.sendInvite,
        sendInvitePhoto: mocks.sendInvitePhoto,
        sendRequestInvite: mocks.sendRequestInvite,
        sendRequestInvitePhoto: mocks.sendRequestInvitePhoto
    }
}));
vi.mock('../../../../shared/utils', () => ({ parseLocation: vi.fn() }));

import EditAndSendInviteDialog from '../EditAndSendInviteDialog.vue';

const slotStub = { template: '<div><slot /></div>' };
const inviteParams = { instanceId: 'wrld_1:1', worldId: 'wrld_1:1', worldName: 'World' };

async function send({ messageType, newMessage, params }) {
    const wrapper = mount(EditAndSendInviteDialog, {
        props: {
            editAndSendInviteDialog: { visible: true, newMessage },
            sendInviteDialog: {
                userId: 'usr_friend',
                params: { ...params },
                messageSlot: { slot: 2, message: 'old text', messageType }
            }
        },
        global: {
            stubs: {
                Dialog: slotStub,
                DialogContent: slotStub,
                DialogHeader: slotStub,
                DialogTitle: slotStub,
                DialogFooter: slotStub,
                InputGroupTextareaField: true
            }
        }
    });
    await wrapper.findAll('button').at(-1).trigger('click');
    await flushPromises();
    return wrapper;
}

describe('EditAndSendInviteDialog', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.galleryStore = { uploadImage: ref(''), clearInviteImageUpload: vi.fn() };
        mocks.editInviteMessage.mockImplementation(({ message }) =>
            Promise.resolve({ json: [{}, {}, { slot: 2, message }] })
        );
    });

    it('sends the invite with the edited message slot', async () => {
        const wrapper = await send({ messageType: 'message', newMessage: 'new text', params: inviteParams });

        expect(mocks.editInviteMessage).toHaveBeenCalledWith({ message: 'new text' }, 'message', 2);
        expect(mocks.sendInvite).toHaveBeenCalledExactlyOnceWith({ ...inviteParams, messageSlot: 2 }, 'usr_friend');
        expect(wrapper.emitted('closeInviteDialog')).toHaveLength(1);
    });

    it('sends the invite without updating the slot when the message is unchanged', async () => {
        await send({ messageType: 'message', newMessage: 'old text', params: inviteParams });

        expect(mocks.editInviteMessage).not.toHaveBeenCalled();
        expect(mocks.sendInvite).toHaveBeenCalledExactlyOnceWith({ ...inviteParams, messageSlot: 2 }, 'usr_friend');
    });

    it('sends the invite as a photo when an image is attached', async () => {
        mocks.galleryStore.uploadImage.value = 'aW1hZ2U=';

        await send({ messageType: 'message', newMessage: 'new text', params: inviteParams });

        expect(mocks.sendInvitePhoto).toHaveBeenCalledExactlyOnceWith(
            { ...inviteParams, messageSlot: 2 },
            'usr_friend'
        );
        expect(mocks.sendInvite).not.toHaveBeenCalled();
    });

    it('does not send the invite when updating the message fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mocks.editInviteMessage.mockRejectedValue(new Error('429'));

        await send({ messageType: 'message', newMessage: 'new text', params: inviteParams });

        expect(mocks.sendInvite).not.toHaveBeenCalled();
    });

    it('still sends a request invite for request messages', async () => {
        await send({ messageType: 'request', newMessage: 'new text', params: { platform: 'standalonewindows' } });

        expect(mocks.sendRequestInvite).toHaveBeenCalledExactlyOnceWith(
            { platform: 'standalonewindows', requestSlot: 2 },
            'usr_friend'
        );
        expect(mocks.sendInvite).not.toHaveBeenCalled();
    });
});
