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
	username?: string | null;
	educationalCenter?: string | null;
	activeItemsCount?: number | null;
}

export interface SellerReview {
	deletedAt?: string | null;
	rating: number | string;
}

export interface Conversation {
	conversationId: number | string;
}

export interface MarketplaceTransaction {
	transactionId: number | string;
}
