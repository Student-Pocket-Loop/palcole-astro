import type {
	AcademicItem,
	Category,
	Conversation,
	CurrentUser,
	MarketplaceTransaction,
	PublicSeller,
	SellerReview,
} from '../types/academicItem';
import type { User } from '../types/auth';
import { ApiError } from './authService';
import { getCurrentUser as getAuthenticatedUser, getSession, withAccessToken } from './tokenService';

export const API_BASE_URL = (
    import.meta.env.PUBLIC_API_URL ||
    "http://localhost:8080/api/v1"
).replace(/\/+$/, "");

export class AcademicItemApiError extends Error {
	constructor(message: string, public status: number) {
		super(message);
		this.name = 'AcademicItemApiError';
	}
}

type RequestOptions = RequestInit & { auth?: boolean };

async function request<T>(
    path: string,
    options: RequestOptions = {}
): Promise<T> {
    const { auth, ...fetchOptions } = options;

    const sendRequest = async (token?: string): Promise<Response> => {
        const headers = new Headers(fetchOptions.headers || {});

        headers.set("Accept", "application/json");

        if (fetchOptions.body) {
            headers.set("Content-Type", "application/json");
        }

        if (token) {
            headers.set("Authorization", `Bearer ${token}`);
        }

        try {
            const response = await fetch(
                `${API_BASE_URL}/${path.replace(/^\/+/, "")}`,
                { ...fetchOptions, headers }
            );

            if (token && response.status === 401) {
                throw new ApiError("La sesión ha caducado.", 401);
            }

            return response;

        } catch (error) {
            if (error instanceof ApiError) throw error;

            throw new Error(
                `No se pudo conectar con el backend en ${API_BASE_URL}. Comprueba la URL y que Spring esté ejecutándose.`
            );
        }
    };

    const response = auth
        ? await withAccessToken((token) => sendRequest(token))
        : await sendRequest();

    if (!response.ok) {
        throw new AcademicItemApiError(
            `La petición al servidor ha fallado (HTTP ${response.status}).`,
            response.status
        );
    }

    if (response.status === 204) {
        return null as T;
    }

    try {
        return await response.json() as T;
    } catch {
        throw new Error(
            "El servidor ha devuelto una respuesta no válida."
        );
    }
}

export function hasAccessToken(): boolean {
	return Boolean(getSession());
}

export async function fetchAcademicItem(
    itemId: string
): Promise<AcademicItem> {
    return request<AcademicItem>(
        `/academic-items/${encodeURIComponent(itemId)}`
    );
}

export async function fetchCurrentUser(): Promise<CurrentUser> {
	if (!getSession()) throw new ApiError('No hay una sesión activa. Inicia sesión para realizar esta acción.', 401);
	const user: User | null = await getAuthenticatedUser();
	if (!user || !Number.isInteger(Number(user.userId))) {
		throw new Error('La respuesta de auth/me no contiene un userId válido.');
	}
	return user;
}

export function fetchCategory(categoryId: number | string): Promise<Category> {
	return request<Category>(`categories/${encodeURIComponent(categoryId)}`);
}

export function fetchPublicSeller(studentId: number | string): Promise<PublicSeller> {
	return request<PublicSeller>(`users/public/${encodeURIComponent(studentId)}`);
}

export function fetchSellerReviews(studentId: number | string): Promise<SellerReview[]> {
	return request<SellerReview[]>(`reviews/users/${encodeURIComponent(studentId)}`);
}

export function createSellerReview(
	transactionId: number | string,
	rating: number,
	comment: string,
): Promise<SellerReview> {
	return request<SellerReview>('reviews/', {
		method: 'POST',
		auth: true,
		body: JSON.stringify({ transactionId: Number(transactionId), rating, comment }),
	});
}

export async function isAcademicItemFavorite(
	userId: number | string,
	itemId: number | string,
): Promise<boolean> {
	try {
		await request<unknown>(
			`favorite-items/${encodeURIComponent(userId)}/${encodeURIComponent(itemId)}`,
			{ auth: true },
		);
		return true;
	} catch (error) {
		if (error instanceof AcademicItemApiError && error.status === 404) return false;
		throw error;
	}
}

export function addAcademicItemFavorite(userId: number | string, itemId: number | string): Promise<unknown> {
	return request<unknown>('favorite-items/', {
		method: 'POST',
		auth: true,
		body: JSON.stringify({ userId, itemId }),
	});
}

export function removeAcademicItemFavorite(userId: number | string, itemId: number | string): Promise<unknown> {
	return request<unknown>(
		`favorite-items/${encodeURIComponent(userId)}/${encodeURIComponent(itemId)}`,
		{ method: 'DELETE', auth: true },
	);
}

export function createConversation(itemId: number | string, buyerId: number | string): Promise<Conversation> {
	return request<Conversation>('conversations/', {
		method: 'POST',
		auth: true,
		body: JSON.stringify({ itemId, buyerId }),
	});
}

export function fetchMyMarketplaceTransactions(): Promise<MarketplaceTransaction[]> {
	return request<MarketplaceTransaction[]>('marketplace-transactions/mine', { auth: true });
}

export function completeMarketplaceTransaction(transactionId: number | string): Promise<MarketplaceTransaction> {
	return request<MarketplaceTransaction>(
		`marketplace-transactions/${encodeURIComponent(transactionId)}/complete`,
		{ method: 'POST', auth: true },
	);
}

export function reserveAcademicItem(itemId: number | string): Promise<MarketplaceTransaction> {
	return request<MarketplaceTransaction>(
		`marketplace-transactions/items/${encodeURIComponent(itemId)}/reserve`,
		{ method: 'POST', auth: true },
	);
}
