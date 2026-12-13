import type { ListingType, SaleStatus } from "./market";

export type ConversationRole = "COMPRA" | "VENTA";

export type ConversationFilter = "all" | "buy" | "sell";

export interface ChatUser {
    userId: number;
    username: string;
}

export interface ChatItem {
    itemId: number;
    title: string | null;
    price: number | null;
    listingType: ListingType | null;
    saleStatus: SaleStatus | null;
    imageUrl: string | null;
}

export interface ChatMessage {
    messageId: number;
    conversationId?: number;
    senderId: number;
    content: string;
    sentAt: string;
}

export interface ConversationSummary {
    conversationId: number;
    itemId: number;
    buyerId: number;
    sellerId: number;
    role: ConversationRole;
    startedAt: string | null;
    otherUser: ChatUser | null;
    item: ChatItem;
    lastMessage: ChatMessage | null;
}
