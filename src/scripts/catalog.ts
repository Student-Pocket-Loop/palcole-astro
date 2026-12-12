import { API_BASE_URL, API_ENDPOINTS } from '../config/api';

type SaleStatus = 'DISPONIBLE' | 'RESERVADO' | 'ENTREGADO';

interface UserProfile {
	userId: number;
	username: string;
	createDate: string | null;
}

interface AcademicItem {
	itemId: number;
	studentId: number;
	categoryId: number;
	title: string;
	description: string;
	price: number;
	itemCondition: string;
	listingType: string | null;
	saleStatus: SaleStatus;
}

interface CatalogItem extends AcademicItem {
	mainImageUrl: string | null;
}

interface AcademicItemImage {
	imageUrl: string;
	position: number;
}

interface UpdateAcademicItem {
	categoryId: number;
	title: string;
	description: string;
	price: number;
	itemCondition: string;
	listingType: string | null;
	saleStatus: SaleStatus;
}

interface MarketplaceTransaction {
	transactionId: number;
	itemId: number;
	status: string;
}

class AuthenticationRedirected extends Error {}

const PAGE_SIZE = 20;
const currencyFormatter = new Intl.NumberFormat('es-ES', {
	style: 'currency',
	currency: 'EUR',
});

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown, message: string): Record<string, unknown> {
	if (!isRecord(value)) {
		throw new Error(message);
	}
	return value;
}

function parseUser(value: unknown): UserProfile {
	const data = asRecord(value, 'El servidor devolvió un usuario no válido.');
	if (
		typeof data.userId !== 'number' ||
		!Number.isInteger(data.userId) ||
		typeof data.username !== 'string'
	) {
		throw new Error('El usuario recibido no contiene los datos necesarios.');
	}

	return {
		userId: data.userId,
		username: data.username,
		createDate: typeof data.createDate === 'string' ? data.createDate : null,
	};
}

function parseSaleStatus(value: unknown): SaleStatus {
	if (value === 'DISPONIBLE' || value === 'RESERVADO' || value === 'ENTREGADO') {
		return value;
	}
	throw new Error('El servidor devolvió un estado de producto no válido.');
}

function parsePrice(value: unknown): number | null {
	if (typeof value === 'number' && Number.isFinite(value)) {
		return value;
	}
	if (typeof value === 'string' && value.trim() !== '') {
		const parsed = Number(value);
		if (Number.isFinite(parsed)) {
			return parsed;
		}
	}
	return null;
}

function parseAcademicItem(value: unknown): AcademicItem {
	const data = asRecord(value, 'El servidor devolvió un producto no válido.');
	const price = parsePrice(data.price);
	if (
		typeof data.itemId !== 'number' ||
		!Number.isInteger(data.itemId) ||
		typeof data.studentId !== 'number' ||
		!Number.isInteger(data.studentId) ||
		typeof data.categoryId !== 'number' ||
		!Number.isInteger(data.categoryId) ||
		typeof data.title !== 'string' ||
		price === null
	) {
		throw new Error('El servidor devolvió datos de producto incompletos.');
	}

	return {
		itemId: data.itemId,
		studentId: data.studentId,
		categoryId: data.categoryId,
		title: data.title,
		description: typeof data.description === 'string' ? data.description : '',
		price,
		itemCondition: typeof data.itemCondition === 'string' ? data.itemCondition : '',
		listingType: typeof data.listingType === 'string' ? data.listingType : null,
		saleStatus: parseSaleStatus(data.saleStatus),
	};
}

function parsePage(value: unknown): { items: AcademicItem[]; totalPages: number } {
	const data = asRecord(value, 'El servidor devolvió una página de productos no válida.');
	if (
		!Array.isArray(data.content) ||
		typeof data.totalPages !== 'number' ||
		!Number.isInteger(data.totalPages) ||
		data.totalPages < 0
	) {
		throw new Error('La respuesta de productos no contiene la paginación esperada.');
	}

	return {
		items: data.content.map(parseAcademicItem),
		totalPages: data.totalPages,
	};
}

