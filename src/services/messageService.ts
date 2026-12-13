import type {
    ChatMessage,
    ConversationSummary,
} from "../types/messaging";
import { API_BASE_URL } from "./academicItemService";
import { withAccessToken } from "./tokenService";

export class MessageApiError extends Error {
    constructor(
        message: string,
        public status: number
    ) {
        super(message);
        this.name = "MessageApiError";
    }
}

/** Prepara un borrador de quedada para que el comprador lo revise en el buzón. */
export function saveMeetingDraft(userId: number | string, conversationId: number | string, draft: string): void {
    sessionStorage.setItem(`palcole-meeting-${userId}-${conversationId}`, draft);
}

/** Recupera el borrador de la conversación al abrirla por primera vez en esta pestaña. */
export function takeMeetingDraft(userId: number | string, conversationId: number | string): string {
    const key = `palcole-meeting-${userId}-${conversationId}`;
    const draft = sessionStorage.getItem(key) || "";
    if (draft) sessionStorage.removeItem(key);
    return draft;
}

type RequestOptions = Omit<RequestInit, "headers"> & {
    headers?: HeadersInit;
};

async function request<T>(
    path: string,
    options: RequestOptions = {}
): Promise<T> {
    const response = await withAccessToken(async (token) => {
        const headers = new Headers(options.headers || {});

        headers.set("Accept", "application/json");
        headers.set("Authorization", `Bearer ${token}`);

        if (options.body) {
            headers.set("Content-Type", "application/json");
        }

        try {
            return await fetch(
                `${API_BASE_URL}/${path.replace(/^\/+/, "")}`,
                { ...options, headers }
            );
        } catch {
            throw new Error(
                `No se pudo conectar con el backend en ${API_BASE_URL}. Comprueba que Spring esté ejecutándose.`
            );
        }
    });

    if (!response.ok) {
        throw new MessageApiError(
            response.status === 403
                ? "No tienes permiso para acceder a esta conversación."
                : `La petición al servidor ha fallado (HTTP ${response.status}).`,
            response.status
        );
    }

    if (response.status === 204) {
        return null as T;
    }

    try {
        return await response.json() as T;
    } catch {
        throw new Error("El servidor ha devuelto una respuesta no válida.");
    }
}

export function getMyConversations(): Promise<ConversationSummary[]> {
    return request<ConversationSummary[]>("conversations/mine");
}

export function getConversationMessages(
    conversationId: number | string,
    afterMessageId?: number | null
): Promise<ChatMessage[]> {
    const params = new URLSearchParams();

    if (afterMessageId != null && afterMessageId > 0) {
        params.set("afterMessageId", String(afterMessageId));
    }

    const query = params.toString();

    return request<ChatMessage[]>(
        `conversations/${encodeURIComponent(conversationId)}/messages${query ? `?${query}` : ""}`
    );
}

export function sendMessage(
    conversationId: number | string,
    senderId: number | string,
    content: string
): Promise<ChatMessage> {
    return request<ChatMessage>("messages/", {
        method: "POST",
        body: JSON.stringify({
            conversationId: Number(conversationId),
            senderId: Number(senderId),
            content,
        }),
    });
}
