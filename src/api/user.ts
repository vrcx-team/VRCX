import type {
    AccountStanding,
    ChangeUserTagsRequest,
    CreateProfileThemeRequest,
    CreateProfileThemeResponse,
    CurrentUser,
    DeleteProfileThemeResponse,
    Feedback,
    GetMutualFriends,
    GetMutualGroups,
    GetMutuals,
    GetPrivateProfile,
    GetPublicProfile,
    GetUser,
    GetUserFeedback,
    GetUserNotes,
    LimitedUserGroups,
    LimitedUserSearch,
    MutualFriend,
    Mutuals,
    PrivateProfile,
    ProfileThemeId,
    PublicProfile,
    SearchUsers,
    UpdateProfileRequest,
    UpdateProfileThemeRequest,
    UpdateProfileThemeResponse,
    UpdateUserClientConfigRequest,
    User,
    UserClientConfig,
    UserNote
} from 'vrchat';
import type { Json, SaveCurrentUserParams, VrcxCurrentUser, VrcxUser } from '../types/vrcx';
import { patchAndRefetchActiveQuery, queryKeys } from '../queries';
import { request } from '../services/request';
import { useUserStore } from '../stores';
import { applyUser, applyCurrentUser, applyPublicProfile } from '../coordinators/userCoordinator';

function getCurrentUserId(): string {
    return useUserStore().currentUser.id;
}

