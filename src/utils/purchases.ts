import type { AcademicItem } from "../types/academicItem";
import type {
	MarketplaceTransactionDTO,
	MarketplaceTransactionStatus,
	PurchaseCounts,
	PurchaseFilter,
	PurchaseItemView,
	PurchaseSummaryStats,
} from "../types/purchases";
import { API_BASE_URL } from "../services/academicItemService";

const FILTER_MAP: Record<string, PurchaseFilter> = {
	todas: "todas",
	"en-curso": "en-curso",
	completadas: "completadas",
	canceladas: "canceladas",
};

const FILTER_STATUS_MAP: Record<
	Exclude<PurchaseFilter, "todas">,
	MarketplaceTransactionStatus
> = {
	"en-curso": "RESERVADO",
	completadas: "COMPLETADO",
	canceladas: "CANCELADO",
};

export function parsePurchaseFilter(raw: string | null): PurchaseFilter {
	if (!raw) return "todas";
	const normalized = raw.trim().toLowerCase();
	return FILTER_MAP[normalized] ?? "todas";
}

export function getFilterHref(filter: PurchaseFilter): string {
	return filter === "todas"
		? "/perfil/compras"
		: `/perfil/compras?estado=${encodeURIComponent(filter)}`;
}

export function formatEuro(value: number | string | null | undefined): string {
	const numeric = Number(value ?? 0);
	const safe = Number.isFinite(numeric) ? numeric : 0;

	const fixed = Math.abs(safe).toFixed(2);
	const [integerPart, decimalPart] = fixed.split(".");
	const groupedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
	const sign = safe < 0 ? "-" : "";

	return `${sign}${groupedInteger},${decimalPart} €`;
}

export function formatLongSpanishDate(value?: string | null): string {
	if (!value) return "fecha no disponible";

	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return "fecha no disponible";

	return date.toLocaleDateString("es-ES", {
		day: "numeric",
		month: "long",
		year: "numeric",
	});
}

export function extractMemberYear(createDate?: string | null): number | null {
	if (!createDate) return null;

	const date = new Date(createDate);
	if (Number.isNaN(date.getTime())) return null;

	return date.getFullYear();
}

export function getPurchaseStatusBadge(status: MarketplaceTransactionStatus): {
	label: string;
	modifier: "in-progress" | "delivered" | "cancelled";
} {
	switch (status) {
		case "RESERVADO":
			return { label: "En curso", modifier: "in-progress" };
		case "COMPLETADO":
			return { label: "Entregado", modifier: "delivered" };
		case "CANCELADO":
			return { label: "Cancelada", modifier: "cancelled" };
	}
}

export function getDeliveryNote(purchase: PurchaseItemView): string {
	switch (purchase.transaction.status) {
		case "RESERVADO": {
			const center = purchase.seller?.educationalCenter?.trim();
			return center ? `Entrega en ${center}` : "Entrega pendiente";
		}
		case "COMPLETADO":
			return "Entregado";
		case "CANCELADO":
			return "Cancelado";
	}
}

export function filterPurchases(
	purchases: PurchaseItemView[],
	filter: PurchaseFilter,
): PurchaseItemView[] {
	if (filter === "todas") return purchases;

	const expectedStatus = FILTER_STATUS_MAP[filter];
	return purchases.filter(
		(entry) => entry.transaction.status === expectedStatus,
	);
}

export function computePurchaseCounts(
	purchases: PurchaseItemView[],
): PurchaseCounts {
	const counts: PurchaseCounts = {
		todas: purchases.length,
		"en-curso": 0,
		completadas: 0,
		canceladas: 0,
	};

	for (const { transaction } of purchases) {
		if (transaction.status === "RESERVADO") {
			counts["en-curso"] += 1;
		} else if (transaction.status === "COMPLETADO") {
			counts.completadas += 1;
		} else if (transaction.status === "CANCELADO") {
			counts.canceladas += 1;
		}
	}

	return counts;
}

export function computePurchaseStats(
	transactions: MarketplaceTransactionDTO[],
): PurchaseSummaryStats {
	let totalSpent = 0;
	let inProgressCount = 0;

	for (const tx of transactions) {
		if (tx.status === "COMPLETADO") {
			const amount = Number(tx.amount);
			if (Number.isFinite(amount)) {
				totalSpent += amount;
			}
		} else if (tx.status === "RESERVADO") {
			inProgressCount += 1;
		}
	}

	return {
		totalSpent,
		totalPurchases: transactions.length,
		inProgressCount,
	};
}

export function getPrimaryItemImageUrl(item: AcademicItem | null): string {
	if (!item) return "";

	const sortedImages = [...(item.images ?? [])].sort(
		(a, b) => (a.position ?? 0) - (b.position ?? 0),
	);
	const rawUrl = sortedImages[0]?.imageUrl || item.imageUrl || "";

	if (!rawUrl) return "";

	try {
		const base = new URL(
			`${API_BASE_URL}/`,
			typeof window !== "undefined"
				? window.location.origin
				: "http://localhost:4321",
		);
		const parsed = new URL(rawUrl, base);

		if (!["http:", "https:"].includes(parsed.protocol)) {
			return "";
		}

		return parsed.href;
	} catch {
		return "";
	}
}
