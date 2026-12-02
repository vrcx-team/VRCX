import type {
    CreateInstanceAnnouncementRequest,
    CreateInstanceAnnouncementResponse,
    CreateInstanceRequest,
    GetInstance,
    GetInstanceByShortName,
    Instance,
    InstanceCategory,
    InstanceCount,
    InstanceOptions,
    InstanceShortNameResponse,
    InstanceVibe,
    SentNotification,
    UpdateInstanceRequest
} from 'vrchat';
import type { Json } from '../types/vrcx';
import { toast } from 'vue-sonner';

import { i18n } from '../plugins/i18n';
import { request } from '../services/request';
import { useInstanceStore } from '../stores';

const instanceReq = {
    getInstance(
        params: GetInstance['path']
    ): Promise<{ json: Json<Instance>; ref: Json<Instance>; params: { worldId: string; instanceId: string } }> {
        const instanceStore = useInstanceStore();
        return request(`instances/${params.worldId}:${params.instanceId}`, {
            method: 'GET'
        }).then((json) => {
            return {
                json,
                params,
                ref: instanceStore.applyInstance(json)
            };
        });
    },

    createInstance(
        params: Json<CreateInstanceRequest>
    ): Promise<{ json: Json<Instance>; params: Json<CreateInstanceRequest>; ref: any }> {
        const instanceStore = useInstanceStore();
        return request('instances', {
            method: 'POST',
            params
        }).then((json) => {
            const args = {
                json,
                params,
                ref: instanceStore.applyInstance(json)
            };
            return args;
        });
    },

    getInstanceShortName(instance: { worldId: string; instanceId: string; shortName?: string }): Promise<{
        json: Json<InstanceShortNameResponse>;
        instance: { worldId: string; instanceId: string };
        params?: { shortName?: string };
    }> {
        const params: { shortName?: string } = {};
        if (instance.shortName) {
            params.shortName = instance.shortName;
        }
        return request(`instances/${instance.worldId}:${instance.instanceId}/shortName`, {
            method: 'GET',
            params
        }).then((json) => {
            const args = {
                json,
                instance,
                params
            };
            return args;
        });
    },

    getInstanceFromShortName(params: GetInstanceByShortName['path']): Promise<{ json: Json<Instance>; params }> {
        const instanceStore = useInstanceStore();
        return request(`instances/s/${params.shortName}`, {
            method: 'GET'
        }).then((json) => {
            const args = {
                json,
                params,
                ref: instanceStore.applyInstance(json)
            };
            return args;
        });
    },

    selfInvite(instance: {
        worldId: string;
        instanceId: string;
        shortName?: string;
    }): Promise<{ instance; json: Json<SentNotification>; params }> {
        const params: { shortName?: string } = {};
        if (instance.shortName) {
            params.shortName = instance.shortName;
        }
        return request(`invite/myself/to/${instance.worldId}:${instance.instanceId}`, {
            method: 'POST',
            params
        })
            .then((json) => {
                return {
                    json,
                    instance,
                    params
                };
            })
            .catch((err) => {
                if (err?.error?.message) {
                    toast.error(err.error.message);
                    throw err;
                }
                toast.error(i18n.global.t('message.instance.not_allowed'));
                throw err;
            });
    },

    getInstanceCount(): Promise<{ json: Json<InstanceCount> }> {
        return request('instances/count', {
            method: 'GET'
        }).then((json) => {
            return {
                json
            };
        });
    },

    updateInstance(
        params: { location: string } & UpdateInstanceRequest
    ): Promise<{ json: Json<Instance>; params; ref: any }> {
        const instanceStore = useInstanceStore();
        const { location, ...body } = params;
        return request(`instances/${location}`, {
            method: 'PUT',
            params: body
        }).then((json) => {
            return {
                json,
                params,
                ref: instanceStore.applyInstance(json)
            };
        });
    },

    instanceAnnouncement(params: CreateInstanceAnnouncementRequest & { location: string }): Promise<{
        json: Json<CreateInstanceAnnouncementResponse>;
        params: CreateInstanceAnnouncementRequest & { location: string };
    }> {
        const { location, ...body } = params;
        return request(`instances/${location}/announce`, {
            method: 'POST',
            params: body
        }).then((json) => {
            return {
                json,
                params
            };
        });
    },

    getInstanceCategories(): Promise<{ json: Json<InstanceCategory>[] }> {
        return request('instanceCategories', {
            method: 'GET'
        }).then((json) => {
            return {
                json
            };
        });
    },

    getInstanceVibes(): Promise<{ json: Json<InstanceVibe>[] }> {
        return request('instanceVibes', {
            method: 'GET'
        }).then((json) => {
            return {
                json
            };
        });
    },

    getInstanceOptions(): Promise<{ json: Json<InstanceOptions> }> {
        return request('instanceOptions', {
            method: 'GET'
        }).then((json) => {
            return {
                json
            };
        });
    }
};

export default instanceReq;
