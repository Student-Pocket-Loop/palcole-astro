import type { AcademicItem, PublicSeller, SellerReview } from "./academicItem";

export type MarketplaceTransactionStatus =
	| "RESERVADO"
	| "COMPLETADO"
	| "CANCELADO";

export type PurchaseFilter =
	| "todas"
	| "en-curso"
	| "completadas"
	| "canceladas";

export interface MarketplaceTransactionDTO {
	transactionId: number;
	itemId: number;
	buyerId: number;
	sellerId: number;
	amount: number | string;
	status: MarketplaceTransactionStatus;
	createdAt: string;
	completedAt: string | null;
	cancelledAt: string | null;
}

export interface CreateReviewPayload {
	transactionId: number;
	rating: number;
	comment: string;
}

export interface PurchaseItemView {
	transaction: MarketplaceTransactionDTO;
	item: AcademicItem | null;
	seller: PublicSeller | null;
	buyerReview: SellerReview | null;
}

export interface PurchaseCounts {
	todas: number;
	"en-curso": number;
	completadas: number;
	canceladas: number;
}

export interface PurchaseSummaryStats {
	totalSpent: number;
	totalPurchases: number;
	inProgressCount: number;
}
