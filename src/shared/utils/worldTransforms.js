/**
 * Create a default world ref object.
 *
 * @param {Partial<import('@/types/vrcx').VrcxWorld>} json - API response to merge
 * @returns {import('@/types/vrcx').VrcxWorld}
 */
export function createDefaultWorldRef(json) {
    return {
        id: '',
        name: '',
        description: '',
        aiDisclosure: '',
        defaultContentSettings: {},
        disabledPropAbilities: [],
        supportedPlatforms: [],
        authorId: '',
        authorName: '',
        capacity: 0,
        recommendedCapacity: 0,
        tags: [],
        releaseStatus: 'private',
        imageUrl: '',
        thumbnailImageUrl: '',
        unityPackages: [],
        version: 0,
        favorites: 0,
        created_at: '',
        major_updated_at: '',
        updated_at: '',
        publicationDate: '',
        labsPublicationDate: '',
        visits: 0,
        popularity: 0,
        heat: 0,
        publicOccupants: 0,
        privateOccupants: 0,
        occupants: 0,
        instances: [],
        instanceNames: {},
        featured: false,
        organization: '',
        previewYoutubeId: '',
        isHypeTrainEligible: false,
        namespace: '',
        slimInstances: [],
        storeId: '',
        udonProducts: [],
        urlList: [],
        // VRCX
        $isLabs: false,
        //
        ...json
    };
}
