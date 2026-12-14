import type { AcademicItem, SellerReview } from "../types/academicItem";
import { getImageUrl } from "../services/marketService";
import {
	formatProductPrice,
	formatReviewDate,
	getAverageRating,
	getVisibleReviews,
} from "./sellerReviews";

export interface RatingBreakdownRow {
	rating: 5 | 4 | 3 | 2 | 1;
	count: number;
	percentage: number;
}

export interface ProfileReviewsStats {
	total: number;
	average: number | null;
	positivePercentage: number | null;
	breakdown: RatingBreakdownRow[];
}

const SVG_NS = "http://www.w3.org/2000/svg";
const STAR_PATH =
	"M12 2.5 14.9 8.4l6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5L2.6 9.3l6.5-.9L12 2.5Z";

export function getVisibleProfileReviews(
	reviews: SellerReview[] | null | undefined,
): SellerReview[] {
	return getVisibleReviews(reviews).filter((review) => {
		const value = Number(review.rating);
		return value >= 1 && value <= 5;
	});
}

export function computeProfileReviewsStats(
	reviews: SellerReview[],
): ProfileReviewsStats {
	const total = reviews.length;
	const average = getAverageRating(reviews);
	const counts: Record<1 | 2 | 3 | 4 | 5, number> = {
		1: 0,
		2: 0,
		3: 0,
		4: 0,
		5: 0,
	};

	let positiveCount = 0;

	for (const review of reviews) {
		const rounded = Math.min(
			5,
			Math.max(1, Math.round(Number(review.rating))),
		) as 1 | 2 | 3 | 4 | 5;

		counts[rounded] += 1;

		if (Number(review.rating) >= 4) {
			positiveCount += 1;
		}
	}

	const ratings: readonly (5 | 4 | 3 | 2 | 1)[] = [5, 4, 3, 2, 1];
	const breakdown: RatingBreakdownRow[] = ratings.map((rating) => ({
		rating,
		count: counts[rating],
		percentage: total === 0 ? 0 : (counts[rating] / total) * 100,
	}));

	const positivePercentage =
		total === 0 ? null : Math.round((positiveCount / total) * 100);

	return {
		total,
		average,
		positivePercentage,
		breakdown,
	};
}

export function formatDecimalRating(value: number): string {
	return value.toLocaleString("es-ES", {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	});
}

export function formatRatingsCountLabel(total: number): string {
	return total === 1 ? "1 valoración" : `${total} valoraciones`;
}

export function formatMemberSince(createDate?: string | null): string {
	if (!createDate) return "";

	const date = new Date(createDate);

	if (Number.isNaN(date.getTime())) return "";

	return `Miembro desde ${date.getFullYear()}`;
}

export function formatStarsAriaLabel(
	rating: number,
	isAverage = false,
): string {
	if (!Number.isFinite(rating) || rating <= 0) {
		return "0 de 5 estrellas";
	}

	const formatted = isAverage
		? formatDecimalRating(rating)
		: String(Math.round(rating));

	return `${formatted} de 5 estrellas`;
}