const userReq = {
    getUser(params: GetUser['path']): Promise<{ json: Json<User>; ref: VrcxUser; params: GetUser['path'] }> {
        return request(`users/${params.userId}`, {
            method: 'GET'
        }).then((json) => {
            if (!json) {
                throw new Error(`getUser missing user data for: ${params.userId}`);
            }
            json.$lastFetch = Date.now(); // todo: make this not suck
            const args = {
                json,
                params,
                ref: applyUser(json)
            };
            return args;
        });
    },

    getUsers(params: SearchUsers['query']): Promise<{ json: Json<LimitedUserSearch[]>; params: SearchUsers['query'] }> {
        return request('users', {
            method: 'GET',
            params
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    addUserTags(params: ChangeUserTagsRequest): Promise<{ json: Json<CurrentUser>; params: ChangeUserTagsRequest }> {
        return request(`users/${getCurrentUserId()}/addTags`, {
            method: 'POST',
            params
        }).then((json) => {
            const args = {
                json,
                params
            };
            applyCurrentUser(json);
            return args;
        });
    },

    removeUserTags(params: ChangeUserTagsRequest): Promise<{ json: Json<CurrentUser>; params: ChangeUserTagsRequest }> {
        return request(`users/${getCurrentUserId()}/removeTags`, {
            method: 'POST',
            params
        }).then((json) => {
            const args = {
                json,
                params
            };
            applyCurrentUser(json);
            return args;
        });
    },

    getUserFeedback(
        params: GetUserFeedback['path']
    ): Promise<{ json: Json<Feedback[]>; params: GetUserFeedback['path'] }> {
        return request(`users/${params.userId}/feedback`, {
            method: 'GET',
            params: {
                n: 100
            }
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    saveCurrentUser(
        params: SaveCurrentUserParams
    ): Promise<{ json: Json<CurrentUser>; ref: VrcxCurrentUser; params: SaveCurrentUserParams }> {
        return request(`users/${getCurrentUserId()}`, {
            method: 'PUT',
            params
        }).then((json) => {
            const args = {
                json,
                params,
                ref: applyCurrentUser(json)
            };
            patchAndRefetchActiveQuery({
                queryKey: queryKeys.user(args.ref.id),
                nextData: args
            }).catch((err) => {
                console.error('Failed to refresh user query after mutation:', err);
            });
            return args;
        });
    },

    getUserNotes(params: GetUserNotes['query']): Promise<{ json: Json<UserNote[]>; params: GetUserNotes['query'] }> {
        return request(`userNotes`, {
            method: 'GET',
            params
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    getMutualCounts(params: GetMutuals['path']): Promise<{ json: Json<Mutuals>; params: GetMutuals['path'] }> {
        return request(`users/${params.userId}/mutuals`, {
            method: 'GET'
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    getMutualFriends(
        params: GetMutualFriends['path'] & GetMutualFriends['query']
    ): Promise<{ json: Json<MutualFriend[]>; params: GetMutualFriends['path'] & GetMutualFriends['query'] }> {
        return request(`users/${params.userId}/mutuals/friends`, {
            method: 'GET',
            params
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    getMutualGroups(
        params: GetMutualGroups['path'] & GetMutualGroups['query']
    ): Promise<{ json: Json<LimitedUserGroups[]>; params: GetMutualGroups['path'] & GetMutualGroups['query'] }> {
        return request(`users/${params.userId}/mutuals/groups`, {
            method: 'GET',
            params
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    getPublicProfile(params: GetPublicProfile['path']): Promise<{
        json: Json<PublicProfile>;
        params: GetPublicProfile['path'];
        ref: Json<PublicProfile> & { $lastFetch?: number };
    }> {
        return request(`profile/${params.userId}`, {
            method: 'GET'
        }).then((json) => {
            json.$lastFetch = Date.now();
            const args = {
                json,
                params,
                ref: applyPublicProfile(json)
            };
            return args;
        });
    },

    getPrivateProfile(
        params: GetPrivateProfile['path']
    ): Promise<{ json: Json<PrivateProfile>; params: GetPrivateProfile['path'] }> {
        return request(`profile/${params.userId}/private`, {
            method: 'GET'
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    getClientConfig(): Promise<{ json: Json<UserClientConfig> }> {
        return request(`users/${getCurrentUserId()}/clientConfig`, {
            method: 'GET'
        }).then((json) => {
            const args = {
                json
            };
            return args;
        });
    },

    saveClientConfig(
        params: UpdateUserClientConfigRequest
    ): Promise<{ json: Json<UserClientConfig>; params: UpdateUserClientConfigRequest }> {
        return request(`users/${getCurrentUserId()}/clientConfig`, {
            method: 'PUT',
            params
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    getAccountStanding(): Promise<{ json: AccountStanding }> {
        return request('auth/user/accountStanding', {
            method: 'GET'
        }).then((json) => {
            const args = {
                json
            };
            return args;
        });
    },

    getSelfProfile(): Promise<{ json: Json<PublicProfile>; params: {} }> {
        return request(`profile/${getCurrentUserId()}`, {
            method: 'GET',
            params: {
                asSelf: true
            }
        }).then((json) => {
            const args = {
                json,
                params: {}
            };
            return args;
        });
    },

    saveProfile(params: UpdateProfileRequest): Promise<{ json: Json<PublicProfile>; params: UpdateProfileRequest }> {
        return request(`profile/${getCurrentUserId()}`, {
            method: 'PUT',
            params
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    saveProfileTheme(
        params: UpdateProfileThemeRequest & { themeId: ProfileThemeId }
    ): Promise<{ json: UpdateProfileThemeResponse; params: UpdateProfileThemeRequest & { themeId: ProfileThemeId } }> {
        return request(`profile/theme/${params.themeId}`, {
            method: 'PUT',
            params
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    createProfileTheme(
        params: CreateProfileThemeRequest
    ): Promise<{ json: Json<CreateProfileThemeResponse>; params: CreateProfileThemeRequest }> {
        return request(`profile/theme`, {
            method: 'POST',
            params
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    deleteProfileTheme(params: {
        id: ProfileThemeId;
    }): Promise<{ json: DeleteProfileThemeResponse; params: { id: ProfileThemeId } }> {
        return request(`profile/theme/${params.id}`, {
            method: 'DELETE'
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    }
};

export default userReq;
