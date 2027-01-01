import { beforeEach, describe, expect, test, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { reactive } from 'vue';

const mocks = vi.hoisted(() => ({
    editGroupPost: vi.fn(),
    createGroupPost: vi.fn()
}));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('../../../../api', () => ({ groupRequest: mocks, vrcPlusIconRequest: {} }));
vi.mock('../../../../stores', () => ({
    useGalleryStore: () => ({ showFullscreenImageDialog: vi.fn(), handleFilesList: vi.fn() }),
    useGroupStore: () => ({ handleGroupPost: vi.fn() })
}));

import GallerySelectDialog from '../GallerySelectDialog.vue';
import GroupPostEditDialog from '../GroupPostEditDialog.vue';

const slotStub = { template: '<div><slot /></div>' };

function mountDialog() {
    const dialogData = reactive({ visible: false, groupRef: {}, roleIds: [], visibility: 'group', groupId: 'grp_1' });
    const wrapper = mount(GroupPostEditDialog, {
        props: { dialogData, selectedGalleryFile: { selectedFileId: '', selectedImageUrl: '' } },
        global: {
            stubs: {
                Dialog: slotStub,
                DialogContent: slotStub,
                DialogHeader: slotStub,
                DialogTitle: slotStub,
                DialogFooter: slotStub,
                GallerySelectDialog: true
            }
        }
    });

    return {
        // same steps as showGroupPostEditDialog in GroupDialog.vue
        async open(post) {
            Object.assign(dialogData, { title: 'title', text: 'text', postId: post?.id ?? '', visible: true });
            await wrapper.setProps({
                selectedGalleryFile: {
                    selectedFileId: post ? post.imageId : '',
                    selectedImageUrl: post ? post.imageUrl : ''
                }
            });
        },
        async cancel() {
            await this.click('dialog.group_post_edit.cancel');
        },
        async click(label) {
            await wrapper
                .findAll('button')
                .find((button) => button.text() === label)
                .trigger('click');
        },
        pickImage(fileId) {
            // GallerySelectDialog writes into the object it receives
            Object.assign(wrapper.findComponent(GallerySelectDialog).props('gallerySelectDialog'), {
                selectedFileId: fileId,
                selectedImageUrl: `https://img/${fileId}`
            });
        }
    };
}

const postWithImage = { id: 'post_1', imageId: 'file_1', imageUrl: 'https://img/file_1' };
const postWithoutImage = { id: 'post_2', imageId: null, imageUrl: null };

describe('GroupPostEditDialog.vue image', () => {
    beforeEach(() => {
        mocks.editGroupPost.mockReset().mockResolvedValue({});
        mocks.createGroupPost.mockReset().mockResolvedValue({});
    });

    test('editing only the text keeps the image of the post', async () => {
        const dialog = mountDialog();
        await dialog.open(postWithImage);
        await dialog.click('dialog.group_post_edit.edit_post');

        expect(mocks.editGroupPost).toHaveBeenCalledWith(
            expect.objectContaining({ postId: 'post_1', imageId: 'file_1' })
        );
    });

    test('clearing the image removes it from the post', async () => {
        const dialog = mountDialog();
        await dialog.open(postWithImage);
        await dialog.click('dialog.invite_message.clear_selected_image');
        await dialog.click('dialog.group_post_edit.edit_post');

        expect(mocks.editGroupPost).toHaveBeenCalledWith(expect.objectContaining({ imageId: null }));
    });

    test('a newly picked image replaces the one of the post', async () => {
        const dialog = mountDialog();
        await dialog.open(postWithImage);
        dialog.pickImage('file_new');
        await dialog.click('dialog.group_post_edit.edit_post');

        expect(mocks.editGroupPost).toHaveBeenCalledWith(expect.objectContaining({ imageId: 'file_new' }));
    });

    test('an image picked before cancelling is not added to another post', async () => {
        const dialog = mountDialog();
        await dialog.open(postWithImage);
        dialog.pickImage('file_new');
        await dialog.cancel();
        await dialog.open(postWithoutImage);
        await dialog.click('dialog.group_post_edit.edit_post');

        expect(mocks.editGroupPost).toHaveBeenCalledWith(expect.objectContaining({ postId: 'post_2', imageId: null }));
    });

    test('the image of the previous post is not added to a new post', async () => {
        const dialog = mountDialog();
        await dialog.open(null);
        dialog.pickImage('file_new');
        await dialog.click('dialog.group_post_edit.create_post');
        await dialog.open(null);
        await dialog.click('dialog.group_post_edit.create_post');

        expect(mocks.createGroupPost.mock.calls.map(([params]) => params.imageId)).toEqual(['file_new', null]);
    });
});
