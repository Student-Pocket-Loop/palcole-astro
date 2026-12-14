import { API_BASE_URL, API_ENDPOINTS } from "../config/api";
import type {
    ApiErrorResponse,
    ChangePasswordRequest,
    UpdateOwnProfileRequest,
    UserProfileDetails
} from "../types/auth";
import { ApiError } from "./authService";
import { withAccessToken } from "./tokenService";

async function requestWithAuth<T>(
    endpoint: string,
    options: RequestInit = {}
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
            res = await fetch(`${API_BASE_URL}${endpoint}`, {
                ...options,
                headers
            });
        } catch {
            throw new Error("No se ha podido conectar con el servidor.");
        }

        if (res.status === 401) {
            throw new ApiError("La sesión ha caducado.", 401);
        }

        return res;
    });

    if (!response.ok) {
        const error: ApiErrorResponse =
            await response.json().catch(() => ({}));

        throw new ApiError(
            error.detail ||
            error.message ||
            error.error ||
            `Error HTTP ${response.status}`,
            response.status
        );
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return await response.json() as T;
}

export function getUserProfileDetails(
    userId: number
): Promise<UserProfileDetails> {
    return requestWithAuth<UserProfileDetails>(
        API_ENDPOINTS.user(userId),
        { method: "GET" }
    );
}

export function updateOwnProfile(
    userId: number,
    payload: UpdateOwnProfileRequest
): Promise<UserProfileDetails> {
    return requestWithAuth<UserProfileDetails>(
        API_ENDPOINTS.user(userId),
        {
            method: "PUT",
            body: JSON.stringify(payload)
        }
    );
}

export function changeOwnPassword(
    payload: ChangePasswordRequest
): Promise<void> {
    return requestWithAuth<void>(
        API_ENDPOINTS.changePassword,
        {
            method: "PUT",
            body: JSON.stringify(payload)
        }
    );
}