function parseImages(value: unknown): AcademicItemImage[] {
	if (!Array.isArray(value)) {
		throw new Error('El servidor devolvió una lista de imágenes no válida.');
	}

	return value.map((image) => {
		const data = asRecord(image, 'El servidor devolvió una imagen no válida.');
		if (
			typeof data.imageUrl !== 'string' ||
			typeof data.position !== 'number' ||
			!Number.isInteger(data.position)
		) {
			throw new Error('La imagen recibida no contiene URL y posición válidas.');
		}
		return { imageUrl: data.imageUrl, position: data.position };
	});
}

function extractTransaction(value: unknown): MarketplaceTransaction | null {
	if (!isRecord(value)) return null;

	const transactionId =
		typeof value.transactionId === 'number' && Number.isInteger(value.transactionId)
			? value.transactionId
			: null;

	let itemId: number | null = null;
	if (typeof value.itemId === 'number' && Number.isInteger(value.itemId)) {
		itemId = value.itemId;
	} else if (isRecord(value.item) && typeof value.item.itemId === 'number') {
		itemId = value.item.itemId;
	} else if (isRecord(value.academicItem) && typeof value.academicItem.itemId === 'number') {
		itemId = value.academicItem.itemId;
	}

	const rawStatus = value.status ?? value.transactionStatus ?? value.saleStatus;
	const status = typeof rawStatus === 'string' ? rawStatus : '';

	if (transactionId === null || itemId === null || !status) {
		return null;
	}

	return { transactionId, itemId, status };
}

function parseTransactionsResponse(value: unknown): {
	transactions: MarketplaceTransaction[];
	totalPages: number;
} {
	if (Array.isArray(value)) {
		return {
			transactions: value
				.map(extractTransaction)
				.filter((tx): tx is MarketplaceTransaction => tx !== null),
			totalPages: 1,
		};
	}

	const data = asRecord(value, 'El servidor devolvió un listado de transacciones no válido.');
	if (!Array.isArray(data.content)) {
		throw new Error('La respuesta de transacciones no contiene el listado esperado.');
	}

	const totalPages =
		typeof data.totalPages === 'number' &&
		Number.isInteger(data.totalPages) &&
		data.totalPages >= 0
			? data.totalPages
			: 1;

	return {
		transactions: data.content
			.map(extractTransaction)
			.filter((tx): tx is MarketplaceTransaction => tx !== null),
		totalPages,
	};
}

function parseSaleStatusLabel(status: SaleStatus): string {
	switch (status) {
		case 'DISPONIBLE':
			return 'En venta';
		case 'RESERVADO':
			return 'Reservado';
		case 'ENTREGADO':
			return 'Entregado';
	}
}

function resolveImageUrl(imageUrl: string): string {
	if (imageUrl.startsWith('/')) {
		return `${API_BASE_URL}${imageUrl}`;
	}
	return imageUrl;
}

function setText(id: string, value: string): void {
	const element = document.getElementById(id);
	if (element) element.textContent = value;
}

function setHidden(id: string, hidden: boolean): void {
	const element = document.getElementById(id);
	if (element) element.hidden = hidden;
}

function showFeedback(message: string): void {
	const feedback = document.getElementById('catalog-feedback');
	if (feedback) {
		feedback.textContent = message;
		feedback.hidden = false;
	}
}

function errorMessage(error: unknown, fallback: string): string {
	return error instanceof Error ? error.message : fallback;
}

function redirectToLogin(): void {
	try {
		localStorage.removeItem('access_token');
	} catch {
		showFeedback('No se pudo borrar el token de sesión.');
	}
	window.location.assign('/login');
}

