import { API_BASE_URL } from "../services/api";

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
    rating: number;
}

class ApiError extends Error {
    constructor(message: string, readonly status?: number) {
        super(message);
    }
}

const statusLabels: Record<SaleStatus, string> = {
    RESERVADO: "Pendiente de entrega",
    COMPLETADO: "Entregado",
    CANCELADO: "Cancelado",
};

const filters: { id: Filter; label: string }[] = [
    { id: "ALL", label: "Todas" },
    { id: "RESERVADO", label: "Pendientes" },
    { id: "COMPLETADO", label: "Entregadas" },
    { id: "CANCELADO", label: "Canceladas" },
];

let redirecting = false;

export function setupSalesPage(): void {
    const loading = requiredElement<HTMLElement>("#sales-loading");
    const view = requiredElement<HTMLElement>("#sales-view");
    const errorPanel = requiredElement<HTMLElement>("#sales-error");
    const errorMessage = requiredElement<HTMLElement>("#sales-error-message");
    const retryButton = requiredElement<HTMLButtonElement>("#retry-sales");
    const list = requiredElement<HTMLElement>("#sales-list");
    const filterNav = requiredElement<HTMLElement>("#sales-filters");
    const empty = requiredElement<HTMLElement>("#sales-empty");
    const emptyMessage = requiredElement<HTMLElement>("#sales-empty-message");
    const uploadLink = requiredElement<HTMLAnchorElement>("#sales-empty .upload-link");
    const storedToken = readAccessToken();
    let sales: EnrichedSale[] = [];
    let activeFilter: Filter = "ALL";

    if (!storedToken) {
        window.location.replace("/login");
        return;
    }
    const token: string = storedToken;

    retryButton.addEventListener("click", () => void load());

    list.addEventListener("click", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest<HTMLButtonElement>("[data-complete-id]");
        if (!button) return;
        void completeSale(button);
    });

    void load();

    async function load(): Promise<void> {
        loading.hidden = false;
        view.hidden = true;
        errorPanel.hidden = true;

        try {
            const [user, transactions] = await Promise.all([
                request<unknown>("/auth/me", token),
                request<unknown>("/marketplace-transactions/mine", token),
            ]);
            const currentUser = parseCurrentUser(user);
            if (!Array.isArray(transactions)) {
                throw new Error("El backend devolvió una lista de ventas no válida.");
            }

            const ownSales = transactions
                .map(parseTransaction)
                .filter((sale) => sale.sellerId === currentUser.userId)
                .sort((left, right) => right.createdAt.localeCompare(left.createdAt));

            const [reviews, enrichedSales] = await Promise.all([
                request<unknown>(`/reviews/users/${currentUser.userId}`, token).then(parseReviews),
                enrichSales(ownSales, token),
            ]);

            renderProfile(currentUser, reviews);
            sales = enrichedSales;
            render();
            loading.hidden = true;
            view.hidden = false;
        } catch (error) {
            loading.hidden = true;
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
            showActionError("No se pudo identificar la venta que quieres actualizar.");
            return;
        }

        button.disabled = true;
        errorPanel.hidden = true;

        try {
            const updated = parseTransaction(
                await request<unknown>(
                    `/marketplace-transactions/${transactionId}/complete`,
                    token,
                    { method: "POST" },
                ),
            );
            if (updated.status !== "COMPLETADO") {
                throw new Error("El backend no confirmó la entrega de la venta.");
            }

            sales = sales.map((sale) => sale.transaction.transactionId === transactionId
                ? { ...sale, transaction: updated }
                : sale);
            render();
        } catch (error) {
            if (!redirecting) {
                showActionError(error instanceof Error
                    ? error.message
                    : "No se pudo marcar la venta como entregada.");
                button.disabled = false;
            }
        }
    }

    function render(): void {
        const completed = sales.filter(({ transaction }) => transaction.status === "COMPLETADO");
        const reserved = sales.filter(({ transaction }) => transaction.status === "RESERVADO");
        const incomeCents = completed.reduce(
            (sum, { transaction }) => sum + Math.round(transaction.amount * 100),
            0,
        );

        requiredElement<HTMLElement>("#total-income").textContent = formatCurrency(incomeCents / 100);
        requiredElement<HTMLElement>("#completed-count").textContent = String(completed.length);
        requiredElement<HTMLElement>("#reserved-count").textContent = String(reserved.length);

        renderFilters();
        list.replaceChildren();

        const visibleSales = activeFilter === "ALL"
            ? sales
            : sales.filter(({ transaction }) => transaction.status === activeFilter);

        for (const sale of visibleSales) {
            list.append(createSaleCard(sale));
        }

        empty.hidden = visibleSales.length > 0;
        list.hidden = visibleSales.length === 0;
        if (sales.length === 0) {
            emptyMessage.textContent = "Todavía no tienes ventas.";
            uploadLink.hidden = false;
        } else {
            emptyMessage.textContent = "No hay ventas en esta categoría.";
            uploadLink.hidden = true;
        }
    }

    function renderFilters(): void {
        filterNav.replaceChildren();
        for (const filter of filters) {
            const count = filter.id === "ALL"
                ? sales.length
                : sales.filter(({ transaction }) => transaction.status === filter.id).length;
            const button = document.createElement("button");
            button.type = "button";
            button.className = `sales-filter${activeFilter === filter.id ? " active" : ""}`;
            button.textContent = `${filter.label} (${count})`;
            button.setAttribute("aria-pressed", String(activeFilter === filter.id));
            button.addEventListener("click", () => {
                activeFilter = filter.id;
                render();
            });
            filterNav.append(button);
        }
    }

    function showActionError(message: string): void {
        errorMessage.textContent = message;
        errorPanel.hidden = false;
    }

    function requiredElement<T extends HTMLElement>(selector: string): T {
        const element = document.querySelector<T>(selector);
        if (!element) throw new Error(`No se encontró el elemento requerido: ${selector}`);
        return element;
    }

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
        throw new Error("El backend devolvió una transacción no válida.");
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