export function createRatingStarsSvg(
	rating: number,
	options: {
		size?: number;
		isAverage?: boolean;
		variant?: "sm" | "md" | "lg";
	} = {},
): HTMLSpanElement {
	const { size = 16, isAverage = false, variant = "md" } = options;

	const wrapper = document.createElement("span");
	wrapper.className = `pr-stars pr-stars--${variant}`;
	wrapper.setAttribute("role", "img");
	wrapper.setAttribute("aria-label", formatStarsAriaLabel(rating, isAverage));

	const filledCount = Math.min(5, Math.max(0, Math.round(rating)));

	for (let index = 0; index < 5; index += 1) {
		const isFilled = index < filledCount;
		const svg = document.createElementNS(SVG_NS, "svg");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("width", String(size));
		svg.setAttribute("height", String(size));
		svg.setAttribute("class", "pr-star-icon");
		svg.setAttribute("aria-hidden", "true");
		svg.setAttribute("fill", isFilled ? "currentColor" : "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "1.8");
		svg.setAttribute("stroke-linejoin", "round");

		const path = document.createElementNS(SVG_NS, "path");
		path.setAttribute("d", STAR_PATH);
		svg.append(path);

		wrapper.append(svg);
	}

	return wrapper;
}

function getMainProductImageUrl(item: AcademicItem): string {
	const sortedImages = [...(item.images ?? [])].sort(
		(first, second) => (first.position ?? 0) - (second.position ?? 0),
	);

	const rawUrl = sortedImages[0]?.imageUrl || item.imageUrl || "";

	return rawUrl ? getImageUrl(rawUrl) : "";
}

function createProductFallbackIcon(): SVGSVGElement {
	const svg = document.createElementNS(SVG_NS, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("class", "profile-review-thumb-fallback");
	svg.setAttribute("aria-hidden", "true");

	const rect = document.createElementNS(SVG_NS, "rect");
	rect.setAttribute("x", "3.5");
	rect.setAttribute("y", "4.5");
	rect.setAttribute("width", "17");
	rect.setAttribute("height", "15");
	rect.setAttribute("rx", "2.5");

	const path = document.createElementNS(SVG_NS, "path");
	path.setAttribute("d", "m6.5 15.5 3.5-3.5 2.8 2.8 2.2-2.2 2.5 2.9");

	svg.append(rect, path);

	return svg;
}

function createReviewProductSection(
	item: AcademicItem,
	itemId: string,
): HTMLElement {
	const header = document.createElement("div");
	header.className = "profile-review-product";

	const thumb = document.createElement("div");
	thumb.className = "profile-review-thumb";

	const imageUrl = getMainProductImageUrl(item);

	if (imageUrl) {
		const image = document.createElement("img");
		image.src = imageUrl;
		image.alt = item.title?.trim() || "Producto valorado";
		image.loading = "lazy";
		thumb.append(image);
	} else {
		thumb.append(createProductFallbackIcon());
	}

	const info = document.createElement("div");
	info.className = "profile-review-product-info";

	const label = document.createElement("span");
	label.className = "profile-review-product-label";
	label.textContent = "PRODUCTO";

	const title = document.createElement("a");
	title.className = "profile-review-product-title";
	title.href = `/academicItem?id=${encodeURIComponent(itemId)}`;
	title.textContent = item.title?.trim() || `Producto #${itemId}`;

	info.append(label, title);

	const formattedPrice = formatProductPrice(item);

	if (formattedPrice) {
		const price = document.createElement("span");
		price.className = "profile-review-product-price";
		price.textContent = formattedPrice;
		info.append(price);
	}

	header.append(thumb, info);

	return header;
}

export function createProfileReviewCard(
	review: SellerReview,
	reviewerNames: Map<string, string>,
	reviewItems: Map<string, AcademicItem>,
): HTMLElement {
	const card = document.createElement("article");
	card.className = "profile-review-card";

	const itemId =
		review.itemId !== undefined && review.itemId !== null
			? String(review.itemId)
			: "";
	const item = itemId ? reviewItems.get(itemId) : undefined;

	if (item) {
		card.append(createReviewProductSection(item, itemId));
	}

	const authorRow = document.createElement("div");
	authorRow.className = "profile-review-author-row";

	const reviewerId =
		review.reviewerId !== undefined && review.reviewerId !== null
			? String(review.reviewerId)
			: "";
	const reviewerName = reviewerId
		? reviewerNames.get(reviewerId) || `Usuario ${reviewerId}`
		: "Usuario";

	const avatar = document.createElement("div");
	avatar.className = "profile-review-avatar";
	avatar.setAttribute("aria-hidden", "true");
	avatar.textContent = reviewerName.trim().charAt(0).toUpperCase() || "U";

	const authorMeta = document.createElement("div");
	authorMeta.className = "profile-review-author-meta";

	if (reviewerId) {
		const authorLink = document.createElement("a");
		authorLink.className = "profile-review-author";
		authorLink.href = `/seller-profile?id=${encodeURIComponent(reviewerId)}`;
		authorLink.textContent = reviewerName;
		authorMeta.append(authorLink);
	} else {
		const authorSpan = document.createElement("span");
		authorSpan.className = "profile-review-author";
		authorSpan.textContent = reviewerName;
		authorMeta.append(authorSpan);
	}

	const formattedDate = formatReviewDate(review.createdAt);

	if (formattedDate) {
		const dateElement = document.createElement("time");
		dateElement.className = "profile-review-date";

		if (review.createdAt) {
			dateElement.dateTime = review.createdAt;
		}

		dateElement.textContent = formattedDate;
		authorMeta.append(dateElement);
	}

	authorRow.append(avatar, authorMeta);

	const ratingWrap = document.createElement("div");
	ratingWrap.className = "profile-review-rating";
	ratingWrap.append(
		createRatingStarsSvg(Number(review.rating), {
			size: 17,
			isAverage: false,
			variant: "lg",
		}),
	);

	const comment = document.createElement("p");
	comment.className = "profile-review-comment";
	comment.textContent = review.comment?.trim() || "Sin comentario.";

	card.append(authorRow, ratingWrap, comment);

	return card;
}
