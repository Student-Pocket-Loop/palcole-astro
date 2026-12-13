export interface Promotion {
	promotionId: number;
	categoryId: number;
	title: string;
	description: string;
	originalPrice: number | null;
	discountPrice: number | null;
	discountPercentage: number;
	promoCode: string | null;
	startDate: string;
	endDate: string;
}

export interface PromotionCategory {
	categoryId: number;
	name: string;
}

export interface PromotionPage {
	content: Promotion[];
	last: boolean;
	totalElements: number;
	totalPages: number;
	number: number;
	size: number;
}

export interface PromotionFilters {
	page: number;
	size: number;
	sort: string;
	minDiscountPercentage?: number;
	categoryId?: number;
}