async function apiRequest(path: string, token: string, init?: RequestInit): Promise<Response> {
	let response: Response;
	try {
		response = await fetch(`${API_BASE_URL}${path}`, {
			...init,
			headers: {
				Authorization: `Bearer ${token}`,
				...(init?.headers ?? {}),
			},
		});
	} catch {
		throw new Error('No se pudo conectar con el servidor. Inténtalo de nuevo.');
	}

	if (response.status === 401 || response.status === 403) {
		redirectToLogin();
		throw new AuthenticationRedirected();
	}
	return response;
}

async function responseJson(response: Response, message: string): Promise<unknown> {
	try {
		return await response.json();
	} catch {
		throw new Error(message);
	}
}

function requireOk(response: Response, message: string): void {
	if (!response.ok) {
		throw new Error(`${message} (${response.status}).`);
	}
}

async function loadOwnedItems(token: string, userId: number): Promise<AcademicItem[]> {
	const ownedItems: AcademicItem[] = [];
	let pageNumber = 0;
	let totalPages = 1;

	while (pageNumber < totalPages) {
		const path = `${API_ENDPOINTS.academicItems}?page=${pageNumber}&size=${PAGE_SIZE}`;
		const response = await apiRequest(path, token);
		requireOk(response, 'No se pudieron cargar los productos');
		const page = parsePage(
			await responseJson(response, 'No se pudo leer la página de productos.'),
		);
		ownedItems.push(...page.items.filter((item) => item.studentId === userId));
		totalPages = page.totalPages;
		pageNumber += 1;
	}

	return ownedItems;
}

async function loadMainImage(token: string, itemId: number): Promise<string | null> {
	const response = await apiRequest(API_ENDPOINTS.academicItemImages(itemId), token);
	if (response.status === 404) {
		return null;
	}
	requireOk(response, 'No se pudieron cargar las imágenes del producto');
	const images = parseImages(
		await responseJson(response, 'No se pudo leer la lista de imágenes.'),
	);
	images.sort((first, second) => first.position - second.position);
	return images[0]?.imageUrl ? resolveImageUrl(images[0].imageUrl) : null;
}

async function loadReservedTransactionMap(token: string): Promise<Map<number, number>> {
	const reservedMap = new Map<number, number>();
	let pageNumber = 0;
	let totalPages = 1;

	while (pageNumber < totalPages) {
		const path =
			pageNumber === 0
				? API_ENDPOINTS.marketplaceTransactionsMine
				: `${API_ENDPOINTS.marketplaceTransactionsMine}?page=${pageNumber}&size=100`;
		const response = await apiRequest(path, token);
		requireOk(response, 'No se pudieron cargar tus transacciones');
		const parsed = parseTransactionsResponse(
			await responseJson(response, 'No se pudo leer la lista de transacciones.'),
		);
		for (const tx of parsed.transactions) {
			if (tx.status === 'RESERVADO') {
				reservedMap.set(tx.itemId, tx.transactionId);
			}
		}
		totalPages = parsed.totalPages;
		pageNumber += 1;
	}

	return reservedMap;
}

async function loadCatalogItems(token: string, userId: number): Promise<CatalogItem[]> {
	const items = await loadOwnedItems(token, userId);
	const mainImages = new Map<number, string | null>();
	for (let index = 0; index < items.length; index += 6) {
		const batch = items.slice(index, index + 6);
		const batchImages = await Promise.all(
			batch.map((item) => loadMainImage(token, item.itemId)),
		);
		batch.forEach((item, batchIndex) => {
			mainImages.set(item.itemId, batchImages[batchIndex]);
		});
	}

	return items.map((item) => ({
		...item,
		mainImageUrl: mainImages.get(item.itemId) ?? null,
	}));
}

function createPlaceholder(): HTMLDivElement {
	const placeholder = document.createElement('div');
	placeholder.className = 'product-placeholder';
	placeholder.setAttribute('role', 'img');
	placeholder.setAttribute('aria-label', 'Sin imagen disponible');
	return placeholder;
}

