import type { SellerReview } from "../types/academicItem";
import { fetchSellerReviews } from "./academicItemService";

export function fetchUserReceivedReviews(
	userId: number | string,
): Promise<SellerReview[]> {
	return fetchSellerReviews(userId);
}
