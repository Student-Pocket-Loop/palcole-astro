import { fetchSellerReviews } from '../services/academicItemService';

export interface SidebarUserInfo {
	userId: number;
	username: string;
	createDate?: string | null;
}

export function getSavedDisplayName(userId: number, username: string): string {
	try {
		const raw = localStorage.getItem(`palcole_profile_extras_${userId}`);
		if (raw) {
			const parsed = JSON.parse(raw) as { name?: string; surname?: string };
			const fullName = [parsed.name?.trim(), parsed.surname?.trim()]
				.filter(Boolean)
				.join(' ');
			if (fullName) return fullName;
		}
	} catch {
		// Ignorar errores de almacenamiento local
	}
	return username.trim();
}

export function renderSidebarSummary(
	user: SidebarUserInfo,
	displayNameOverride?: string,
): void {
	const displayLabel =
		displayNameOverride?.trim() || getSavedDisplayName(user.userId, user.username);
	const initial = (displayLabel || user.username.trim()).charAt(0).toLocaleUpperCase() || 'U';

	const displayNameEl = document.getElementById('profile-display-name');
	if (displayNameEl) {
		displayNameEl.textContent = displayLabel;
	}

	const sidebarAvatar = document.getElementById('profile-sidebar-avatar');
	if (sidebarAvatar) {
		sidebarAvatar.textContent = initial;
	}

	const memberSince = document.getElementById('profile-member-since');
	const year = user.createDate?.slice(0, 4) ?? '';
	if (memberSince && /^\d{4}$/.test(year)) {
		memberSince.textContent = `Miembro desde ${year}`;
		memberSince.hidden = false;
	} else if (memberSince) {
		memberSince.textContent = '';
		memberSince.hidden = true;
	}

	const catalogLink = document.getElementById('sidebar-catalog-link');
	if (catalogLink instanceof HTMLAnchorElement) {
		catalogLink.href = `/seller-profile?id=${encodeURIComponent(user.userId)}`;
	}

	const reviewsLink = document.getElementById('sidebar-reviews-link');
	if (reviewsLink instanceof HTMLAnchorElement) {
		reviewsLink.href = `/seller-reviews?id=${encodeURIComponent(user.userId)}`;
	}
}

export async function renderSidebarRating(userId: number): Promise<number> {
	const ratingElement = document.getElementById('profile-rating');

	try {
		const reviews = await fetchSellerReviews(userId);
		const visible = reviews.filter(
			(review) => !review.deletedAt && Number.isFinite(Number(review.rating)),
		);

		if (ratingElement) {
			ratingElement.replaceChildren();
			const stars = document.createElement('span');
			stars.className = 'profile-stars';

			if (visible.length === 0) {
				stars.textContent = '☆☆☆☆☆';
			} else {
				const average =
					visible.reduce((sum, review) => sum + Number(review.rating), 0) /
					visible.length;
				const rounded = Math.max(0, Math.min(5, Math.round(average)));
				stars.textContent = `${'★'.repeat(rounded)}${'☆'.repeat(5 - rounded)}`;
			}

			ratingElement.append(stars, ` (${visible.length})`);
			ratingElement.hidden = false;
		}

		return visible.length;
	} catch {
		if (ratingElement) {
			ratingElement.hidden = true;
		}
		return 0;
	}
}
