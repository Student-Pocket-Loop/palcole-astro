import type {
	AcademicItem,
	AcademicItemImage,
	ItemCondition,
	ListingType,
	PageResponse,
	SaleStatus,
} from "../types/market";
import { ApiError } from "./authService";
import { API_BASE_URL } from "./academicItemService";
import { getImageUrl } from "./marketService";
import { withAccessToken } from "./tokenService";

export interface CatalogItem extends AcademicItem {
	mainImageUrl: string | null;
}

export interface UpdateAcademicItemPayload {
	categoryId: number;
	title: string;
	description: string;
	price: number;
	itemCondition: ItemCondition;
	listingType: ListingType;
}

export interface MarketplaceTransaction {
	transactionId: number;
	itemId: number;
	buyerId: number;
	sellerId: number;
	amount: number;
	status: "RESERVADO" | "COMPLETADO" | "CANCELADO";
	createdAt: string | null;
	completedAt: string | null;
	cancelledAt: string | null;
}

interface ErrorBody {
	detail?: string;
	message?: string;
	error?: string;
	errors?: Record<string, string>;
}

const PAGE_SIZE = 20;

const FIELD_LABELS: Record<string, string> = {
	categoryId: "Categoría",
	title: "Título",
	description: "Descripción",
	price: "Precio",
	itemCondition: "Estado de conservación",
	listingType: "Modalidad",
};

async function parseErrorResponse(response: Response): Promise<ApiError> {
	const body = (await response.json().catch(() => null)) as ErrorBody | null;

	if (
		body?.errors &&
		typeof body.errors === "object" &&
		Object.keys(body.errors).length > 0
	) {
		const details = Object.entries(body.errors)
			.map(([field, msg]) => `${FIELD_LABELS[field] ?? field}: ${msg}`)
			.join(" ");
		return new ApiError(details, response.status);
	}

	return new ApiError(
		body?.detail ||
			body?.message ||
			body?.error ||
			`La petición al servidor ha fallado (HTTP ${response.status}).`,
		response.status,
	);
}

async function catalogRequest<T>(
	path: string,
	options: RequestInit & { auth?: boolean } = {},
): Promise<T> {
	const { auth, ...fetchOptions } = options;

	const sendRequest = async (token?: string): Promise<Response> => {
		const headers = new Headers(fetchOptions.headers || {});
		headers.set("Accept", "application/json");
		if (fetchOptions.body && !(fetchOptions.body instanceof FormData)) {
			headers.set("Content-Type", "application/json");
		}
		if (token) {
			headers.set("Authorization", `Bearer ${token}`);
		}

		let response: Response;
		try {
			response = await fetch(`${API_BASE_URL}/${path.replace(/^\/+/, "")}`, {
				...fetchOptions,
				headers,
			});
		} catch {
			throw new Error(
				`No se pudo conectar con el servidor en ${API_BASE_URL}. Comprueba que el backend esté ejecutándose.`,
			);
		}

		if (token && response.status === 401) {
			throw new ApiError("Tu sesión ha caducado. Vuelve a iniciar sesión.", 401);
		}

		return response;
	};

	const response = auth
		? await withAccessToken((token) => sendRequest(token))
		: await sendRequest();

	if (!response.ok) {
		throw await parseErrorResponse(response);
	}

	if (response.status === 204) {
		return null as T;
	}

	try {
		return (await response.json()) as T;
	} catch {
		throw new Error("El servidor ha devuelto una respuesta no válida.");
	}
}

function getSortedMainImageUrl(images: AcademicItemImage[] | undefined): string | null {
	if (!Array.isArray(images) || images.length === 0) return null;
	const sorted = [...images].sort((a, b) => a.position - b.position);
	const firstUrl = sorted[0]?.imageUrl;
	return firstUrl ? getImageUrl(firstUrl) || null : null;
}

