import { API_BASE_URL } from '../config/api';

interface Review {
	reviewId: number;
	transactionId: number;
	reviewerId: number;
	revieweeId: number;
	rating: number;
	comment: string;
	createdAt: string;
}

interface Transaction {
	itemId: number;
	buyerId: number;
	sellerId: number;
}

interface PublicUser {
	username: string;
}

interface Product {
	title: string;
	imageUrl?: string;
}

type ReviewRole = 'seller' | 'buyer' | null;
type SortOrder = 'newest' | 'oldest' | 'highest' | 'lowest';

interface EnrichedReview {
	review: Review;
	authorName: string | null;
	product: Product | null;
	productId: number | null;
	role: ReviewRole;
	detailWarning: boolean;
}

class ApiError extends Error {
	constructor(
		message: string,
		readonly status?: number,
	) {
		super(message);
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function parseInteger(value: unknown, field: string): number {
	if (typeof value !== 'number' || !Number.isInteger(value)) {
		throw new Error(`El backend devolvió un campo ${field} no válido.`);
	}
	return value;
}

function parseReview(value: unknown): Review {
	if (!isRecord(value)) {
		throw new Error('El backend devolvió una reseña no válida.');
	}

	const rating = parseInteger(value.rating, 'rating');
	if (rating < 1 || rating > 5) {
		throw new Error('El backend devolvió una puntuación fuera del rango permitido.');
	}
	if (typeof value.comment !== 'string' || typeof value.createdAt !== 'string') {
		throw new Error('El backend devolvió una reseña incompleta.');
	}

	return {
		reviewId: parseInteger(value.reviewId, 'reviewId'),
		transactionId: parseInteger(value.transactionId, 'transactionId'),
		reviewerId: parseInteger(value.reviewerId, 'reviewerId'),
		revieweeId: parseInteger(value.revieweeId, 'revieweeId'),
		rating,
		comment: value.comment,
		createdAt: value.createdAt,
	};
}

function parseUserId(value: unknown): { userId: number; username: string } {
	if (!isRecord(value) || typeof value.username !== 'string') {
		throw new Error('No se pudo identificar al usuario de la sesión.');
	}
	return {
		userId: parseInteger(value.userId, 'userId'),
		username: value.username,
	};
}

function renderCurrentUser(username: string): void {
	const displayName = document.getElementById('profile-display-name');
	const avatar = document.getElementById('profile-sidebar-avatar');
	if (displayName) {
		displayName.textContent = username;
		displayName.classList.remove('profile-skeleton');
	}
	if (avatar) {
		avatar.textContent = Array.from(username.trim())[0]?.toLocaleUpperCase('es-ES') ?? '?';
		avatar.classList.remove('profile-skeleton');
	}
}

async function getJson(path: string, token?: string): Promise<unknown> {
	let response: Response;
	const controller = new AbortController();
	const timeoutId = window.setTimeout(() => controller.abort(), 12000);
	try {
		response = await fetch(`${API_BASE_URL}${path}`, {
			headers: token ? { Authorization: `Bearer ${token}` } : {},
			signal: controller.signal,
		});
	} catch (error) {
		if (error instanceof DOMException && error.name === 'AbortError') {
			throw new ApiError('El backend tardó demasiado en responder. Inténtalo de nuevo.');
		}
		throw new ApiError('No se pudo conectar con el backend. Comprueba la conexión e inténtalo de nuevo.');
	} finally {
		window.clearTimeout(timeoutId);
	}

	if (!response.ok) {
		throw new ApiError(`El backend respondió con un error (${response.status}).`, response.status);
	}

	try {
		return await response.json();
	} catch {
		throw new ApiError('El backend devolvió una respuesta que no es JSON.');
	}
}

function parseTransaction(value: unknown): Transaction {
	if (!isRecord(value)) {
		throw new Error('La transacción asociada no tiene un formato válido.');
	}
	return {
		itemId: parseInteger(value.itemId, 'itemId'),
		buyerId: parseInteger(value.buyerId, 'buyerId'),
		sellerId: parseInteger(value.sellerId, 'sellerId'),
	};
}

function parsePublicUser(value: unknown): PublicUser {
	if (!isRecord(value) || typeof value.username !== 'string') {
		throw new Error('El perfil público del autor no tiene un formato válido.');
	}
	return { username: value.username };
}

function parseProduct(value: unknown): Product {
	if (!isRecord(value) || typeof value.title !== 'string') {
		throw new Error('El artículo no contiene un nombre válido.');
	}

	const images = Array.isArray(value.images) ? value.images : [];
	const firstImage = images.find(
		(image): image is Record<string, unknown> =>
			isRecord(image) && typeof image.imageUrl === 'string',
	);
	let imageUrl: string | undefined;
	if (firstImage && typeof firstImage.imageUrl === 'string') {
		try {
			const parsedUrl = new URL(firstImage.imageUrl);
			if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
				imageUrl = parsedUrl.href;
			}
		} catch {
			imageUrl = undefined;
		}
	}
	return {
		title: value.title,
		imageUrl,
	};
}

function makeRequestCache<T>(load: (id: number) => Promise<T>): (id: number) => Promise<T> {
	const cache = new Map<number, Promise<T>>();
	return (id) => {
		let request = cache.get(id);
		if (!request) {
			request = load(id);
			cache.set(id, request);
		}
		return request;
	};
}

function asApiError(error: unknown): ApiError | null {
	return error instanceof ApiError ? error : null;
}

async function enrichReview(
	review: Review,
	currentUserId: number,
	token: string,
	getUser: (id: number) => Promise<PublicUser>,
	getTransaction: (id: number) => Promise<Transaction>,
	getProduct: (id: number) => Promise<Product>,
): Promise<EnrichedReview> {
	const [authorResult, transactionResult] = await Promise.allSettled([
		getUser(review.reviewerId),
		getTransaction(review.transactionId),
	]);

	for (const result of [authorResult, transactionResult]) {
		if (result.status === 'rejected' && asApiError(result.reason)?.status === 401) {
			throw result.reason;
		}
	}

	const authorName = authorResult.status === 'fulfilled' ? authorResult.value.username : null;
	const transaction = transactionResult.status === 'fulfilled' ? transactionResult.value : null;
	let product: Product | null = null;
	let productFailed = false;

	if (transaction) {
		try {
			product = await getProduct(transaction.itemId);
		} catch (error) {
			if (asApiError(error)?.status === 401) throw error;
			productFailed = true;
		}
	}

	let role: ReviewRole = null;
	if (transaction?.sellerId === currentUserId) role = 'seller';
	if (transaction?.buyerId === currentUserId) role = 'buyer';

	return {
		review,
		authorName,
		product,
		productId: transaction?.itemId ?? null,
		role,
		detailWarning: authorResult.status === 'rejected' || !transaction || productFailed,
	};
}

function relativeDate(value: string): { relative: string; exact: string } {
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return { relative: value, exact: value };

	const exact = new Intl.DateTimeFormat('es-ES', {
		dateStyle: 'long',
		timeStyle: 'short',
	}).format(date);
	const seconds = Math.round((date.getTime() - Date.now()) / 1000);
	const units: [Intl.RelativeTimeFormatUnit, number][] = [
		['year', 60 * 60 * 24 * 365],
		['month', 60 * 60 * 24 * 30],
		['week', 60 * 60 * 24 * 7],
		['day', 60 * 60 * 24],
		['hour', 60 * 60],
		['minute', 60],
	];
	const formatter = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

	for (const [unit, divisor] of units) {
		if (Math.abs(seconds) >= divisor) {
			return { relative: formatter.format(Math.round(seconds / divisor), unit), exact };
		}
	}
	return { relative: formatter.format(seconds, 'second'), exact };
}

function createReviewCard(item: EnrichedReview): HTMLElement {
	const template = document.querySelector<HTMLTemplateElement>('#review-card-template');
	if (!template) throw new Error('No se encontró la plantilla de reseña.');

	const card = template.content.firstElementChild?.cloneNode(true);
	if (!(card instanceof HTMLElement)) throw new Error('No se pudo crear la tarjeta de reseña.');

	const { review, authorName, product } = item;
	const author = authorName ?? `Autor no disponible (#${review.reviewerId})`;
	const avatar = card.querySelector<HTMLElement>('[data-slot="avatar"]');
	const authorNode = card.querySelector<HTMLElement>('[data-slot="author"]');
	const stars = card.querySelector<HTMLElement>('[data-slot="stars"]');
	const dateNode = card.querySelector<HTMLTimeElement>('[data-slot="date"]');
	const productLink = card.querySelector<HTMLAnchorElement>('[data-slot="product-link"]');
	const productImage = card.querySelector<HTMLImageElement>('[data-slot="product-image"]');
	const comment = card.querySelector<HTMLElement>('[data-slot="comment"]');
	const warning = card.querySelector<HTMLElement>('[data-slot="warning"]');

	if (
		!avatar ||
		!authorNode ||
		!stars ||
		!dateNode ||
		!productLink ||
		!productImage ||
		!comment ||
		!warning
	) {
		throw new Error('La plantilla de reseña está incompleta.');
	}

	avatar.textContent = Array.from(author.trim())[0]?.toLocaleUpperCase('es-ES') ?? '?';
	const avatarColors = [
		['#ffe2cc', '#70442c'],
		['#dce8ff', '#334b78'],
		['#f5ddff', '#654179'],
		['#fff0bd', '#715c20'],
		['#d3f6e2', '#286344'],
	];
	let nameHash = 0;
	for (const character of author) nameHash = (nameHash * 31 + character.charCodeAt(0)) >>> 0;
	const [avatarBackground, avatarForeground] = avatarColors[nameHash % avatarColors.length];
	avatar.style.backgroundColor = avatarBackground;
	avatar.style.color = avatarForeground;
	authorNode.textContent = author;
	stars.textContent = '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
	stars.setAttribute('role', 'img');
	stars.setAttribute('aria-label', `${review.rating} de 5 estrellas`);
	const date = relativeDate(review.createdAt);
	dateNode.textContent = date.relative;
	dateNode.dateTime = review.createdAt;
	dateNode.title = date.exact;
	comment.textContent = review.comment;

	if (product) {
		productLink.textContent = product.title;
		if (item.productId === null) {
			throw new Error('La reseña no contiene una referencia de producto válida.');
		}
		productLink.href = `${API_BASE_URL}/api/v1/academic-items/${item.productId}`;
		if (product.imageUrl) {
			productImage.src = product.imageUrl;
			productImage.alt = `Imagen del artículo ${product.title}`;
			productImage.hidden = false;
		}
	} else {
		productLink.textContent = 'Artículo no disponible';
		productLink.removeAttribute('href');
		productLink.setAttribute('aria-disabled', 'true');
	}

	if (item.detailWarning) {
		warning.hidden = false;
		warning.textContent = 'No se pudieron cargar todos los datos del perfil, la transacción o el artículo.';
	}

	return card;
}

function updateSummary(reviews: EnrichedReview[]): void {
	const total = reviews.length;
	const average = total === 0 ? 0 : reviews.reduce((sum, item) => sum + item.review.rating, 0) / total;
	const formattedAverage = average.toLocaleString('es-ES', {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	});

	const averageNode = document.getElementById('average-rating');
	const averageOutOf = document.querySelector<HTMLElement>('.average-out-of');
	const summaryStars = document.querySelector<HTMLElement>('.summary-stars');
	const totalNode = document.getElementById('rating-total');
	const emptyLabel = document.getElementById('rating-empty-label');
	if (averageNode) {
		averageNode.textContent = formattedAverage;
		averageNode.hidden = total === 0;
	}
	if (averageOutOf) averageOutOf.hidden = total === 0;
	if (summaryStars) summaryStars.hidden = total === 0;
	if (totalNode) {
		totalNode.textContent = `${total} ${total === 1 ? 'valoración' : 'valoraciones'}`;
		totalNode.hidden = total === 0;
	}
	if (emptyLabel) emptyLabel.hidden = total !== 0;
	if (summaryStars) summaryStars.setAttribute('aria-label', `${formattedAverage} de 5 estrellas de media`);
	const distribution = document.querySelector<HTMLElement>('.rating-distribution');
	const extra = document.querySelector<HTMLElement>('.rating-extra');
	if (distribution) distribution.hidden = total === 0;
	if (extra) extra.hidden = total === 0;

	const sidebarRating = document.getElementById('profile-sidebar-rating');
	if (sidebarRating) {
		sidebarRating.classList.remove('profile-skeleton');
		sidebarRating.textContent = total === 0 ? 'Sin valoraciones' : `${formattedAverage} ★ · ${total}`;
		sidebarRating.setAttribute(
			'aria-label',
			total === 0 ? 'Sin valoraciones' : `${formattedAverage} de 5 estrellas, ${total} valoraciones`,
		);
	}

	for (const rating of [5, 4, 3, 2, 1]) {
		const count = reviews.filter((item) => item.review.rating === rating).length;
		const row = document.querySelector<HTMLElement>(`.rating-row[data-rating="${rating}"]`);
		const bar = row?.querySelector<HTMLElement>('.rating-track > span');
		const countNode = row?.querySelector<HTMLElement>('.rating-count');
		if (bar) bar.style.width = `${total === 0 ? 0 : (count / total) * 100}%`;
		if (countNode) countNode.textContent = String(count);
	}
}

function updateTabCounts(reviews: EnrichedReview[]): void {
	const counts: Record<'all' | 'seller' | 'buyer', number> = {
		all: reviews.length,
		seller: reviews.filter((item) => item.role === 'seller').length,
		buyer: reviews.filter((item) => item.role === 'buyer').length,
	};
	for (const [tab, count] of Object.entries(counts)) {
		const node = document.querySelector<HTMLElement>(`[data-count-for="${tab}"]`);
		if (node) {
			node.hidden = false;
			node.textContent = ` (${count})`;
		}
	}
}

function sortReviews(reviews: EnrichedReview[], order: SortOrder): EnrichedReview[] {
	return [...reviews].sort((a, b) => {
		if (order === 'highest') return b.review.rating - a.review.rating;
		if (order === 'lowest') return a.review.rating - b.review.rating;
		const dateDifference =
			new Date(a.review.createdAt).getTime() - new Date(b.review.createdAt).getTime();
		return order === 'newest' ? -dateDifference : dateDifference;
	});
}

function renderReviews(reviews: EnrichedReview[], order: SortOrder): void {
	const list = document.getElementById('review-list');
	if (!list) throw new Error('No se encontró el listado de reseñas.');
	list.replaceChildren(...sortReviews(reviews, order).map(createReviewCard));
}

function showError(message: string): void {
	const error = document.getElementById('reviews-error');
	const messageNode = document.getElementById('reviews-error-message');
	if (messageNode) messageNode.textContent = message;
	if (error) error.hidden = false;
	const loading = document.getElementById('reviews-loading');
	if (loading) loading.hidden = true;
}

function redirectToLogin(): void {
	try {
		localStorage.removeItem('access_token');
	} catch {
		// The login redirect remains necessary even if storage is unavailable.
	}
	window.location.assign('/login');
}

export function setupReviewsPage(): void {
	const page = document.querySelector<HTMLElement>('[data-reviews-page]');
	if (!page) return;

	const mode = page.dataset.reviewMode ?? 'all';
	const loading = document.getElementById('reviews-loading');
	const received = document.getElementById('received-reviews');
	const sent = document.getElementById('sent-reviews');
	const summary = document.getElementById('reviews-summary');
	const toolbar = document.getElementById('reviews-toolbar');
	const list = document.getElementById('review-list');
	const emptyReceived = document.getElementById('reviews-empty-received');
	const emptySent = document.getElementById('reviews-empty-sent');
	const partialWarning = document.getElementById('partial-warning');
	const retry = document.getElementById('retry-reviews');
	const sortControl = document.getElementById('review-sort');
	let currentReviews: EnrichedReview[] = [];

	const load = async (): Promise<void> => {
		const error = document.getElementById('reviews-error');
		if (error) error.hidden = true;
		if (loading) loading.hidden = false;
		if (partialWarning) partialWarning.hidden = true;
		if (received) received.hidden = true;
		if (sent) sent.hidden = true;

		let token: string | null;
		try {
			token = localStorage.getItem('access_token');
		} catch {
			showError('No se pudo acceder al almacenamiento de sesión.');
			return;
		}
		if (!token) {
			redirectToLogin();
			return;
		}

		try {
			const currentUser = parseUserId(await getJson('/api/v1/auth/me', token));
			renderCurrentUser(currentUser.username);
			if (mode === 'sent') {
				if (loading) loading.hidden = true;
				if (sent) sent.hidden = false;
				if (emptySent) emptySent.hidden = false;
				return;
			}

			const rawReviews = await getJson(`/api/v1/reviews/users/${currentUser.userId}`);
			if (!Array.isArray(rawReviews)) {
				throw new Error('El backend no devolvió una lista de reseñas válida.');
			}
			const reviews = rawReviews.map(parseReview);
			const getUser = makeRequestCache(async (id: number) =>
				parsePublicUser(await getJson(`/api/v1/users/public/${id}`)),
			);
			const getTransaction = makeRequestCache(async (id: number) =>
				parseTransaction(await getJson(`/api/v1/marketplace-transactions/${id}`, token ?? undefined)),
			);
			const getProduct = makeRequestCache(async (id: number) =>
				parseProduct(await getJson(`/api/v1/academic-items/${id}`)),
			);
			const enriched = await Promise.all(
				reviews.map((review) =>
					enrichReview(review, currentUser.userId, token ?? '', getUser, getTransaction, getProduct),
				),
			);

			currentReviews = enriched;
			updateSummary(enriched);
			updateTabCounts(enriched);
			const role = mode === 'seller' || mode === 'buyer' ? mode : null;
			const visibleReviews = role ? enriched.filter((item) => item.role === role) : enriched;
			const unclassifiedCount = enriched.filter((item) => item.role === null).length;
			const sortOrder =
				sortControl instanceof HTMLSelectElement
					? (sortControl.value as SortOrder)
					: 'newest';
			renderReviews(visibleReviews, sortOrder);

			if (loading) loading.hidden = true;
			if (received) received.hidden = false;
			if (summary) summary.hidden = false;
			if (toolbar) toolbar.hidden = false;
			if (list) list.hidden = visibleReviews.length === 0;
			if (emptyReceived) {
				emptyReceived.hidden = visibleReviews.length !== 0;
				const title = document.getElementById('empty-title');
				const message = document.getElementById('empty-message');
				if (role && unclassifiedCount > 0) {
					if (title) title.textContent = 'No se pudo verificar esta categoría';
					if (message) {
						message.textContent =
							'No se pudieron cargar los datos de algunas transacciones. Inténtalo de nuevo más tarde.';
					}
				} else {
					if (role === 'seller' && title) title.textContent = 'Aún no has recibido valoraciones como vendedora';
					if (role === 'buyer' && title) title.textContent = 'Aún no has recibido valoraciones como compradora';
					if (role && message) {
						message.textContent =
							'Las valoraciones de este tipo aparecerán aquí cuando completes una transacción.';
					}
				}
			}
			if (partialWarning) {
				const incomplete = enriched.filter((item) => item.detailWarning).length;
				partialWarning.hidden = incomplete === 0;
				partialWarning.textContent =
					incomplete === 0
						? ''
						: `No se pudieron completar los datos asociados a ${incomplete} ${incomplete === 1 ? 'reseña' : 'reseñas'}; se muestran los campos disponibles.`;
			}
			const resultCount = document.getElementById('reviews-result-count');
			if (resultCount) {
				resultCount.textContent = `${visibleReviews.length} ${visibleReviews.length === 1 ? 'reseña recibida' : 'reseñas recibidas'}`;
			}
		} catch (error) {
			if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
				redirectToLogin();
				return;
			}
			showError(error instanceof Error ? error.message : 'No se pudieron cargar las reseñas.');
		}
	};

	retry?.addEventListener('click', () => void load());
	sortControl?.addEventListener('change', () => {
		const receivedMode = mode !== 'sent';
		if (!receivedMode) return;
		const role = mode === 'seller' || mode === 'buyer' ? mode : null;
		const visibleReviews = role
			? currentReviews.filter((item) => item.role === role)
			: currentReviews;
		const order = sortControl instanceof HTMLSelectElement ? (sortControl.value as SortOrder) : 'newest';
		renderReviews(visibleReviews, order);
	});

	void load();
}
