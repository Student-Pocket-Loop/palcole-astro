import type { AcademicItem as MarketAcademicItem } from "./market";

export interface AcademicItem {
	itemId: number | string;
	studentId: number | string;
	categoryId: number | string;
	title?: string | null;
	price?: number | string | null;
	listingType?: string | null;
	description?: string | null;
	itemCondition?: string | null;
	publishedAt?: string | null;
	images?: AcademicItemImage[] | null;
	imageUrl?: string | null;
	saleStatus?: string | null;
}

export interface AcademicItemImage {
	imageId?: number | string;
	imageUrl: string;
	position?: number | null;
}

export interface CurrentUser {
	userId: number | string;
}

export interface Category {
	name?: string | null;
}

export interface PublicSeller {
	userId?: number | string;
	username?: string | null;
	educationalCenter?: string | null;
	activeItems?: MarketAcademicItem[] | null;
}

export interface SellerReview {
	reviewId?: number | string;
	transactionId?: number | string;
	itemId?: number | string | null;
	reviewerId?: number | string;
	revieweeId?: number | string;
	comment?: string | null;
	createdAt?: string | null;
	deletedAt?: string | null;
	rating: number | string;
}

export interface Conversation {
	conversationId: number | string;
}

export interface MarketplaceTransaction {
	transactionId: number | string;
	itemId: number | string;
	buyerId: number | string;
	status: 'RESERVADO' | 'COMPLETADO' | 'CANCELADO';
}
