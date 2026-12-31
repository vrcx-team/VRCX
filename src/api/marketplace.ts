import type {
    AvatarList,
    Balance,
    EconomySubscription,
    GetEconomySubscriptions,
    GetProductPurchaseHistory,
    GetProductPurchases,
    GetStoreShelves,
    ProductListing,
    ProductPurchase,
    ProductPurchaseHistory,
    PurchaseProductListingRequest,
    SearchAvatars,
    StoreShelf
} from 'vrchat';
import type { Json } from '../types/vrcx';
import { request } from '../services/request';
import { useUserStore } from '../stores';

const marketplaceReq = {
    searchAvatars(params: SearchAvatars['query']): Promise<{ json: Json<AvatarList>; params: SearchAvatars['query'] }> {
        return request('avatars', {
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

    getStoreShelves(
        params: GetStoreShelves['query']
    ): Promise<{ json: Json<StoreShelf>[]; params: GetStoreShelves['query'] }> {
        return request('economy/store/shelves', {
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

    getProductPurchases(
        params: GetProductPurchases['query']
    ): Promise<{ json: Json<ProductPurchase>[]; params: GetProductPurchases['query'] }> {
        return request('economy/purchases', {
            method: 'GET',
            params
        }).then((json) => {
            useUserStore().setCachedPurchases(json);
            const args = {
                json,
                params
            };
            return args;
        });
    },

    getProductListing(params: {
        listingId: string;
    }): Promise<{ json: Json<ProductListing>; params: { listingId: string } }> {
        return request(`listing/${params.listingId}`, {
            method: 'GET',
            params: { hydrate: true }
        }).then((json) => {
            const args = {
                json,
                params
            };
            return args;
        });
    },

    purchaseListing(
        params: PurchaseProductListingRequest
    ): Promise<{ json: Json<ProductPurchase>; params: PurchaseProductListingRequest }> {
        return request('economy/purchase/listing', {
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

    getEconomySubscriptions(
        params: GetEconomySubscriptions['query']
    ): Promise<{ json: Json<EconomySubscription>[]; params: GetEconomySubscriptions['query'] }> {
        return request('economy/subscriptions', {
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

    getEconomyTransactions(
        params: GetProductPurchaseHistory['query']
    ): Promise<{ json: Json<ProductPurchaseHistory>; params: GetProductPurchaseHistory['query'] }> {
        return request(`user/${useUserStore().currentUser.id}/economy/transactions`, {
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

    getVRChatCredits(): Promise<{ json: Json<Balance> }> {
        return request(`user/${useUserStore().currentUser.id}/economy/balance`, {
            method: 'GET'
        }).then((json) => {
            const args = {
                json
            };
            return args;
        });
    }
};

export default marketplaceReq;
