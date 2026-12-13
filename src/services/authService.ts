import type {
    AuthCredentials,
    RegisterCredentials,
    AuthResponse,
    User,
    ApiErrorResponse
} from "../types/auth";

const AUTH_API_URL = (
    import.meta.env.PUBLIC_AUTH_API_URL ||
    "http://localhost:8080/api/v1/auth"
).trim().replace(/\/+$/, "");

export class ApiError extends Error {
    constructor(
        message: string,
        public status: number
    ) {
        super(message);
        this.name = "ApiError";
    }
}

async function request<T>(
    endpoint: string,
    options: RequestInit
): Promise<T> {
    if (!AUTH_API_URL) {
        throw new Error("La URL del backend no está configurada.");
    }

    const headers = new Headers(options.headers);

    headers.set("Accept", "application/json");

    if (options.body) {
        headers.set("Content-Type", "application/json");
    }

    let response: Response;

    try {
        response = await fetch(
            `${AUTH_API_URL}${endpoint}`,
            {
                ...options,
                headers
            }
        );
    } catch {
        throw new Error(
            "No se ha podido conectar con el servidor."
        );
    }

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

    return await response.json().catch(() => null) as T;
}

export function register(
    credentials: RegisterCredentials
): Promise<User> {
    return request<User>("/register", {
        method: "POST",
        body: JSON.stringify(credentials)
    });
}

export function login(
    credentials: AuthCredentials
): Promise<AuthResponse> {
    return request<AuthResponse>("/login", {
        method: "POST",
        body: JSON.stringify(credentials)
    });
}

export async function getMyProfile(
    accessToken: string
): Promise<User> {
    const user = await request<User>("/me", {
        method: "GET",
        headers: {
            Authorization: `Bearer ${accessToken}`
        }
    });

    if (!user || typeof user.userId !== "number") {
        throw new ApiError("Sesión no válida.", 401);
    }

    return user;
}

export function refreshAccessToken(
    refreshToken: string
): Promise<AuthResponse> {
    return request<AuthResponse>("/refresh", {
        method: "POST",
        body: JSON.stringify({ refreshToken })
    });
}

export function getErrorMessage(error: unknown): string {
    if (error instanceof ApiError) {
        switch (error.status) {
            case 400:
                return "Comprueba los datos introducidos.";
            case 401:
                return "Credenciales incorrectas o sesión caducada.";
            case 403:
                return "No tienes permiso para realizar esta acción.";
            case 409:
                return "El usuario o correo electrónico ya existe.";
            case 429:
                return "Demasiados intentos. Inténtalo más tarde.";
            default:
                return "Se ha producido un error en el servidor.";
        }
    }

    if (error instanceof Error) {
        return error.message;
    }

    return "Se ha producido un error inesperado.";
}
