import type {
    EnrichedSale,
    MarketplaceSaleTransaction,
    SaleBuyer,
    SaleProduct,
    SaleReviewSummary,
} from "../types/sales";
import {
    API_BASE_URL,
    fetchAcademicItem,
    fetchPublicSeller,
    fetchSellerReviews,
} from "./academicItemService";
import { ApiError } from "./authService";
import { getImageUrl } from "./marketService";
import { withAccessToken } from "./tokenService";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function requiredInteger(value: unknown, field: string): number {
    const parsed = typeof value === "number" ? value : Number(value);
    if (!Number.isSafeInteger(parsed)) {
        throw new Error(`El backend devolvió un campo ${field} no válido.`);
    }
    return parsed;
}

async function parseErrorMessage(response: Response): Promise<string> {
    try {
        const body = (await response.json()) as Record<string, unknown>;
        const detail = body.detail ?? body.message ?? body.error;
        if (typeof detail === "string" && detail.trim()) {
            return detail.trim();
        }
    } catch {
        // Response is not JSON
    }
    return `El backend respondió con un error (${response.status}).`;
}

async function authenticatedApiRequest<T>(
    path: string,
    options: RequestInit = {},
): Promise<T> {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;

    return withAccessToken(async (token) => {
        const headers = new Headers(options.headers);
        headers.set("Accept", "application/json");
        headers.set("Authorization", `Bearer ${token}`);
        if (options.body && !headers.has("Content-Type")) {
            headers.set("Content-Type", "application/json");
        }

        let response: Response;
        try {
            response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
                ...options,
                headers,
            });
        } catch {
            throw new Error(
                "No se pudo conectar con el backend. Comprueba la conexión e inténtalo de nuevo.",
            );
        }

        if (!response.ok) {
            const message = await parseErrorMessage(response);
            throw new ApiError(message, response.status);
        }

        if (response.status === 204) {
            return undefined as T;
        }

        try {
            return (await response.json()) as T;
        } catch {
            throw new Error("El backend devolvió una respuesta no válida.");
        }
    });
}

export function parseMarketplaceTransaction(
    value: unknown,
): MarketplaceSaleTransaction {
    if (!isRecord(value)) {
        throw new Error("El backend devolvió una transacción no válida.");
    }

    const status = value.status;
    if (status !== "RESERVADO" && status !== "COMPLETADO" && status !== "CANCELADO") {
        throw new Error("El backend devolvió un estado de transacción no válido.");
    }

    const amount = Number(value.amount);
    if (!Number.isFinite(amount)) {
        throw new Error("El backend devolvió un importe no válido.");
    }

    return {
        transactionId: requiredInteger(value.transactionId, "transactionId"),
        itemId: requiredInteger(value.itemId, "itemId"),
        buyerId: requiredInteger(value.buyerId, "buyerId"),
        sellerId: requiredInteger(value.sellerId, "sellerId"),
        amount,
        status,
        createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
        completedAt: typeof value.completedAt === "string" ? value.completedAt : null,
        cancelledAt: typeof value.cancelledAt === "string" ? value.cancelledAt : null,
    };
}

export async function fetchMyTransactions(): Promise<MarketplaceSaleTransaction[]> {
    const data = await authenticatedApiRequest<unknown>(
        "/marketplace-transactions/mine",
    );

    if (!Array.isArray(data)) {
        throw new Error("El backend devolvió una lista de transacciones no válida.");
    }

    return data.map(parseMarketplaceTransaction);
}

export async function completeSaleTransaction(
    transactionId: number,
): Promise<MarketplaceSaleTransaction> {
    const data = await authenticatedApiRequest<unknown>(
        `/marketplace-transactions/${encodeURIComponent(String(transactionId))}/complete`,
        { method: "POST" },
    );

    return parseMarketplaceTransaction(data);
}

export async function fetchVisibleUserReviews(
    userId: number,
): Promise<SaleReviewSummary[]> {
    try {
        const reviews = await fetchSellerReviews(userId);
        if (!Array.isArray(reviews)) return [];

        return reviews
            .filter((review) => review.deletedAt === null || review.deletedAt === undefined)
            .map((review) => ({ rating: Number(review.rating) }))
            .filter(({ rating }) => Number.isInteger(rating) && rating >= 1 && rating <= 5);
    } catch {
        return [];
    }
}

function extractMainImageUrl(imagesValue: unknown): string | null {
    if (!Array.isArray(imagesValue)) return null;

    const firstImage = imagesValue
        .filter(isRecord)
        .sort((left, right) => Number(left.position ?? 0) - Number(right.position ?? 0))
        .find((image) => typeof image.imageUrl === "string" && Boolean(getImageUrl(image.imageUrl)));

    if (!firstImage || typeof firstImage.imageUrl !== "string") return null;

    const resolved = getImageUrl(firstImage.imageUrl);
    return resolved || null;
}

async function fetchProductSummary(itemId: number): Promise<SaleProduct> {
    try {
        const item = await fetchAcademicItem(String(itemId));
        const title = typeof item.title === "string" ? item.title.trim() || null : null;
        let imageUrl = extractMainImageUrl(item.images);

        if (!imageUrl) {
            try {
                const response = await fetch(
                    `${API_BASE_URL}/academic-items/${encodeURIComponent(String(itemId))}/images`,
                    { headers: { Accept: "application/json" } },
                );
                if (response.ok) {
                    const images = (await response.json()) as unknown;
                    imageUrl = extractMainImageUrl(images);
                }
            } catch {
                // No fallback images available
            }
        }

        return { title, imageUrl };
    } catch {
        return { title: null, imageUrl: null };
    }
}

async function fetchBuyerSummary(buyerId: number): Promise<SaleBuyer> {
    try {
        const buyer = await fetchPublicSeller(buyerId);
        const username = typeof buyer.username === "string"
            ? buyer.username.trim() || null
            : null;
        return { username };
    } catch {
        return { username: null };
    }
}

export async function enrichSales(
    transactions: MarketplaceSaleTransaction[],
): Promise<EnrichedSale[]> {
    const products = new Map<number, Promise<SaleProduct>>();
    const buyers = new Map<number, Promise<SaleBuyer>>();

    return Promise.all(
        transactions.map(async (transaction) => {
            let productPromise = products.get(transaction.itemId);
            if (!productPromise) {
                productPromise = fetchProductSummary(transaction.itemId);
                products.set(transaction.itemId, productPromise);
            }

            let buyerPromise = buyers.get(transaction.buyerId);
            if (!buyerPromise) {
                buyerPromise = fetchBuyerSummary(transaction.buyerId);
                buyers.set(transaction.buyerId, buyerPromise);
            }

            const [product, buyer] = await Promise.all([productPromise, buyerPromise]);
            return { transaction, product, buyer };
        }),
    );
}
