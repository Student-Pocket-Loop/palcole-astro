import {
    API_BASE_URL,
    ApiError,
    LOGIN_ROUTE,
    apiRequest,
    authRequest,
    clearStoredSession,
    hasStoredSession,
} from "../services/api";

type SaleStatus = "RESERVADO" | "COMPLETADO" | "CANCELADO";
type Filter = "ALL" | SaleStatus;

interface Transaction {
    transactionId: number;
    itemId: number;
    buyerId: number;
    sellerId: number;
    amount: number;
    status: SaleStatus;
    createdAt: string;
    completedAt: string | null;
    cancelledAt: string | null;
}

interface CurrentUser {
    userId: number;
    username: string;
    createDate: string | null;
}

interface Product {
    title: string | null;
    imageUrl: string | null;
}

interface Buyer {
    username: string | null;
}

interface EnrichedSale {
    transaction: Transaction;
    product: Product;
    buyer: Buyer;
}

interface Review {
    reviewId: number | null;
    transactionId: number | null;
    rating: number;
}

interface FilterOption {
    id: Filter;
    label: string;
    slug: string | null;
}

const statusLabels: Record<SaleStatus, string> = {
    RESERVADO: "Pendiente de entrega",
    COMPLETADO: "Entregado",
    CANCELADO: "Cancelado",
};

const filterOptions: FilterOption[] = [
    { id: "ALL", label: "Todas", slug: null },
    { id: "RESERVADO", label: "Pendientes", slug: "pendientes" },
    { id: "COMPLETADO", label: "Entregadas", slug: "entregadas" },
    { id: "CANCELADO", label: "Canceladas", slug: "canceladas" },
];

const slugToFilter = new Map<string, Filter>([
    ["todas", "ALL"],
    ["pendientes", "RESERVADO"],
    ["entregadas", "COMPLETADO"],
    ["canceladas", "CANCELADO"],
]);

let redirecting = false;

