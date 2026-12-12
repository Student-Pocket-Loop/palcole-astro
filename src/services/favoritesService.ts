
import type {
    AcademicItem,
    PageResponse
} from "../types/market";

import type {
    Promotion,
    FavoritePromotion
} from "../types/favorites";

import {
    request,
    getAcademicItems,
    isFavorite
} from "./marketService";

import { ApiError } from "./authService";
import { withAccessToken } from "./tokenService";

const PAGE_SIZE = 50;
const BATCH_SIZE = 5;

/*
 * Obtener los favoritos recorriendo el catálogo
 * y comprobando cada elemento mediante la API.
 *
 * Solución provisional hasta disponer de un
 * endpoint de favoritos por usuario.
 */

async function collectFavorites<T>(
    loadPage: (page: number) => Promise<PageResponse<T>>,
    checkFavorite: (item: T) => Promise<boolean>
): Promise<T[]> {

    const favorites: T[] = [];

    let page = 0;

    while (true) {
        const response = await loadPage(page);

        const items = response.content;

        for (let i = 0; i < items.length; i += BATCH_SIZE) {
            const batch = items.slice(i, i + BATCH_SIZE);

            const results = await Promise.all(
                batch.map(async (item) => {
                    const favorite = await checkFavorite(item);

                    return { item, favorite };
                })
            );

            for (const result of results) {
                if (result.favorite) {
                    favorites.push(result.item);
                }
            }
        }

        if (
            response.last ||
            page + 1 >= response.totalPages ||
            items.length === 0
        ) {
            break;
        }

        page++;
    }

    return favorites;
}

export function getFavoriteProducts(
    userId: number
): Promise<AcademicItem[]> {

    return collectFavorites(
        (page) => getAcademicItems({
            page,
            size: PAGE_SIZE,
            sort: "itemId,asc"
        }),

        (item) => isFavorite(userId, item.itemId)
    );
}

export async function isFavoritePromotion(
    userId: number,
    promotionId: number
): Promise<boolean> {

    try {
        await withAccessToken((token) =>
            request<FavoritePromotion>(
                `/favorite-promotions/${userId}/${promotionId}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            )
        );

        return true;

    } catch (error) {
        if (
            error instanceof ApiError &&
            error.status === 404
        ) {
            return false;
        }

        throw error;
    }
}

export function addFavoritePromotion(
    userId: number,
    promotionId: number
): Promise<FavoritePromotion> {

    return withAccessToken((token) =>
        request<FavoritePromotion>(
            `/favorite-promotions/`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    userId,
                    promotionId
                })
            }
        )
    );
}

export function getFavoritePromotions(
    userId: number
): Promise<Promotion[]> {

    return collectFavorites(
        (page) => {
            const params = new URLSearchParams({
                page: String(page),
                size: String(PAGE_SIZE),
                sort: "promotionId,asc"
            });

            return request<PageResponse<Promotion>>(
                `/promotions/?${params.toString()}`
            );
        },

        (promotion) => isFavoritePromotion(
            userId,
            promotion.promotionId
        )
    );
}

export function removeFavoritePromotion(
    userId: number,
    promotionId: number
): Promise<void> {

    return withAccessToken((token) =>
        request<void>(
            `/favorite-promotions/${userId}/${promotionId}`,
            {
                method: "DELETE",
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        )
    );
}
