import type { SellerReview } from "../types/academicItem";
import type {
	CreateReviewPayload,
	MarketplaceTransactionDTO,
} from "../types/purchases";
import { API_BASE_URL } from "./academicItemService";
import { ApiError } from "./authService";
import { withAccessToken } from "./tokenService";

interface ErrorBody {
	detail?: string;
	message?: string;
	error?: string;
	errors?: Record<string, string>;
}

export class PurchasesApiError extends Error {
	constructor(
		message: string,
		public status: number,
	) {
		super(message);
		this.name = "PurchasesApiError";
	}
}

async function parseErrorMessage(response: Response): Promise<string> {
	const body = (await response.json().catch(() => null)) as ErrorBody | null;

	if (body?.errors && typeof body.errors === "object") {
		const details = Object.values(body.errors).filter(Boolean).join(" ");
		if (details) return details;
	}

	return (
		body?.detail ||
		body?.message ||
		body?.error ||
		`La petición al servidor ha fallado (HTTP ${response.status}).`
	);
}

async function authenticatedRequest<T>(
	path: string,
	options: RequestInit = {},
): Promise<T> {
	const response = await withAccessToken(async (token) => {
		const headers = new Headers(options.headers || {});
		headers.set("Accept", "application/json");
		headers.set("Authorization", `Bearer ${token}`);

		if (options.body) {
			headers.set("Content-Type", "application/json");
		}

		let res: Response;

		try {
			res = await fetch(`${API_BASE_URL}/${path.replace(/^\/+/, "")}`, {
				...options,
				headers,
			});
		} catch {
			throw new Error(
				`No se pudo conectar con el backend en ${API_BASE_URL}. Comprueba que el servidor esté ejecutándose.`,
			);
		}

		if (res.status === 401) {
			throw new ApiError("La sesión ha caducado.", 401);
		}

		return res;
	});

	if (!response.ok) {
		const message = await parseErrorMessage(response);
		throw new PurchasesApiError(message, response.status);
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

export function getMyTransactions(): Promise<MarketplaceTransactionDTO[]> {
	return authenticatedRequest<MarketplaceTransactionDTO[]>(
		"marketplace-transactions/mine",
	);
}

export function getTransactionById(
	transactionId: number | string,
): Promise<MarketplaceTransactionDTO> {
	return authenticatedRequest<MarketplaceTransactionDTO>(
		`marketplace-transactions/${encodeURIComponent(transactionId)}`,
	);
}

export function createTransactionReview(
	payload: CreateReviewPayload,
): Promise<SellerReview> {
	return authenticatedRequest<SellerReview>("reviews/", {
		method: "POST",
		body: JSON.stringify(payload),
	});
}