async function fetchFallbackMainImage(itemId: number): Promise<string | null> {
	try {
		const images = await catalogRequest<AcademicItemImage[]>(
			`academic-items/${encodeURIComponent(itemId)}/images`,
		);
		return getSortedMainImageUrl(images);
	} catch (error) {
		if (error instanceof ApiError && error.status === 404) {
			return null;
		}
		throw error;
	}
}

export async function fetchOwnedCatalogItems(userId: number): Promise<CatalogItem[]> {
	const ownedItems: AcademicItem[] = [];
	let pageNumber = 0;
	let totalPages = 1;

	while (pageNumber < totalPages) {
		const page = await catalogRequest<PageResponse<AcademicItem>>(
			`academic-items/?page=${pageNumber}&size=${PAGE_SIZE}`,
		);
		ownedItems.push(...page.content.filter((item) => item.studentId === userId));
		totalPages = Math.max(page.totalPages, 0);
		pageNumber += 1;
	}

	const itemsNeedingFallback = ownedItems.filter(
		(item) => !Array.isArray(item.images),
	);
	const fallbackImages = new Map<number, string | null>();

	for (let index = 0; index < itemsNeedingFallback.length; index += 6) {
		const batch = itemsNeedingFallback.slice(index, index + 6);
		const results = await Promise.all(
			batch.map((item) => fetchFallbackMainImage(item.itemId)),
		);
		batch.forEach((item, idx) => {
			fallbackImages.set(item.itemId, results[idx]);
		});
	}

	return ownedItems.map((item) => ({
		...item,
		mainImageUrl: Array.isArray(item.images)
			? getSortedMainImageUrl(item.images)
			: (fallbackImages.get(item.itemId) ?? null),
	}));
}

export function fetchAcademicItemDetail(itemId: number): Promise<AcademicItem> {
	return catalogRequest<AcademicItem>(
		`academic-items/${encodeURIComponent(itemId)}`,
	);
}

export function updateCatalogAcademicItem(
	itemId: number,
	payload: UpdateAcademicItemPayload,
): Promise<AcademicItem> {
	return catalogRequest<AcademicItem>(
		`academic-items/${encodeURIComponent(itemId)}`,
		{
			method: "PUT",
			auth: true,
			body: JSON.stringify(payload),
		},
	);
}

export function deleteCatalogAcademicItem(itemId: number): Promise<void> {
	return catalogRequest<void>(
		`academic-items/${encodeURIComponent(itemId)}`,
		{
			method: "DELETE",
			auth: true,
		},
	);
}

export async function fetchReservedSellerTransactions(
	sellerId: number,
): Promise<Map<number, number>> {
	const transactions = await catalogRequest<MarketplaceTransaction[]>(
		"marketplace-transactions/mine",
		{ auth: true },
	);
	const reservedMap = new Map<number, number>();
	for (const tx of transactions) {
		if (tx.status === "RESERVADO" && tx.sellerId === sellerId) {
			reservedMap.set(tx.itemId, tx.transactionId);
		}
	}
	return reservedMap;
}

export function completeSellerTransaction(
	transactionId: number,
): Promise<MarketplaceTransaction> {
	return catalogRequest<MarketplaceTransaction>(
		`marketplace-transactions/${encodeURIComponent(transactionId)}/complete`,
		{
			method: "POST",
			auth: true,
		},
	);
}

export function cancelSellerTransaction(
	transactionId: number,
): Promise<MarketplaceTransaction> {
	return catalogRequest<MarketplaceTransaction>(
		`marketplace-transactions/${encodeURIComponent(transactionId)}/cancel`,
		{
			method: "POST",
			auth: true,
		},
	);
}

export function formatSaleStatusLabel(status: SaleStatus): string {
	switch (status) {
		case "DISPONIBLE":
			return "En venta";
		case "RESERVADO":
			return "Reservado";
		case "ENTREGADO":
			return "Entregado";
	}
}
