export type ItemCondition =
    | "NUEVO"
    | "COMO_NUEVO"
    | "USADO"
    | "DETERIORADO";

export type ListingType =
    | "VENTA"
    | "INTERCAMBIO"
    | "REGALO";

export type SaleStatus =
    | "DISPONIBLE"
    | "RESERVADO"
    | "ENTREGADO";

export interface AcademicItemImage {
    imageId: number;
    itemId: number;
    imageUrl: string;
    position: number;
}

export interface AcademicItem {
    itemId: number;
    studentId: number;
    categoryId: number;
    title: string;
    description: string;
    price: number | null;
    itemCondition: ItemCondition;
    listingType: ListingType;
    saleStatus: SaleStatus;
    publishedAt: string;
    images: AcademicItemImage[];
}

export interface Category {
    categoryId: number;
    name: string;
}

export interface FavoriteItem {
    userId: number;
    itemId: number;
}

export interface PageResponse<T> {
    content: T[];
    totalElements: number;
    totalPages: number;
    number: number;
    size: number;
    first: boolean;
    last: boolean;
}

export interface MarketFilters {
    minPrice?: number;
    maxPrice?: number;
    saleStatus?: SaleStatus;
    categoryId?: number;
    page: number;
    size: number;
    sort: string;
}
