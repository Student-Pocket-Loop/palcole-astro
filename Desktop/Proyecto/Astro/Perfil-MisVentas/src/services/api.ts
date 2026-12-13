export const API_BASE_URL = (
    import.meta.env.PUBLIC_API_URL || "http://localhost:8080/api/v1"
).replace(/\/+$/, "");

export const AUTH_API_URL = (
    import.meta.env.PUBLIC_AUTH_API_URL || `${API_BASE_URL}/auth`
).replace(/\/+$/, "");

export const LOGIN_ROUTE = "/auth";

const SESSION_KEY = "palcole_session";

export interface StoredSession {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
}

interface RefreshResponse {
    access_token?: unknown;
    refresh_token?: unknown;
    expires_in?: unknown;
}

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status?: number,
    ) {
        super(message);
        this.name = "ApiError";
    }
}

let refreshPromise: Promise<string> | null = null;

export function getStoredSession(): StoredSession | null {
    try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<StoredSession>;
        if (
            typeof parsed.accessToken === "string" &&
            typeof parsed.refreshToken === "string" &&
            parsed.accessToken.trim() &&
            parsed.refreshToken.trim() &&
            typeof parsed.expiresAt === "number" &&
            Number.isFinite(parsed.expiresAt)
        ) {
            return {
                accessToken: parsed.accessToken.trim(),
                refreshToken: parsed.refreshToken.trim(),
                expiresAt: parsed.expiresAt,
            };
        }
        sessionStorage.removeItem(SESSION_KEY);
        return null;
    } catch {
        return null;
    }
}

export function hasStoredSession(): boolean {
    return Boolean(getStoredSession());
}

export function clearStoredSession(): void {
    try {
        sessionStorage.removeItem(SESSION_KEY);
    } catch {
        // Ignore storage restrictions
    }
}

function saveStoredSession(session: StoredSession): void {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

async function refreshSessionToken(): Promise<string> {
    if (refreshPromise) return refreshPromise;

    const current = getStoredSession();
    if (!current) {
        throw new ApiError("No hay una sesión activa.", 401);
    }

    const originalRaw = sessionStorage.getItem(SESSION_KEY);

    refreshPromise = (async () => {
        let response: Response;
        try {
            response = await fetch(`${AUTH_API_URL}/refresh`, {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ refreshToken: current.refreshToken }),
            });
        } catch {
            throw new ApiError("No se pudo conectar con el backend. Comprueba la conexión e inténtalo de nuevo.");
        }

        if (!response.ok) {
            if ([400, 401, 403].includes(response.status) && sessionStorage.getItem(SESSION_KEY) === originalRaw) {
                clearStoredSession();
            }
            throw new ApiError("Tu sesión ha caducado. Inicia sesión de nuevo.", response.status);
        }

        const data = (await response.json().catch(() => null)) as RefreshResponse | null;
        if (
            !data ||
            typeof data.access_token !== "string" ||
            typeof data.refresh_token !== "string" ||
            typeof data.expires_in !== "number" ||
            !Number.isFinite(data.expires_in) ||
            data.expires_in <= 0
        ) {
            throw new ApiError("El servidor devolvió una sesión no válida.", 401);
        }

        const nextSession: StoredSession = {
            accessToken: data.access_token.trim(),
            refreshToken: data.refresh_token.trim(),
            expiresAt: Date.now() + data.expires_in * 1000,
        };

        if (sessionStorage.getItem(SESSION_KEY) === originalRaw) {
            saveStoredSession(nextSession);
        }

        return nextSession.accessToken;
    })();

    try {
        return await refreshPromise;
    } finally {
        refreshPromise = null;
    }
}

export async function getValidAccessToken(): Promise<string> {
    const session = getStoredSession();
    if (!session) {
        throw new ApiError("No hay una sesión activa.", 401);
    }

    if (Date.now() >= session.expiresAt - 30_000) {
        return refreshSessionToken();
    }

    return session.accessToken;
}

async function parseErrorMessage(response: Response): Promise<string> {
    try {
        const body = (await response.json()) as Record<string, unknown>;
        const detail = body.detail ?? body.message ?? body.error;
        if (typeof detail === "string" && detail.trim()) {
            return detail.trim();
        }
    } catch {
        // Response was not JSON
    }
    return `El backend respondió con un error (${response.status}).`;
}

async function fetchJson<T>(url: string, token: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers);
    headers.set("Accept", "application/json");
    headers.set("Authorization", `Bearer ${token}`);
    if (options.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
    }

    let response: Response;
    try {
        response = await fetch(url, {
            ...options,
            headers,
        });
    } catch {
        throw new ApiError("No se pudo conectar con el backend. Comprueba la conexión e inténtalo de nuevo.");
    }

    if (!response.ok) {
        const message = await parseErrorMessage(response);
        throw new ApiError(message, response.status);
    }

    if (response.status === 204) {
        return null as T;
    }

    try {
        return (await response.json()) as T;
    } catch {
        throw new ApiError("El backend devolvió una respuesta que no es válida.");
    }
}

export async function authenticatedRequest<T>(
    url: string,
    options: RequestInit = {},
): Promise<T> {
    const token = await getValidAccessToken();

    try {
        return await fetchJson<T>(url, token, options);
    } catch (error) {
        if (error instanceof ApiError && error.status === 401 && getStoredSession()) {
            const renewedToken = await refreshSessionToken();
            return fetchJson<T>(url, renewedToken, options);
        }
        throw error;
    }
}

export function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return authenticatedRequest<T>(`${API_BASE_URL}${normalizedPath}`, options);
}

export function authRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return authenticatedRequest<T>(`${AUTH_API_URL}${normalizedPath}`, options);
}
