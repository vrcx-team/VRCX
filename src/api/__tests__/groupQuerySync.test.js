import { beforeEach, describe, expect, test, vi } from 'vitest';

const mockRequest = vi.fn();
const mockInvalidateQueries = vi.fn().mockResolvedValue();
const mockApplyGroup = vi.fn((json) => json);

vi.mock('../../services/request', () => ({
    request: (...args) => mockRequest(...args)
}));

vi.mock('../../stores', () => ({
    useGroupStore: () => ({
        applyGroup: (...args) => mockApplyGroup(...args)
    }),
    useUserStore: () => ({
        currentUser: { id: 'usr_me' }
    })
}));

vi.mock('../../coordinators/groupCoordinator', () => ({
    applyGroup: (...args) => mockApplyGroup(...args)
}));

vi.mock('../../queries', () => ({
    queryClient: {
        invalidateQueries: (...args) => mockInvalidateQueries(...args)
    },
    entityQueryPolicies: {
        user: {},
        avatar: {},
        world: {},
        worldCollection: {}
    }
}));

import groupRequest from '../group';

describe('group query sync', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    test('group mutations invalidate scoped active group queries', async () => {
        mockRequest.mockResolvedValue({ ok: true });

        await groupRequest.setGroupRepresentation('grp_1', {
            isRepresenting: true
        });
        await groupRequest.deleteGroupPost({
            groupId: 'grp_1',
            postId: 'post_1'
        });
        await groupRequest.setGroupMemberProps('usr_me', 'grp_1', {
            visibility: 'visible'
        });

        expect(mockInvalidateQueries).toHaveBeenCalledTimes(3);
        expect(mockInvalidateQueries).toHaveBeenCalledWith({
            queryKey: ['group', 'grp_1'],
            refetchType: 'active'
        });
    });

    test('cancelGroupTransfer clears the cached transfer target', async () => {
        mockRequest.mockResolvedValue({ success: true });

        await groupRequest.cancelGroupTransfer({ groupId: 'grp_1' });

        expect(mockRequest).toHaveBeenCalledWith('groups/grp_1/transfer', { method: 'DELETE' });
        expect(mockApplyGroup).toHaveBeenCalledWith({ id: 'grp_1', transferTargetId: null });
    });

    test('uploadGroupNameplateImage applies the nameplate to its group', async () => {
        mockRequest.mockResolvedValue({
            nameplateAnchor: 'anchored',
            nameplateId: 'file_1',
            nameplateUrl: 'https://api.vrchat.cloud/api/1/file/file_1/1/file'
        });

        await groupRequest.uploadGroupNameplateImage('aW1hZ2U=', 'grp_1', { nameplateAnchor: 'anchored' });

        expect(mockApplyGroup).toHaveBeenCalledWith({
            id: 'grp_1',
            nameplateAnchor: 'anchored',
            nameplateId: 'file_1',
            nameplateUrl: 'https://api.vrchat.cloud/api/1/file/file_1/1/file'
        });
    });
});
