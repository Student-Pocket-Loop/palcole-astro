import type {
	PromotionCategory,
	PromotionFilters,
	PromotionPage,
} from '../types/promotion';

interface PageResponse<T> {
	content: T[];
	last: boolean;
}

const configuredApiUrl = import.meta.env.PUBLIC_API_URL
	.trim()
	.replace(/\/+$/, '');
const API_BASE_URL = /\/api\/v1$/i.test(configuredApiUrl)
	? configuredApiUrl
	: `${configuredApiUrl}`;

async function request<T>(path: string): Promise<T> {
	let response: Response;
	try {
		response = await fetch(`${API_BASE_URL}${path}`, {
			headers: { Accept: 'application/json' },
		});
	} catch {
		throw new Error(`No se pudo conectar con el backend en ${API_BASE_URL}. Comprueba que Spring esté ejecutándose.`);
	}

	if (!response.ok) {
		throw new Error(`La petición al servidor ha fallado (HTTP ${response.status}).`);
	}

	try {
		return await response.json() as T;
	} catch {
		throw new Error('El servidor ha devuelto una respuesta no válida.');
	}
}

export function getPromotions(filters: PromotionFilters): Promise<PromotionPage> {
	const params = new URLSearchParams({
		page: String(filters.page),
		size: String(filters.size),
		sort: filters.sort,
	});

	if (filters.minDiscountPercentage !== undefined) {
		params.set('minDiscountPercentage', String(filters.minDiscountPercentage));
	}
	if (filters.categoryId !== undefined) {
		params.set('categoryId', String(filters.categoryId));
	}

	return request<PromotionPage>(`/promotions/?${params.toString()}`);
}

export async function getPromotionCategories(): Promise<PromotionCategory[]> {
	const categories: PromotionCategory[] = [];
	let page = 0;
	let last = false;

	while (!last) {
		const response = await request<PageResponse<PromotionCategory>>(
			`/categories/?page=${page}&size=100&sort=categoryId,asc`,
		);
		categories.push(...response.content);
		last = response.last;
		page += 1;
	}

	return categories;
}