async function enrichSales(transactions: Transaction[], token: string): Promise<EnrichedSale[]> {
    const products = new Map<number, Promise<Product>>();
    const buyers = new Map<number, Promise<Buyer>>();

    return Promise.all(transactions.map(async (transaction) => {
        let product = products.get(transaction.itemId);
        if (!product) {
            product = getProduct(transaction.itemId, token);
            products.set(transaction.itemId, product);
        }
        let buyer = buyers.get(transaction.buyerId);
        if (!buyer) {
            buyer = getBuyer(transaction.buyerId, token);
            buyers.set(transaction.buyerId, buyer);
        }
        const [productValue, buyerValue] = await Promise.all([product, buyer]);
        return { transaction, product: productValue, buyer: buyerValue };
    }));
}

async function getProduct(itemId: number, token: string): Promise<Product> {
    const [itemValue, imagesValue] = await Promise.all([
        request<unknown>(`/academic-items/${itemId}`, token),
        request<unknown>(`/academic-items/${itemId}/images`, token),
    ]);
    const title = isRecord(itemValue) && typeof itemValue.title === "string"
        ? itemValue.title.trim()
        : null;
    const images = Array.isArray(imagesValue) ? imagesValue : [];
    const firstImage = images
        .filter(isRecord)
        .sort((left, right) => Number(left.position ?? 0) - Number(right.position ?? 0))
        .find((image) => typeof image.imageUrl === "string" && safeImageUrl(image.imageUrl));
    return {
        title: title || null,
        imageUrl: firstImage && typeof firstImage.imageUrl === "string"
            ? safeImageUrl(firstImage.imageUrl)
            : null,
    };
}

async function getBuyer(buyerId: number, token: string): Promise<Buyer> {
    const value = await request<unknown>(`/users/public/${buyerId}`, token);
    return {
        username: isRecord(value) && typeof value.username === "string"
            ? value.username.trim() || null
            : null,
    };
}

async function request<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
    let response: Response;
    const headers = new Headers(options.headers);
    headers.set("Accept", "application/json");
    headers.set("Authorization", `Bearer ${token}`);
    try {
        response = await fetch(`${API_BASE_URL}${path}`, {
            ...options,
            headers,
        });
    } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError("No se pudo conectar con el backend. Comprueba la conexión e inténtalo de nuevo.");
    }

    if (response.status === 401 || response.status === 403) {
        redirectToLogin();
        throw new ApiError("Tu sesión no está autorizada. Inicia sesión de nuevo.", response.status);
    }
    if (!response.ok) {
        throw new ApiError(`El backend respondió con un error (${response.status}).`, response.status);
    }
    try {
        return await response.json() as T;
    } catch {
        throw new ApiError("El backend devolvió una respuesta que no es válida.");
    }
}

function readAccessToken(): string | null {
    try {
        const accessToken = localStorage.getItem("access_token");
        return accessToken?.trim() || null;
    } catch (error) {
        console.error("No se pudo leer el token de sesión.", error);
        return null;
    }
}

