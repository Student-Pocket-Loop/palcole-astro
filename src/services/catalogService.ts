import type {
	AcademicItem,
	AcademicItemImage,
	ItemCondition,
	ListingType,
	PageResponse,
} from '../types/market';
import { API_BASE_URL } from './academicItemService';
import { ApiError } from './authService';
import { getImageUrl } from './marketService';
import { withAccessToken } from './tokenService';

export interface CatalogItem extends AcademicItem {
	mainImageUrl: string | null;
}

export interface UpdateCatalogItemPayload {
	categoryId: number;
	title: string;
	description: string;
	price: number;
	itemCondition: ItemCondition;
	listingType: ListingType;
}

interface ErrorResponseBody {
	detail?: string;
	message?: string;
	error?: string;
	errors?: Record<string, string>;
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

async function parseErrorResponse(response: Response): Promise<ApiError> {
	const body = (await response.json().catch(() => null)) as ErrorResponseBody | null;

	if (body?.errors && Object.keys(body.errors).length > 0) {
		const details = Object.values(body.errors).join(' ');
		return new ApiError(details, response.status);
	}

	const rawMessage =
		body?.detail ||
		body?.message ||
		body?.error ||
		`La petición al servidor ha fallado (HTTP ${response.status}).`;

	if (
		response.status === 409 ||
		/foreign key|constraint|transacci|review|reseñ/i.test(rawMessage)
	) {
		return new ApiError(
			'No se puede eliminar este artículo porque tiene una transacción o conversación asociada.',
			response.status,
		);
	}

	return new ApiError(rawMessage, response.status);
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
		throw await parseErrorResponse(response);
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

export function updateCatalogItem(
	itemId: number,
	payload: UpdateCatalogItemPayload,
): Promise<CatalogItem> {
	return withAccessToken(async (token) => {
		let response: Response;
		try {
			response = await fetch(
				`${API_BASE_URL}/academic-items/${encodeURIComponent(itemId)}`,
				{
					method: 'PUT',
					headers: {
						Accept: 'application/json',
						'Content-Type': 'application/json',
						Authorization: `Bearer ${token}`,
					},
					body: JSON.stringify(payload),
				},
			);
		} catch {
			throw new Error('No se ha podido conectar con el servidor.');
		}

		if (!response.ok) {
			throw await parseErrorResponse(response);
		}

		const updated = (await response.json()) as AcademicItem;
		return {
			...updated,
			mainImageUrl: resolveMainImageUrl(updated.images),
		};
	});
}

export function deleteCatalogItem(itemId: number): Promise<void> {
	return withAccessToken(async (token) => {
		let response: Response;
		try {
			response = await fetch(
				`${API_BASE_URL}/academic-items/${encodeURIComponent(itemId)}`,
				{
					method: 'DELETE',
					headers: {
						Accept: 'application/json',
						Authorization: `Bearer ${token}`,
					},
				},
			);
		} catch {
			throw new Error('No se ha podido conectar con el servidor.');
		}

		if (!response.ok) {
			throw await parseErrorResponse(response);
		}
	});
}
