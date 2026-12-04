export interface Promotion {
    promotionId: number;
    categoryId: number;
    title: string;
    description: string;
    originalPrice: number | null;
    discountPrice: number | null;
    discountPercentage: number | null;
    promoCode: string | null;
    startDate: string;
    endDate: string;
}

export interface FavoritePromotion {
    userId: number;
    promotionId: number;
}

export type FavoritesTab =
    | "products"
    | "promotions";

export type FavoritesSort =
    | "recent"
    | "oldest"
    | "price-asc"
    | "price-desc";
