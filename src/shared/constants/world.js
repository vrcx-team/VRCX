const rpcWorlds = [
    'wrld_f20326da-f1ac-45fc-a062-609723b097b1',
    'wrld_42377cf1-c54f-45ed-8996-5875b0573a83',
    'wrld_dd6d2888-dbdc-47c2-bc98-3d631b2acd7c',
    'wrld_52bdcdab-11cd-4325-9655-0fb120846945',
    'wrld_2d40da63-8f1f-4011-8a9e-414eb8530acd',
    'wrld_10e5e467-fc65-42ed-8957-f02cace1398c',
    'wrld_04899f23-e182-4a8d-b2c7-2c74c7c15534',
    'wrld_435bbf25-f34f-4b8b-82c6-cd809057eb8e',
    'wrld_db9d878f-6e76-4776-8bf2-15bcdd7fc445',
    'wrld_f767d1c8-b249-4ecc-a56f-614e433682c8',
    'wrld_74970324-58e8-4239-a17b-2c59dfdf00db',
    'wrld_266523e8-9161-40da-acd0-6bd82e075833',
    'wrld_27c7e6b2-d938-447e-a270-3d1a873e2cf3'
];

const worldSearchTagGroups = [
    {
        labelKey: 'view.search.world.system_tags',
        tags: [
            { value: 'system_labs', labelKey: 'view.search.world.community_labs' },
            { value: 'system_monetized_world', labelKey: 'view.search.world.monetized' },
            { value: 'system_updated_recently', labelKey: 'view.search.world.updated_recently' },
            { value: 'system_created_recently', labelKey: 'view.search.world.created_recently' },
            { value: 'system_published_recently', labelKey: 'view.search.world.published_recently' }
        ]
    },
    {
        labelKey: 'dialog.set_world_tags.content_tags',
        tags: [
            { value: 'content_horror', labelKey: 'dialog.world.tags.content_horror' },
            { value: 'content_gore', labelKey: 'dialog.world.tags.content_gore' },
            { value: 'content_violence', labelKey: 'dialog.world.tags.content_violence' },
            { value: 'content_adult', labelKey: 'dialog.world.tags.content_adult' },
            { value: 'content_sex', labelKey: 'dialog.world.tags.content_sex' }
        ]
    }
];

const worldSearchExcludeTagGroups = worldSearchTagGroups.map((group) => ({
    ...group,
    tags: group.tags.filter((tag) => tag.value !== 'system_labs')
}));

export { rpcWorlds, worldSearchTagGroups, worldSearchExcludeTagGroups };