export function setupSalesPage(): void {
    const loading = requiredElement<HTMLElement>("#sales-loading");
    const view = requiredElement<HTMLElement>("#sales-view");
    const errorPanel = requiredElement<HTMLElement>("#sales-error");
    const errorMessage = requiredElement<HTMLElement>("#sales-error-message");
    const retryButton = requiredElement<HTMLButtonElement>("#retry-sales");
    const actionErrorPanel = requiredElement<HTMLElement>("#sales-action-error");
    const actionErrorMessage = requiredElement<HTMLElement>("#sales-action-error-message");
    const reloadAfterActionButton = requiredElement<HTMLButtonElement>("#reload-after-action-error");
    const announcement = requiredElement<HTMLElement>("#sales-status-announcement");
    const list = requiredElement<HTMLElement>("#sales-list");
    const filterNav = requiredElement<HTMLElement>("#sales-filters");
    const empty = requiredElement<HTMLElement>("#sales-empty");
    const emptyMessage = requiredElement<HTMLElement>("#sales-empty-message");
    const emptyCta = requiredElement<HTMLAnchorElement>("#sales-empty-cta");

    if (!hasStoredSession()) {
        redirectToLogin();
        return;
    }

    let currentUser: CurrentUser | null = null;
    let sales: EnrichedSale[] = [];
    let activeFilter: Filter = readFilterFromUrl();
    const failedCompleteIds = new Set<number>();

    retryButton.addEventListener("click", () => void load());
    reloadAfterActionButton.addEventListener("click", () => void load());

    window.addEventListener("popstate", () => {
        activeFilter = readFilterFromUrl();
        if (currentUser) {
            render();
        }
    });

    filterNav.addEventListener("keydown", (event) => {
        const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
        if (!keys.includes(event.key)) return;

        const links = Array.from(filterNav.querySelectorAll<HTMLAnchorElement>(".sales-filter"));
        if (!links.length) return;

        const currentIndex = links.indexOf(document.activeElement as HTMLAnchorElement);
        if (currentIndex === -1) return;

        event.preventDefault();
        let nextIndex = currentIndex;
        if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % links.length;
        if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + links.length) % links.length;
        if (event.key === "Home") nextIndex = 0;
        if (event.key === "End") nextIndex = links.length - 1;

        links[nextIndex]?.focus();
    });

    list.addEventListener("click", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest<HTMLButtonElement>("[data-complete-id]");
        if (!button || button.disabled) return;
        void completeSale(button);
    });

    void load();

    async function load(): Promise<void> {
        loading.hidden = false;
        view.hidden = true;
        errorPanel.hidden = true;
        actionErrorPanel.hidden = true;
        failedCompleteIds.clear();

        try {
            const [userRaw, transactionsRaw] = await Promise.all([
                authRequest<unknown>("/me"),
                apiRequest<unknown>("/marketplace-transactions/mine"),
            ]);

            const parsedUser = parseCurrentUser(userRaw);
            if (!Array.isArray(transactionsRaw)) {
                throw new Error("El backend devolvió una lista de ventas no válida.");
            }

            const ownSales = transactionsRaw
                .map(parseTransaction)
                .filter((sale) => sale.sellerId === parsedUser.userId)
                .sort((left, right) => compareDatesDesc(left.createdAt, right.createdAt));

            const [reviews, enrichedSales] = await Promise.all([
                fetchUserReviews(parsedUser.userId),
                enrichSales(ownSales),
            ]);

            currentUser = parsedUser;
            renderProfile(parsedUser, reviews);
            sales = enrichedSales;
            activeFilter = readFilterFromUrl();
            render();

            loading.hidden = true;
            view.hidden = false;
        } catch (error) {
            loading.hidden = true;
            if (isAuthFailure(error)) {
                redirectToLogin();
                return;
            }
            if (!redirecting) {
                errorMessage.textContent = error instanceof Error
                    ? error.message
                    : "No se pudieron cargar las ventas.";
                errorPanel.hidden = false;
            }
        }
    }

    async function completeSale(button: HTMLButtonElement): Promise<void> {
        const transactionId = Number(button.dataset.completeId);
        if (!Number.isSafeInteger(transactionId)) {
            button.disabled = true;
            button.setAttribute("aria-disabled", "true");
            showActionError("No se pudo identificar la venta que quieres actualizar.");
            return;
        }

        const originalLabel = button.textContent || "Marcar como entregado";
        button.disabled = true;
        button.setAttribute("aria-disabled", "true");
        button.setAttribute("aria-busy", "true");
        button.textContent = "Marcando...";
        actionErrorPanel.hidden = true;

        try {
            const updated = parseTransaction(
                await apiRequest<unknown>(
                    `/marketplace-transactions/${transactionId}/complete`,
                    { method: "POST" },
                ),
            );

            if (updated.status !== "COMPLETADO") {
                throw new Error("El backend no confirmó la entrega de la venta.");
            }

            failedCompleteIds.delete(transactionId);
            sales = sales.map((sale) =>
                sale.transaction.transactionId === transactionId
                    ? { ...sale, transaction: updated }
                    : sale,
            );
            render();
            announcement.textContent = "Venta marcada como entregada correctamente.";
        } catch (error) {
            if (isAuthFailure(error)) {
                redirectToLogin();
                return;
            }

            if (!redirecting) {
                failedCompleteIds.add(transactionId);
                button.removeAttribute("aria-busy");
                button.textContent = originalLabel;
                button.disabled = true;
                button.setAttribute("aria-disabled", "true");
                showActionError(
                    error instanceof Error
                        ? error.message
                        : "No se pudo marcar la venta como entregada.",
                );
            }
        }
    }

    function render(): void {
        if (!currentUser) return;

        const completed = sales.filter(({ transaction }) => transaction.status === "COMPLETADO");
        const reserved = sales.filter(({ transaction }) => transaction.status === "RESERVADO");
        const soldItems = sales.filter(({ transaction }) => transaction.status !== "CANCELADO");
        const incomeCents = completed.reduce(
            (sum, { transaction }) => sum + Math.round(transaction.amount * 100),
            0,
        );

        requiredElement<HTMLElement>("#total-income").textContent = formatCurrency(incomeCents / 100);
        requiredElement<HTMLElement>("#sold-count").textContent = String(soldItems.length);
        requiredElement<HTMLElement>("#pending-count").textContent = String(reserved.length);

        renderFilters();
        list.replaceChildren();

        const visibleSales = activeFilter === "ALL"
            ? sales
            : sales.filter(({ transaction }) => transaction.status === activeFilter);

        for (const sale of visibleSales) {
            list.append(createSaleCard(sale, currentUser.userId, failedCompleteIds.has(sale.transaction.transactionId)));
        }

        const isEmpty = visibleSales.length === 0;
        empty.hidden = !isEmpty;
        list.hidden = isEmpty;

        if (sales.length === 0) {
            emptyMessage.textContent = "Aún no has vendido ningún artículo.";
            emptyCta.textContent = "Publicar un artículo";
            emptyCta.href = "/sell";
            emptyCta.hidden = false;
        } else if (isEmpty) {
            emptyMessage.textContent = "No hay ventas en esta categoría.";
            emptyCta.hidden = true;
        }
    }

    function renderFilters(): void {
        filterNav.replaceChildren();

        for (const filter of filterOptions) {
            const count = filter.id === "ALL"
                ? sales.length
                : sales.filter(({ transaction }) => transaction.status === filter.id).length;

            const link = document.createElement("a");
            link.href = buildFilterUrl(filter.slug);
            link.className = `sales-filter${activeFilter === filter.id ? " active" : ""}`;
            link.textContent = `${filter.label} (${count})`;
            if (activeFilter === filter.id) {
                link.setAttribute("aria-current", "page");
            }
            link.addEventListener("click", (event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
                    return;
                }
                event.preventDefault();
                if (activeFilter === filter.id) return;
                activeFilter = filter.id;
                window.history.pushState({ estado: filter.slug }, "", link.href);
                render();
                announcement.textContent = `Mostrando ${filter.label.toLowerCase()}: ${count} ${count === 1 ? "venta" : "ventas"}.`;
            });
            filterNav.append(link);
        }
    }

    function showActionError(message: string): void {
        actionErrorMessage.textContent = message;
        actionErrorPanel.hidden = false;
    }

    function requiredElement<T extends HTMLElement>(selector: string): T {
        const element = document.querySelector<T>(selector);
        if (!element) {
            throw new Error(`No se encontró el elemento requerido: ${selector}`);
        }
        return element;
    }
}

