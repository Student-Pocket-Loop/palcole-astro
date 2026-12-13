import type {
    AuthResponse,
    Session,
    User
} from "../types/auth";

import {
    ApiError,
    refreshAccessToken,
    getMyProfile
} from "./authService";

const SESSION_KEY = "palcole_session";

let refreshPromise: Promise<Session> | null = null;

export function saveSession(tokens: AuthResponse): Session {
    if (
        !tokens?.access_token ||
        !tokens?.refresh_token ||
        !Number.isFinite(tokens.expires_in) ||
        tokens.expires_in <= 0
    ) {
        throw new Error("El servidor ha devuelto una sesión no válida.");
    }

    const session: Session = {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt: Date.now() + tokens.expires_in * 1000
    };

    sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify(session)
    );

    return session;
}

export function getSession(): Session | null {
    const storedSession = sessionStorage.getItem(SESSION_KEY);

    if (!storedSession) return null;

    try {
        const session = JSON.parse(storedSession) as Session;

        if (
            typeof session.accessToken !== "string" ||
            typeof session.refreshToken !== "string" ||
            !session.accessToken ||
            !session.refreshToken ||
            !Number.isFinite(session.expiresAt)
        ) {
            clearSession();
            return null;
        }

        return session;
    } catch {
        clearSession();
        return null;
    }
}

export function clearSession(): void {
    sessionStorage.removeItem(SESSION_KEY);
}

export async function renewSession(): Promise<Session> {
    if (refreshPromise) return refreshPromise;

    const session = getSession();

    if (!session) {
        throw new ApiError("No hay una sesión activa.", 401);
    }

    const originalSession = sessionStorage.getItem(SESSION_KEY);

    refreshPromise = (async () => {
        try {
            const tokens = await refreshAccessToken(
                session.refreshToken
            );

            if (
                sessionStorage.getItem(SESSION_KEY) !== originalSession
            ) {
                throw new Error("La sesión ha cambiado.");
            }

            return saveSession(tokens);
        } catch (error) {
            if (
                error instanceof ApiError &&
                [400, 401, 403].includes(error.status) &&
                sessionStorage.getItem(SESSION_KEY) === originalSession
            ) {
                clearSession();
            }

            throw error;
        }
    })();

    try {
        return await refreshPromise;
    } finally {
        refreshPromise = null;
    }
}

export async function getValidAccessToken(): Promise<string> {
    const session = getSession();

    if (!session) {
        throw new ApiError("No hay una sesión activa.", 401);
    }

    if (Date.now() >= session.expiresAt - 30000) {
        const renewedSession = await renewSession();

        return renewedSession.accessToken;
    }

    return session.accessToken;
}

export async function withAccessToken<T>(
    operation: (token: string) => Promise<T>
): Promise<T> {
    const token = await getValidAccessToken();

    try {
        return await operation(token);
    } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
            const session = await renewSession();

            try {
                return await operation(session.accessToken);
            } catch (retryError) {
                if (
                    retryError instanceof ApiError &&
                    retryError.status === 401 &&
                    getSession()?.accessToken === session.accessToken
                ) {
                    clearSession();
                }

                throw retryError;
            }
        }

        throw error;
    }
}

export async function getCurrentUser(): Promise<User | null> {
    if (!getSession()) return null;

    return withAccessToken(getMyProfile);
}

export function logout(): void {
    clearSession();

    window.location.replace("/auth");
}

export async function requireUser(): Promise<User | null> {
    try {
        const user = await getCurrentUser();

        if (user) return user;
    } catch (error) {
        if (getSession()) throw error;
    }

    window.location.replace("/auth");

    return null;
}
