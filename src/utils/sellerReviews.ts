import type { AcademicItem, SellerReview } from "../types/academicItem";
import {
	fetchAcademicItem,
	fetchPublicSeller,
} from "../services/academicItemService";

export function getVisibleReviews(
	reviews: SellerReview[] | null | undefined,
): SellerReview[] {
	return [...(reviews ?? [])]
		.filter(
			(review) =>
				!review.deletedAt && Number.isFinite(Number(review.rating)),
		)
		.sort((first, second) => {
			const firstDate = new Date(first.createdAt ?? 0).getTime();
			const secondDate = new Date(second.createdAt ?? 0).getTime();
			return secondDate - firstDate;
		});
}

export function getAverageRating(reviews: SellerReview[]): number | null {
	if (!reviews.length) return null;

	const total = reviews.reduce(
		(sum, review) => sum + Number(review.rating),
		0,
	);

	return total / reviews.length;
}

export function createStars(rating: number): HTMLSpanElement {
	const wrapper = document.createElement("span");
	wrapper.className = "rating-stars";
	wrapper.setAttribute("role", "img");
	wrapper.setAttribute(
		"aria-label",
		`${rating.toFixed(1)} de 5 estrellas`,
	);

	const rounded = Math.round(rating);

	for (let index = 0; index < 5; index += 1) {
		const star = document.createElement("img");
		star.src =
			index < rounded
				? "/images/estrellaAmarilla.png"
				: "/images/estrella.png";
		star.alt = "";
		star.setAttribute("aria-hidden", "true");
		wrapper.append(star);
	}

	return wrapper;
}

export function formatReviewDate(value?: string | null): string {
	if (!value) return "";

	const date = new Date(value);

	if (Number.isNaN(date.getTime())) return "";

	return date.toLocaleDateString("es-ES", {
		day: "numeric",
		month: "long",
		year: "numeric",
	});
}

export async function loadReviewerNames(
	reviews: SellerReview[],
): Promise<Map<string, string>> {	const reviewerIds = [
		...new Set(
			reviews
				.map((review) => review.reviewerId)
				.filter((id) => id !== undefined && id !== null)
				.map((id) => String(id)),
		),
	];

	const entries = await Promise.all(
		reviewerIds.map(async (reviewerId) => {
			try {
				const reviewer = await fetchPublicSeller(reviewerId);
				const name = reviewer.username?.trim();

				return [reviewerId, name || `Usuario ${reviewerId}`] as const;
			} catch {
				return [reviewerId, `Usuario ${reviewerId}`] as const;
			}
		}),
	);

	return new Map(entries);
}

export async function loadReviewItems(
	reviews: SellerReview[],
): Promise<Map<string, AcademicItem>> {
	const itemIds = [
		...new Set(
			reviews
				.map((review) => review.itemId)
				.filter((id) => id !== undefined && id !== null)
				.map((id) => String(id)),
		),
	];

	const entries = await Promise.all(
		itemIds.map(async (itemId) => {
			try {
				const item = await fetchAcademicItem(itemId);
				return [itemId, item] as const;
			} catch {
				return null;
			}
		}),
	);

	return new Map(
		entries.filter(
			(entry): entry is readonly [string, AcademicItem] => entry !== null,
		),
	);
}

export function formatProductPrice(item: AcademicItem): string {
	if (item.listingType === "REGALO") return "Gratis";
	if (item.listingType === "INTERCAMBIO") return "Intercambio";

	if (item.price === null || item.price === undefined || item.price === "") {
		return "";
	}

	const price = Number(item.price);

	if (!Number.isFinite(price)) return "";

	return new Intl.NumberFormat("es-ES", {
		style: "currency",
		currency: "EUR",
	}).format(price);
}