function createFavoriteVisual(): HTMLButtonElement {
	const button = document.createElement('button');
	button.type = 'button';
	button.className = 'product-favorite-visual';
	button.disabled = true;
	button.tabIndex = -1;
	button.setAttribute('aria-hidden', 'true');
	button.title = 'Los productos propios no se pueden guardar en favoritos';

	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	path.setAttribute(
		'd',
		'M12 20.5 4.9 13.8a4.6 4.6 0 0 1 6.5-6.5L12 7.9l.6-.6a4.6 4.6 0 0 1 6.5 6.5L12 20.5Z',
	);
	svg.append(path);
	button.append(svg);
	return button;
}

function createButton(label: string, className: string): HTMLButtonElement {
	const button = document.createElement('button');
	button.type = 'button';
	button.className = className;
	button.textContent = label;
	return button;
}

interface CardHandlers {
	onEdit: (item: CatalogItem) => void;
	onDelete: (item: CatalogItem) => void;
	onCompleteReservation: (item: CatalogItem, transactionId: number, button: HTMLButtonElement) => void;
	onCancelReservation: (item: CatalogItem, transactionId: number, button: HTMLButtonElement) => void;
}

function createProductCard(
	item: CatalogItem,
	user: UserProfile,
	reservedTransactionId: number | undefined,
	handlers: CardHandlers,
): HTMLElement {
	const card = document.createElement('article');
	card.className = 'product-card';

	const media = document.createElement('div');
	media.className = 'product-media';

	const badge = document.createElement('span');
	badge.className = `product-badge ${item.saleStatus.toLowerCase()}`;
	badge.textContent = parseSaleStatusLabel(item.saleStatus);
	media.append(badge, createFavoriteVisual());

	if (item.mainImageUrl) {
		const image = document.createElement('img');
		image.src = item.mainImageUrl;
		image.alt = item.title;
		image.loading = 'lazy';
		image.addEventListener('error', () => image.replaceWith(createPlaceholder()), {
			once: true,
		});
		media.prepend(image);
	} else {
		media.prepend(createPlaceholder());
	}

	const body = document.createElement('div');
	body.className = 'product-body';
	const title = document.createElement('h2');
	title.className = 'product-title';
	title.textContent = item.title;
	const price = document.createElement('p');
	price.className = 'product-price';
	price.textContent = currencyFormatter.format(item.price);
	body.append(title, price);

	if (item.studentId === user.userId) {
		const actions = document.createElement('div');
		actions.className = 'product-actions';

		if (item.saleStatus === 'RESERVADO') {
			const completeButton = createButton('Marcar como entregado', 'product-primary-button');
			const cancelButton = createButton('Cancelar reserva', 'catalog-secondary-button');

			if (reservedTransactionId === undefined) {
				completeButton.disabled = true;
				cancelButton.disabled = true;
				completeButton.title = 'No se encontró una transacción RESERVADO asociada.';
				cancelButton.title = 'No se encontró una transacción RESERVADO asociada.';
			} else {
				completeButton.addEventListener('click', () =>
					handlers.onCompleteReservation(item, reservedTransactionId, completeButton),
				);
				cancelButton.addEventListener('click', () =>
					handlers.onCancelReservation(item, reservedTransactionId, cancelButton),
				);
			}

			const secondaryRow = document.createElement('div');
			secondaryRow.className = 'product-secondary-row';
			const editButton = createButton('Editar', 'catalog-secondary-button');
			editButton.addEventListener('click', () => handlers.onEdit(item));
			const deleteButton = createButton('Eliminar', 'catalog-danger-button');
			deleteButton.addEventListener('click', () => handlers.onDelete(item));
			secondaryRow.append(editButton, deleteButton);

			actions.append(completeButton, cancelButton, secondaryRow);
		} else {
			const editButton = createButton('Editar', 'product-primary-button');
			editButton.addEventListener('click', () => handlers.onEdit(item));
			const deleteButton = createButton('Eliminar', 'catalog-danger-button');
			deleteButton.addEventListener('click', () => handlers.onDelete(item));
			actions.append(editButton, deleteButton);
		}

		body.append(actions);
	}

	card.append(media, body);
	return card;
}

