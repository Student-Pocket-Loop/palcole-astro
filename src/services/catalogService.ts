import type { AcademicItem, AcademicItemImage, PageResponse } from '../types/market';
import { API_BASE_URL } from './academicItemService';
import { getImageUrl } from './marketService';

export interface CatalogItem extends AcademicItem {
	mainImageUrl: string | null;
}

const PAGE_SIZE = 50;

function resolveMainImageUrl(images: AcademicItemImage[] | undefined): string | null {
	if (!Array.isArray(images) || images.length === 0) {
		return null;
	}

	const sorted = [...images].sort((a, b) => a.position - b.position);
	const rawUrl = sorted[0]?.imageUrl;
	return rawUrl ? getImageUrl(rawUrl) || null : null;
}

async function fetchJson<T>(path: string): Promise<T> {
	let response: Response;
	try {
		response = await fetch(`${API_BASE_URL}/${path.replace(/^\/+/, '')}`, {
			headers: { Accept: 'application/json' },
		});
	} catch {
		throw new Error(
			`No se pudo conectar con el servidor en ${API_BASE_URL}. Comprueba que Spring esté ejecutándose.`,
		);
	}

	if (!response.ok) {
		throw new Error(`La petición al servidor ha fallado (HTTP ${response.status}).`);
	}

	return (await response.json()) as T;
}

async function fetchFallbackMainImage(itemId: number): Promise<string | null> {
	try {
		const images = await fetchJson<AcademicItemImage[]>(
			`academic-items/${encodeURIComponent(itemId)}/images`,
		);
		return resolveMainImageUrl(images);
	} catch {
		return null;
	}
}

export async function fetchOwnedCatalogItems(userId: number): Promise<CatalogItem[]> {
	const ownedItems: AcademicItem[] = [];
	let pageNumber = 0;
	let totalPages = 1;

	while (pageNumber < totalPages) {
		const page = await fetchJson<PageResponse<AcademicItem>>(
			`academic-items/?page=${pageNumber}&size=${PAGE_SIZE}&sort=publishedAt,desc`,
		);
		ownedItems.push(...page.content.filter((item) => item.studentId === userId));
		totalPages = Math.max(page.totalPages, 0);
		pageNumber += 1;
	}

	const missingImages = ownedItems.filter((item) => !Array.isArray(item.images));
	const fallbackMap = new Map<number, string | null>();

	if (missingImages.length > 0) {
		const results = await Promise.all(
			missingImages.map((item) => fetchFallbackMainImage(item.itemId)),
		);
		missingImages.forEach((item, index) => {
			fallbackMap.set(item.itemId, results[index]);
		});
	}

	return ownedItems.map((item) => ({
		...item,
		mainImageUrl: Array.isArray(item.images)
			? resolveMainImageUrl(item.images)
			: fallbackMap.get(item.itemId) ?? null,
	}));
}
