import type {
    AcademicItem,
    Category,
    FavoriteItem,
    MarketFilters,
    PageResponse
} from "../types/market";

import { ApiError } from "./authService";
import { getSession, withAccessToken } from "./tokenService";

const API_URL = (
    import.meta.env.PUBLIC_API_URL ||
    "http://localhost:8080/api/v1"
).trim().replace(/\/+$/, "");

export async function request<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> {
    if (!API_URL) {
        throw new Error(
            "La URL del backend no está configurada."
        );
    }

    const headers = new Headers(options.headers);

    headers.set("Accept", "application/json");

    if (options.body) {
        headers.set("Content-Type", "application/json");
    }

    let response: Response;

    try {
        response = await fetch(`${API_URL}${endpoint}`, {
            ...options,
            headers
        });
    } catch {
        throw new Error(
            "No se ha podido conectar con el servidor."
        );
    }

    if (!response.ok) {
        throw new ApiError(
            `Error HTTP ${response.status}`,
            response.status
        );
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return await response.json() as T;
}

export function getAcademicItems(
    filters: MarketFilters
): Promise<PageResponse<AcademicItem>> {

    const params = new URLSearchParams();

    params.set("page", String(filters.page));
    params.set("size", String(filters.size));
    params.set("sort", filters.sort);

    if (filters.minPrice !== undefined) {
        params.set("minPrice", String(filters.minPrice));
    }

    if (filters.maxPrice !== undefined) {
        params.set("maxPrice", String(filters.maxPrice));
    }

    if (filters.saleStatus) {
        params.set("saleStatus", filters.saleStatus);
    }

    if (filters.categoryId !== undefined) {
        params.set("categoryId", String(filters.categoryId));
    }

    return request<PageResponse<AcademicItem>>(
        `/academic-items/?${params.toString()}`
    );
}

export async function getExploreAcademicItems(
    filters: MarketFilters
): Promise<PageResponse<AcademicItem>> {

    const params = new URLSearchParams();

    params.set("page", String(filters.page));
    params.set("size", String(filters.size));
    params.set("sort", filters.sort);

    if (filters.minPrice !== undefined) {
        params.set("minPrice", String(filters.minPrice));
    }

    if (filters.maxPrice !== undefined) {
        params.set("maxPrice", String(filters.maxPrice));
    }

    if (filters.categoryId !== undefined) {
        params.set("categoryId", String(filters.categoryId));
    }

    const endpoint =
        `/academic-items/explore?${params.toString()}`;

    if (!getSession()) {
        return request<PageResponse<AcademicItem>>(endpoint);
    }

    try {
        return await withAccessToken((token) =>
            request<PageResponse<AcademicItem>>(endpoint, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            })
        );
    } catch (error) {
        if (
            error instanceof ApiError &&
            (error.status === 401 || error.status === 403)
        ) {
            return request<PageResponse<AcademicItem>>(endpoint);
        }

        throw error;
    }
}

export async function getCategories(): Promise<Category[]> {
    const categories: Category[] = [];

    let page = 0;
    let last = false;

    while (!last) {
        const response =
            await request<PageResponse<Category>>(
                `/categories/?page=${page}&size=100&sort=categoryId,asc`
            );

        categories.push(...response.content);

        last = response.last;
        page++;
    }

    return categories;
}

export function getAcademicItem(
    itemId: number
): Promise<AcademicItem> {
    return request<AcademicItem>(
        `/academic-items/${itemId}`
    );
}

export function getImageUrl(imageUrl: string): string {
    try {
        const base = new URL(
            `${API_URL}/`,
            window.location.origin
        );

        const url = new URL(imageUrl, base);

        if (!["http:", "https:"].includes(url.protocol)) {
            return "";
        }

        return url.href;
    } catch {
        return "";
    }
}

export async function isFavorite(
    userId: number,
    itemId: number
): Promise<boolean> {
    try {
        await withAccessToken((token) =>
            request<FavoriteItem>(
                `/favorite-items/${userId}/${itemId}`,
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

export function addFavorite(
    userId: number,
    itemId: number
): Promise<FavoriteItem> {
    return withAccessToken((token) =>
        request<FavoriteItem>("/favorite-items/", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                userId,
                itemId
            })
        })
    );
}

export function removeFavorite(
    userId: number,
    itemId: number
): Promise<void> {
    return withAccessToken((token) =>
        request<void>(
            `/favorite-items/${userId}/${itemId}`,
            {
                method: "DELETE",
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        )
    );
}