export async function setupCatalogPage(): Promise<void> {
	const catalogRoot = document.getElementById('catalog-root');
	const productGrid = document.getElementById('product-grid');
	const catalogEmpty = document.getElementById('catalog-empty');
	const catalogError = document.getElementById('catalog-error');
	const errorRetry = document.getElementById('retry-catalog');
	if (
		!(catalogRoot instanceof HTMLElement) ||
		!(productGrid instanceof HTMLElement) ||
		!(catalogEmpty instanceof HTMLElement) ||
		!(catalogError instanceof HTMLElement) ||
		!(errorRetry instanceof HTMLButtonElement)
	) {
		return;
	}
	const pageRoot: HTMLElement = catalogRoot;
	const productGridElement: HTMLElement = productGrid;
	const emptyStateElement: HTMLElement = catalogEmpty;
	const errorStateElement: HTMLElement = catalogError;

	let token: string | null;
	try {
		token = localStorage.getItem('access_token');
	} catch {
		setHidden('catalog-filters-skeleton', true);
		catalogRoot.setAttribute('aria-busy', 'false');
		productGrid.hidden = true;
		catalogError.hidden = false;
		setText('catalog-error-message', 'No se pudo acceder al almacenamiento de sesión.');
		return;
	}

	if (!token) {
		window.location.assign('/login');
		return;
	}
	const accessToken = token;

	let user: UserProfile | null = null;
	let products: CatalogItem[] = [];
	let reservedTransactions = new Map<number, number>();
	let activeFilter: SaleStatus = 'DISPONIBLE';
	let editingItem: AcademicItem | null = null;
	let editRequestId = 0;
	let deletingItem: CatalogItem | null = null;

	const filterButtons = Array.from(
		document.querySelectorAll<HTMLButtonElement>('[data-filter]'),
	);
	const editDialog = document.getElementById('edit-dialog');
	const editForm = document.getElementById('edit-form');
	const editFields = document.getElementById('edit-fields');
	const saveEdit = document.getElementById('save-edit');
	const editTitle = document.getElementById('edit-title');
	const editDescription = document.getElementById('edit-description');
	const editPrice = document.getElementById('edit-price');
	const editStatusDisplay = document.getElementById('edit-status-display');
	const deleteDialog = document.getElementById('delete-dialog');
	const confirmDelete = document.getElementById('confirm-delete');

	function ownerCanManage(item: CatalogItem): boolean {
		return user !== null && item.studentId === user.userId;
	}

	function updateCounts(): void {
		setText(
			'available-count',
			String(products.filter((item) => item.saleStatus === 'DISPONIBLE').length),
		);
		setText(
			'reserved-count',
			String(products.filter((item) => item.saleStatus === 'RESERVADO').length),
		);
		setText(
			'sold-count',
			String(products.filter((item) => item.saleStatus === 'ENTREGADO').length),
		);
	}

	function renderProducts(): void {
		if (!user) return;
		updateCounts();
		productGridElement.replaceChildren();
		const visibleItems = products.filter(
			(item) => item.saleStatus === activeFilter,
		);
		for (const item of visibleItems) {
			productGridElement.append(
				createProductCard(
					item,
					user,
					reservedTransactions.get(item.itemId),
					{
						onEdit: (product) => void openEdit(product),
						onDelete: (product) => openDeleteConfirmation(product),
						onCompleteReservation: (product, transactionId, button) =>
							void handleReservationAction(product, transactionId, 'complete', button),
						onCancelReservation: (product, transactionId, button) =>
							void handleReservationAction(product, transactionId, 'cancel', button),
					},
				),
			);
		}

		const hasNoProducts = products.length === 0;
		const hasReservedProducts = products.some(
			(item) => item.saleStatus === 'RESERVADO',
		);
		productGridElement.hidden = visibleItems.length === 0;
		emptyStateElement.hidden = visibleItems.length > 0;
		setHidden('empty-publish-link', !hasNoProducts);
		setHidden(
			'show-reserved-button',
			hasNoProducts || activeFilter === 'RESERVADO' || !hasReservedProducts,
		);

		if (hasNoProducts) {
			setText('empty-title', 'Todavía no tienes productos publicados');
			setText('empty-copy', 'Publica tu primer producto para que aparezca en tu catálogo.');
		} else if (activeFilter === 'DISPONIBLE') {
			setText('empty-title', 'No tienes productos en venta');
			setText('empty-copy', 'Tus productos vendidos o reservados siguen disponibles en sus pestañas.');
		} else if (activeFilter === 'ENTREGADO') {
			setText('empty-title', 'No tienes productos vendidos');
			setText('empty-copy', 'Los productos entregados aparecerán aquí.');
		} else {
			setText('empty-title', 'No tienes productos reservados');
			setText('empty-copy', 'Los productos reservados aparecerán aquí.');
		}
	}

	function setActiveFilter(filter: SaleStatus): void {
		activeFilter = filter;
		for (const button of filterButtons) {
			const selected = button.dataset.filter === filter;
			button.classList.toggle('is-selected', selected);
			button.setAttribute('aria-pressed', String(selected));
		}
		renderProducts();
	}

	function showFatalError(message: string): void {
		pageRoot.setAttribute('aria-busy', 'false');
		setHidden('catalog-filters-skeleton', true);
		setHidden('catalog-filters', true);
		productGridElement.hidden = true;
		emptyStateElement.hidden = true;
		errorStateElement.hidden = false;
		setText('catalog-error-message', message);
	}

	async function handleReservationAction(
		product: CatalogItem,
		transactionId: number,
		action: 'complete' | 'cancel',
		triggerButton: HTMLButtonElement,
	): Promise<void> {
		if (!ownerCanManage(product)) return;
		triggerButton.disabled = true;

		const endpoint =
			action === 'complete'
				? API_ENDPOINTS.marketplaceTransactionComplete(transactionId)
				: API_ENDPOINTS.marketplaceTransactionCancel(transactionId);
		const actionError =
			action === 'complete'
				? 'No se pudo marcar el producto como entregado'
				: 'No se pudo cancelar la reserva';

		try {
			const response = await apiRequest(endpoint, accessToken, { method: 'POST' });
			requireOk(response, actionError);

			const nextStatus: SaleStatus = action === 'complete' ? 'ENTREGADO' : 'DISPONIBLE';
			reservedTransactions.delete(product.itemId);
			products = products.map((item) =>
				item.itemId === product.itemId ? { ...item, saleStatus: nextStatus } : item,
			);
			renderProducts();
			showFeedback(
				action === 'complete'
					? 'El producto se ha marcado como entregado.'
					: 'La reserva se ha cancelado y el producto vuelve a estar en venta.',
			);
		} catch (error) {
			if (error instanceof AuthenticationRedirected) return;
			triggerButton.disabled = false;
			showFeedback(errorMessage(error, `${actionError}.`));
		}
	}

	async function openEdit(product: CatalogItem): Promise<void> {
		if (!ownerCanManage(product)) return;
		if (
			!(editDialog instanceof HTMLDialogElement) ||
			!(editFields instanceof HTMLFieldSetElement) ||
			!(saveEdit instanceof HTMLButtonElement)
		) {
			showFeedback('No se pudo abrir el formulario de edición.');
			return;
		}

		const requestId = ++editRequestId;
		editDialog.showModal();
		editFields.disabled = true;
		saveEdit.disabled = true;
		setText('edit-feedback', 'Cargando los datos actuales del producto...');
		editingItem = null;

		try {
			const response = await apiRequest(
				API_ENDPOINTS.academicItem(product.itemId),
				accessToken,
			);
			requireOk(response, 'No se pudieron cargar los datos del producto');
			const detail = parseAcademicItem(
				await responseJson(response, 'No se pudieron leer los datos del producto.'),
			);
			if (requestId !== editRequestId || !editDialog.open) return;
			if (!user || detail.studentId !== user.userId) {
				throw new Error('No tienes permiso para editar este producto.');
			}
			editingItem = detail;
			if (editTitle instanceof HTMLInputElement) editTitle.value = detail.title;
			if (editDescription instanceof HTMLTextAreaElement) {
				editDescription.value = detail.description;
			}
			if (editPrice instanceof HTMLInputElement) {
				editPrice.value = String(detail.price);
			}
			if (editStatusDisplay instanceof HTMLInputElement) {
				editStatusDisplay.value = parseSaleStatusLabel(detail.saleStatus);
			}
			editFields.disabled = false;
			saveEdit.disabled = false;
			setText('edit-feedback', 'Actualiza los campos que quieras cambiar.');
		} catch (error) {
			if (error instanceof AuthenticationRedirected) return;
			if (requestId !== editRequestId) return;
			setText('edit-feedback', errorMessage(error, 'No se pudieron cargar los datos.'));
			showFeedback(errorMessage(error, 'No se pudieron cargar los datos del producto.'));
		}
	}

	function openDeleteConfirmation(product: CatalogItem): void {
		if (!ownerCanManage(product)) return;
		if (!(deleteDialog instanceof HTMLDialogElement)) {
			showFeedback('No se pudo abrir la confirmación de eliminación.');
			return;
		}
		deletingItem = product;
		setText('delete-feedback', '');
		setText(
			'delete-dialog-copy',
			`¿Seguro que quieres eliminar «${product.title}»? Esta acción no se puede deshacer.`,
		);
		deleteDialog.showModal();
	}

	for (const button of filterButtons) {
		button.addEventListener('click', () => {
			const filter = button.dataset.filter;
			if (filter === 'DISPONIBLE' || filter === 'ENTREGADO' || filter === 'RESERVADO') {
				setActiveFilter(filter);
			}
		});
	}

	const showReservedButton = document.getElementById('show-reserved-button');
	showReservedButton?.addEventListener('click', () => setActiveFilter('RESERVADO'));

	const cancelEdit = document.getElementById('cancel-edit');
	cancelEdit?.addEventListener('click', () => {
		editRequestId += 1;
		if (editDialog instanceof HTMLDialogElement) editDialog.close();
		editingItem = null;
	});

	if (editForm instanceof HTMLFormElement) {
		editForm.addEventListener('submit', async (event) => {
			event.preventDefault();
			const itemBeingEdited = editingItem;
			if (
				!itemBeingEdited ||
				!user ||
				itemBeingEdited.studentId !== user.userId ||
				!(editTitle instanceof HTMLInputElement) ||
				!(editDescription instanceof HTMLTextAreaElement) ||
				!(editPrice instanceof HTMLInputElement) ||
				!(saveEdit instanceof HTMLButtonElement)
			) {
				setText('edit-feedback', 'No se pudo validar el producto para guardar.');
				return;
			}

			const price = Number(editPrice.value);
			if (
				!editTitle.value.trim() ||
				!editDescription.value.trim() ||
				!Number.isFinite(price) ||
				price < 0
			) {
				setText('edit-feedback', 'Revisa el título, la descripción y el precio.');
				return;
			}

			const payload: UpdateAcademicItem = {
				categoryId: itemBeingEdited.categoryId,
				title: editTitle.value.trim(),
				description: editDescription.value.trim(),
				price,
				itemCondition: itemBeingEdited.itemCondition,
				listingType: itemBeingEdited.listingType,
				saleStatus: itemBeingEdited.saleStatus,
			};
			saveEdit.disabled = true;
			setText('edit-feedback', 'Guardando cambios...');

			try {
				const response = await apiRequest(
					API_ENDPOINTS.academicItem(itemBeingEdited.itemId),
					accessToken,
					{
						method: 'PUT',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify(payload),
					},
				);
				requireOk(response, 'No se pudieron guardar los cambios');
				const editedItemId = itemBeingEdited.itemId;
				products = products.map((item) =>
					item.itemId === editedItemId ? { ...item, ...payload } : item,
				);
				if (editDialog instanceof HTMLDialogElement && editDialog.open) {
					editDialog.close();
				}
				if (editingItem?.itemId === editedItemId) editingItem = null;
				renderProducts();
				showFeedback('Los cambios se han guardado.');
			} catch (error) {
				if (error instanceof AuthenticationRedirected) return;
				setText(
					'edit-feedback',
					errorMessage(error, 'No se pudieron guardar los cambios.'),
				);
				saveEdit.disabled = false;
				showFeedback(errorMessage(error, 'No se pudieron guardar los cambios.'));
			}
		});
	}

	const cancelDelete = document.getElementById('cancel-delete');
	cancelDelete?.addEventListener('click', () => {
		if (deleteDialog instanceof HTMLDialogElement) deleteDialog.close();
		deletingItem = null;
	});

	if (confirmDelete instanceof HTMLButtonElement) {
		confirmDelete.addEventListener('click', async () => {
			if (!deletingItem || !ownerCanManage(deletingItem)) return;
			const itemId = deletingItem.itemId;
			confirmDelete.disabled = true;
			setText('delete-feedback', 'Eliminando producto...');
			try {
				const response = await apiRequest(
					API_ENDPOINTS.academicItem(itemId),
					accessToken,
					{ method: 'DELETE' },
				);
				requireOk(response, 'No se pudo eliminar el producto');
				products = products.filter((item) => item.itemId !== itemId);
				reservedTransactions.delete(itemId);
				if (deleteDialog instanceof HTMLDialogElement) deleteDialog.close();
				deletingItem = null;
				renderProducts();
				showFeedback('El producto se ha eliminado.');
			} catch (error) {
				if (error instanceof AuthenticationRedirected) return;
				setText(
					'delete-feedback',
					errorMessage(error, 'No se pudo eliminar el producto.'),
				);
				showFeedback(errorMessage(error, 'No se pudo eliminar el producto.'));
			} finally {
				confirmDelete.disabled = false;
			}
		});
	}

	errorRetry.addEventListener('click', () => window.location.reload());

	try {
		const userResponse = await apiRequest(API_ENDPOINTS.me, accessToken);
		requireOk(userResponse, 'No se pudo cargar el usuario');
		user = parseUser(await responseJson(userResponse, 'No se pudo leer el usuario.'));

		const displayName = document.getElementById('profile-display-name');
		if (displayName) displayName.textContent = user.username;
		const avatar = document.getElementById('profile-sidebar-avatar');
		if (avatar) avatar.textContent = user.username.trim().charAt(0).toLocaleUpperCase();
		const memberSince = document.getElementById('profile-member-since');
		const year = user.createDate?.match(/^\d{4}/)?.[0];
		if (memberSince && year) {
			memberSince.textContent = `Miembro desde ${year}`;
			memberSince.hidden = false;
		}

		products = await loadCatalogItems(accessToken, user.userId);
		if (products.some((item) => item.saleStatus === 'RESERVADO')) {
			try {
				reservedTransactions = await loadReservedTransactionMap(accessToken);
			} catch (txError) {
				if (txError instanceof AuthenticationRedirected) return;
				showFeedback(
					errorMessage(
						txError,
						'No se pudieron cargar las transacciones de los productos reservados.',
					),
				);
			}
		}

		pageRoot.setAttribute('aria-busy', 'false');
		setHidden('catalog-filters-skeleton', true);
		setHidden('catalog-filters', false);
		errorStateElement.hidden = true;
		renderProducts();
	} catch (error) {
		if (error instanceof AuthenticationRedirected) return;
		showFatalError(errorMessage(error, 'No se pudo cargar tu catálogo.'));
	}
}
