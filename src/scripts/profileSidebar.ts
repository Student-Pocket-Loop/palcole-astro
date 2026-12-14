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

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSidebarStar(filled: boolean): SVGSVGElement {
	const svg = document.createElementNS(SVG_NS, 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('class', 'profile-sidebar-star');
	svg.setAttribute('fill', filled ? 'currentColor' : 'none');
	svg.setAttribute('stroke', 'currentColor');
	svg.setAttribute('stroke-width', '1.8');
	svg.setAttribute('aria-hidden', 'true');

	const polygon = document.createElementNS(SVG_NS, 'polygon');
	polygon.setAttribute(
		'points',
		'12 2.5 15.09 8.76 22 9.77 17 14.64 18.18 21.52 12 18.27 5.82 21.52 7 14.64 2 9.77 8.91 8.76 12 2.5',
	);
	svg.append(polygon);
	return svg;
}

export function renderSidebarSummary(
	user: SidebarUserInfo,
	displayNameOverride?: string,
): void {
	const displayLabel =
		displayNameOverride?.trim() || getSavedDisplayName(user.userId, user.username);
	const initial = (displayLabel || user.username.trim()).charAt(0).toLocaleUpperCase() || 'U';

	const displayNameEl = document.getElementById('profileSidebarName');
	if (displayNameEl) {
		displayNameEl.textContent = displayLabel;
	}

	const sidebarAvatar = document.getElementById('profileSidebarAvatar');
	if (sidebarAvatar) {
		sidebarAvatar.textContent = initial;
	}

	const memberSince = document.getElementById('profileSidebarSince');
	const year = user.createDate?.slice(0, 4) ?? '';
	if (memberSince && /^\d{4}$/.test(year)) {
		memberSince.textContent = `Miembro desde ${year}`;
		memberSince.hidden = false;
	} else if (memberSince) {
		memberSince.textContent = '';
		memberSince.hidden = true;
	}
}

export async function renderSidebarRating(userId: number): Promise<number> {
	const starsElement = document.getElementById('profileSidebarStars');
	const countElement = document.getElementById('profileSidebarRatingCount');

	try {
		const reviews = await fetchSellerReviews(userId);
		const visible = reviews.filter(
			(review) => !review.deletedAt && Number.isFinite(Number(review.rating)),
		);

		if (starsElement) {
			const average =
				visible.length > 0
					? visible.reduce((sum, review) => sum + Number(review.rating), 0) /
						visible.length
					: null;
			const rounded =
				average !== null ? Math.max(0, Math.min(5, Math.round(average))) : 0;
			starsElement.replaceChildren(
				...Array.from({ length: 5 }, (_, index) => createSidebarStar(index < rounded)),
			);
			starsElement.setAttribute(
				'aria-label',
				average === null ? 'Sin valoraciones' : `${average.toFixed(1)} de 5 estrellas`,
			);
		}

		if (countElement) {
			countElement.textContent = `(${visible.length})`;
		}

		return visible.length;
	} catch {
		if (starsElement) {
			starsElement.replaceChildren(
				...Array.from({ length: 5 }, () => createSidebarStar(false)),
			);
		}
		if (countElement) {
			countElement.textContent = '(0)';
		}
		return 0;
	}
}