function redirectToLogin(): void {
    redirecting = true;
    try {
        localStorage.removeItem("access_token");
    } catch (error) {
        console.error("No se pudo borrar el token de sesión.", error);
    }
    window.location.replace("/login");
}

function parseReviews(value: unknown): Review[] {
    if (!Array.isArray(value)) {
        throw new Error("El backend devolvió una lista de reseñas no válida.");
    }
    return value
        .filter(isRecord)
        .map((review) => ({ rating: Number(review.rating) }))
        .filter(({ rating }) => Number.isInteger(rating) && rating >= 1 && rating <= 5);
}

function renderProfile(user: CurrentUser, reviews: Review[]): void {
    const avatar = document.querySelector<HTMLElement>("#profile-sidebar-avatar");
    const displayName = document.querySelector<HTMLElement>("#profile-display-name");
    const rating = document.querySelector<HTMLElement>("#profile-sidebar-rating");
    const memberSince = document.querySelector<HTMLElement>("#profile-member-since");

    if (user.username && avatar && displayName) {
        avatar.textContent = Array.from(user.username)[0]?.toLocaleUpperCase("es-ES") ?? "";
        avatar.classList.remove("profile-skeleton");
        displayName.textContent = user.username;
        displayName.classList.remove("profile-skeleton", "profile-name-skeleton");
        displayName.removeAttribute("aria-label");
    } else {
        avatar?.closest(".profile-user-summary")?.classList.add("profile-name-unavailable");
    }

    if (reviews.length && rating) {
        const average = reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
        const stars = "★".repeat(Math.round(average)) + "☆".repeat(5 - Math.round(average));
        rating.textContent = `${stars} (${reviews.length})`;
        rating.hidden = false;
    }

    const year = user.createDate?.slice(0, 4);
    if (year && /^\d{4}$/.test(year) && memberSince) {
        memberSince.textContent = `Miembro desde ${year}`;
        memberSince.hidden = false;
    }
}

function createSaleCard(sale: EnrichedSale): HTMLElement {
    const { transaction, product, buyer } = sale;
    const card = document.createElement("article");
    card.className = `sale-card status-${transaction.status.toLowerCase()}`;

    if (product.imageUrl) {
        const image = document.createElement("img");
        image.className = "sale-image";
        image.src = product.imageUrl;
        image.alt = product.title ?? "";
        image.loading = "lazy";
        image.addEventListener("error", () => image.remove());
        card.append(image);
    }

    const information = document.createElement("div");
    information.className = "sale-information";
    if (product.title) {
        const title = document.createElement("h2");
        title.textContent = product.title;
        information.append(title);
    }
    if (buyer.username) {
        const buyerLine = document.createElement("p");
        buyerLine.className = "sale-buyer";
        buyerLine.textContent = `Comprador: ${buyer.username}`;
        information.append(buyerLine);
    }

    const dateLine = document.createElement("p");
    dateLine.className = "sale-date";
    const formattedDate = formatDate(transaction.createdAt);
    if (formattedDate) {
        dateLine.textContent = `Vendido el ${formattedDate}${transaction.status === "COMPLETADO" ? " · Entregado" : ""}`;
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
        chatLink.href = `/buzon?buyerId=${encodeURIComponent(String(transaction.buyerId))}`;
        chatLink.textContent = "Ver chat";
        buttons.append(chatLink);

        const completeButton = document.createElement("button");
        completeButton.className = "sale-button sale-button-primary";
        completeButton.type = "button";
        completeButton.dataset.completeId = String(transaction.transactionId);
        completeButton.textContent = "Marcar como entregado";
        buttons.append(completeButton);
    } else if (transaction.status === "COMPLETADO") {
        const detailButton = document.createElement("button");
        detailButton.className = "sale-button";
        detailButton.type = "button";
        detailButton.disabled = true;
        detailButton.textContent = "Ver detalle";
        buttons.append(detailButton);

        const reviewLink = document.createElement("a");
        reviewLink.className = "sale-button";
        reviewLink.href = "/perfil/resenas";
        reviewLink.textContent = "Ver valoración";
        buttons.append(reviewLink);
    }
    if (buttons.childElementCount) actions.append(buttons);
    card.append(actions);
    return card;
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

function formatDate(value: string): string | null {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat("es-ES", {
        day: "numeric",
        month: "short",
        year: "numeric",
    }).format(date);
}

