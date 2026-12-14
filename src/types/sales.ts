export type SaleStatus = "RESERVADO" | "COMPLETADO" | "CANCELADO";

export type SaleFilter = "ALL" | SaleStatus;

export interface MarketplaceSaleTransaction {
    transactionId: number;
    itemId: number;
    buyerId: number;
    sellerId: number;
    amount: number;
    status: SaleStatus;
    createdAt: string;
    completedAt: string | null;
    cancelledAt: string | null;
}

export interface SaleProduct {
    title: string | null;
    imageUrl: string | null;
}

export interface SaleBuyer {
    username: string | null;
}

export interface EnrichedSale {
    transaction: MarketplaceSaleTransaction;
    product: SaleProduct;
    buyer: SaleBuyer;
}

export interface SaleReviewSummary {
    rating: number;
}