function readFilterFromUrl(): Filter {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("estado")?.trim().toLowerCase() ?? "";
    return slugToFilter.get(raw) ?? "ALL";
}

function buildFilterUrl(slug: string | null): string {
    const url = new URL(window.location.href);
    if (slug) {
        url.searchParams.set("estado", slug);
    } else {
        url.searchParams.delete("estado");
    }
    const query = url.searchParams.toString();
    return query ? `${url.pathname}?${query}` : url.pathname;
}

function isAuthFailure(error: unknown): boolean {
    return error instanceof ApiError && error.status === 401;
}

function redirectToLogin(): void {
    redirecting = true;
    clearStoredSession();
    window.location.replace(LOGIN_ROUTE);
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function requiredInteger(value: unknown, field: string): number {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isSafeInteger(number)) {
        throw new Error(`El backend devolvió un campo ${field} no válido.`);
    }
    return number;
}

function parseCurrentUser(value: unknown): CurrentUser {
    if (!isRecord(value) || typeof value.username !== "string") {
        throw new Error("No se pudo identificar al usuario de la sesión.");
    }
    return {
        userId: requiredInteger(value.userId, "userId"),
        username: value.username.trim(),
        createDate: typeof value.createDate === "string" ? value.createDate : null,
    };
}

function parseTransaction(value: unknown): Transaction {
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

async function fetchUserReviews(userId: number): Promise<Review[]> {
    try {
        const value = await apiRequest<unknown>(`/reviews/users/${userId}`);
        if (!Array.isArray(value)) return [];
        return value
            .filter(isRecord)
            .filter((review) => review.deletedAt === null || review.deletedAt === undefined)
            .map((review) => ({
                reviewId: Number.isSafeInteger(Number(review.reviewId)) ? Number(review.reviewId) : null,
                transactionId: Number.isSafeInteger(Number(review.transactionId)) ? Number(review.transactionId) : null,
                rating: Number(review.rating),
            }))
            .filter(({ rating }) => Number.isInteger(rating) && rating >= 1 && rating <= 5);
    } catch {
        return [];
    }
}

async function enrichSales(transactions: Transaction[]): Promise<EnrichedSale[]> {
    const products = new Map<number, Promise<Product>>();
    const buyers = new Map<number, Promise<Buyer>>();

    return Promise.all(
        transactions.map(async (transaction) => {
            let productPromise = products.get(transaction.itemId);
            if (!productPromise) {
                productPromise = getProduct(transaction.itemId);
                products.set(transaction.itemId, productPromise);
            }

            let buyerPromise = buyers.get(transaction.buyerId);
            if (!buyerPromise) {
                buyerPromise = getBuyer(transaction.buyerId);
                buyers.set(transaction.buyerId, buyerPromise);
            }

            const [product, buyer] = await Promise.all([productPromise, buyerPromise]);
            return { transaction, product, buyer };
        }),
    );
}

async function getProduct(itemId: number): Promise<Product> {
    try {
        const itemValue = await apiRequest<unknown>(`/academic-items/${itemId}`);
        const title = isRecord(itemValue) && typeof itemValue.title === "string"
            ? itemValue.title.trim() || null
            : null;

        let imageUrl = extractFirstImageUrl(isRecord(itemValue) ? itemValue.images : null);

        if (!imageUrl) {
            try {
                const imagesValue = await apiRequest<unknown>(`/academic-items/${itemId}/images`);
                imageUrl = extractFirstImageUrl(imagesValue);
            } catch {
                // No fallback images available
            }
        }

        return { title, imageUrl };
    } catch {
        return { title: null, imageUrl: null };
    }
}

function extractFirstImageUrl(imagesValue: unknown): string | null {
    if (!Array.isArray(imagesValue)) return null;
    const firstImage = imagesValue
        .filter(isRecord)
        .sort((left, right) => Number(left.position ?? 0) - Number(right.position ?? 0))
        .find((image) => typeof image.imageUrl === "string" && safeImageUrl(image.imageUrl));

    return firstImage && typeof firstImage.imageUrl === "string"
        ? safeImageUrl(firstImage.imageUrl)
        : null;
}

async function getBuyer(buyerId: number): Promise<Buyer> {
    try {
        const value = await apiRequest<unknown>(`/users/public/${buyerId}`);
        return {
            username: isRecord(value) && typeof value.username === "string"
                ? value.username.trim() || null
                : null,
        };
    } catch {
        return { username: null };
    }
}

function renderProfile(user: CurrentUser, reviews: Review[]): void {
    const avatar = document.querySelector<HTMLElement>("#profile-sidebar-avatar");
    const displayName = document.querySelector<HTMLElement>("#profile-display-name");
    const rating = document.querySelector<HTMLElement>("#profile-sidebar-rating");
    const memberSince = document.querySelector<HTMLElement>("#profile-member-since");
    const reviewsLink = document.querySelector<HTMLAnchorElement>("#profile-reviews-link");

    if (reviewsLink) {
        reviewsLink.href = `/seller-reviews?id=${encodeURIComponent(String(user.userId))}`;
    }

    if (user.username && avatar && displayName) {
        avatar.textContent = Array.from(user.username)[0]?.toLocaleUpperCase("es-ES") ?? "";
        avatar.classList.remove("profile-skeleton");
        displayName.textContent = user.username;
        displayName.classList.remove("profile-skeleton", "profile-name-skeleton");
        displayName.removeAttribute("aria-label");
    } else {
        avatar?.closest(".profile-user-summary")?.classList.add("profile-name-unavailable");
    }

    if (rating) {
        if (reviews.length > 0) {
            const average = reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
            const rounded = Math.round(average);
            rating.replaceChildren();

            const starsSpan = document.createElement("span");
            starsSpan.className = "sidebar-stars";
            starsSpan.setAttribute("aria-hidden", "true");
            starsSpan.textContent = "★".repeat(rounded) + "☆".repeat(5 - rounded);

            const countSpan = document.createElement("span");
            countSpan.className = "sidebar-rating-count";
            countSpan.textContent = ` (${reviews.length})`;

            rating.append(starsSpan, countSpan);
            rating.setAttribute(
                "aria-label",
                `Valoración media: ${average.toFixed(1).replace(".", ",")} de 5 estrellas basada en ${reviews.length} ${reviews.length === 1 ? "reseña" : "reseñas"}`,
            );
            rating.hidden = false;
        } else {
            rating.hidden = true;
        }
    }

    const year = user.createDate?.slice(0, 4);
    if (year && /^\d{4}$/.test(year) && memberSince) {
        memberSince.textContent = `Miembro desde ${year}`;
        memberSince.hidden = false;
    }
}

function createSaleCard(sale: EnrichedSale, currentUserId: number, completeDisabled: boolean): HTMLElement {
    const { transaction, product, buyer } = sale;
    const itemTitle = product.title || `Artículo #${transaction.itemId}`;
    const buyerName = buyer.username || `Usuario #${transaction.buyerId}`;

    const card = document.createElement("article");
    card.className = `sale-card status-${transaction.status.toLowerCase()}`;

    if (product.imageUrl) {
        const image = document.createElement("img");
        image.className = "sale-image";
        image.src = product.imageUrl;
        image.alt = itemTitle;
        image.loading = "lazy";
        image.addEventListener("error", () => {
            image.replaceWith(createImagePlaceholder());
        });
        card.append(image);
    } else {
        card.append(createImagePlaceholder());
    }

    const information = document.createElement("div");
    information.className = "sale-information";

    const title = document.createElement("h2");
    title.textContent = itemTitle;
    information.append(title);

    const buyerLine = document.createElement("p");
    buyerLine.className = "sale-buyer";
    buyerLine.textContent = `Comprador: ${buyerName}`;
    information.append(buyerLine);

    const formattedSaleDate = formatLongSpanishDate(transaction.createdAt);
    if (formattedSaleDate) {
        const dateLine = document.createElement("p");
        dateLine.className = "sale-date";
        dateLine.textContent = `Vendido el ${formattedSaleDate} · ${formatStatusDetail(transaction)}`;
        information.append(dateLine);
    }

    const amount = document.createElement("strong");
    amount.className = "sale-amount";
    amount.textContent = formatCurrency(transaction.amount);
    information.append(amount);
    card.append(information);

    const actions = document.createElement("div");
    actions.className = "sale-actions";

    const badge = document.createElement("span");
    badge.className = `status-badge badge-${transaction.status.toLowerCase()}`;
    badge.textContent = statusLabels[transaction.status];
    actions.append(badge);

    const buttons = document.createElement("div");
    buttons.className = "sale-buttons";

    if (transaction.status === "RESERVADO") {
        const chatLink = document.createElement("a");
        chatLink.className = "sale-button";
        chatLink.href = `/inbox?itemId=${encodeURIComponent(String(transaction.itemId))}&buyerId=${encodeURIComponent(String(transaction.buyerId))}`;
        chatLink.textContent = "Ver chat";
        chatLink.setAttribute("aria-label", `Ver chat con ${buyerName} sobre ${itemTitle}`);
        buttons.append(chatLink);

        const completeButton = document.createElement("button");
        completeButton.className = "sale-button sale-button-primary";
        completeButton.type = "button";
        completeButton.dataset.completeId = String(transaction.transactionId);
        completeButton.textContent = "Marcar como entregado";
        completeButton.setAttribute("aria-label", `Marcar ${itemTitle} como entregado`);
        if (completeDisabled) {
            completeButton.disabled = true;
            completeButton.setAttribute("aria-disabled", "true");
        }
        buttons.append(completeButton);
    } else if (transaction.status === "COMPLETADO") {
        const detailLink = document.createElement("a");
        detailLink.className = "sale-button";
        detailLink.href = `/academicItem?id=${encodeURIComponent(String(transaction.itemId))}`;
        detailLink.textContent = "Ver detalle";
        detailLink.setAttribute("aria-label", `Ver detalle de ${itemTitle}`);
        buttons.append(detailLink);

        const reviewLink = document.createElement("a");
        reviewLink.className = "sale-button";
        reviewLink.href = `/seller-reviews?id=${encodeURIComponent(String(currentUserId))}`;
        reviewLink.textContent = "Ver valoración";
        reviewLink.setAttribute("aria-label", `Ver valoración de ${itemTitle}`);
        buttons.append(reviewLink);
    }

    if (buttons.childElementCount > 0) {
        actions.append(buttons);
    }

    card.append(actions);
    return card;
}

function createImagePlaceholder(): HTMLElement {
    const box = document.createElement("div");
    box.className = "sale-image sale-image-placeholder";
    box.setAttribute("aria-hidden", "true");
    box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5L6 20"/></svg>`;
    return box;
}

function safeImageUrl(value: string): string | null {
    try {
        const url = new URL(value, API_BASE_URL);
        return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
    } catch {
        return null;
    }
}

function formatCurrency(value: number): string {
    return new Intl.NumberFormat("es-ES", {
        style: "currency",
        currency: "EUR",
    }).format(value);
}

function formatStatusDetail(transaction: Transaction): string {
    if (transaction.status === "COMPLETADO") {
        const deliveredDate = transaction.completedAt
            ? formatLongSpanishDate(transaction.completedAt)
            : null;
        return deliveredDate ? `Entregado el ${deliveredDate}` : statusLabels.COMPLETADO;
    }
    if (transaction.status === "CANCELADO") {
        const cancelledDate = transaction.cancelledAt
            ? formatLongSpanishDate(transaction.cancelledAt)
            : null;
        return cancelledDate ? `Cancelado el ${cancelledDate}` : statusLabels.CANCELADO;
    }
    return statusLabels.RESERVADO;
}

function formatLongSpanishDate(value: string): string | null {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat("es-ES", {
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(date);
}

function compareDatesDesc(left: string, right: string): number {
    const leftTime = Date.parse(left);
    const rightTime = Date.parse(right);
    if (!Number.isNaN(leftTime) && !Number.isNaN(rightTime) && leftTime !== rightTime) {
        return rightTime - leftTime;
    }
    return right.localeCompare(left);
}
