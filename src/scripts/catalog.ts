import { ApiError, getErrorMessage } from '../services/authService';
import {
	deleteCatalogItem,
	fetchOwnedCatalogItems,
	updateCatalogItem,
	type CatalogItem,
} from '../services/catalogService';
import { addFavorite, isFavorite, removeFavorite } from '../services/marketService';
import { getSellCategories } from '../services/sellService';
import { requireUser } from '../services/tokenService';
import type { Category, ItemCondition, ListingType, SaleStatus } from '../types/market';
import { formatPrice } from '../utils/productCard';
import { renderSidebarRating, renderSidebarSummary } from './profileSidebar';

function setText(id: string, value: string): void {
	const el = document.getElementById(id);
	if (el) el.textContent = value;
}

function getStatusBadge(status: SaleStatus): { label: string; className: string } {
	switch (status) {
		case 'RESERVADO':
			return { label: 'Reservado', className: 'catalog-badge is-reserved' };
		case 'ENTREGADO':
			return { label: 'Vendido', className: 'catalog-badge is-sold' };
		default:
			return { label: 'En venta', className: 'catalog-badge' };
	}
}

function createImageFallback(): HTMLDivElement {
	const fallback = document.createElement('div');
	fallback.className = 'catalog-card-fallback';

	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('fill', 'none');
	svg.setAttribute('stroke', 'currentColor');
	svg.setAttribute('stroke-width', '1.5');
	svg.setAttribute('aria-hidden', 'true');

	const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
	rect.setAttribute('x', '3');
	rect.setAttribute('y', '3');
	rect.setAttribute('width', '18');
	rect.setAttribute('height', '18');
	rect.setAttribute('rx', '2');

	const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
	circle.setAttribute('cx', '8.5');
	circle.setAttribute('cy', '8.5');
	circle.setAttribute('r', '1.5');

	const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	path.setAttribute('d', 'm21 15-5-5L5 21');

	svg.append(rect, circle, path);

	const label = document.createElement('span');
	label.textContent = 'Sin imagen';

	fallback.append(svg, label);
	return fallback;
}

function createHeartIcon(): SVGSVGElement {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('fill', 'none');
	svg.setAttribute('stroke', 'currentColor');
	svg.setAttribute('stroke-width', '1.8');
	svg.setAttribute('stroke-linecap', 'round');
	svg.setAttribute('stroke-linejoin', 'round');
	svg.setAttribute('aria-hidden', 'true');

	const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	path.setAttribute(
		'd',
		'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z',
	);
	svg.append(path);
	return svg;
}

function createCatalogCard(
	item: CatalogItem,
	userId: number,
	favoriteState: Map<number, boolean>,
	onEdit: (item: CatalogItem) => void,
	onDelete: (item: CatalogItem) => void,
): HTMLElement {
	const detailUrl = `/academicItem?id=${encodeURIComponent(item.itemId)}`;

	const card = document.createElement('article');
	card.className = 'catalog-card';

	const media = document.createElement('div');
	media.className = 'catalog-card-media';

	const link = document.createElement('a');
	link.className = 'catalog-card-link';
	link.href = detailUrl;
	link.setAttribute('aria-label', `Ver ${item.title}`);

	if (item.mainImageUrl) {
		const img = document.createElement('img');
		img.src = item.mainImageUrl;
		img.alt = item.title;
		img.loading = 'lazy';
		img.addEventListener('error', () => img.replaceWith(createImageFallback()), {
			once: true,
		});
		link.append(img);
	} else {
		link.append(createImageFallback());
	}

	const badgeInfo = getStatusBadge(item.saleStatus);
	const badge = document.createElement('span');
	badge.className = badgeInfo.className;
	badge.textContent = badgeInfo.label;

	const favButton = document.createElement('button');
	favButton.type = 'button';
	favButton.className = 'catalog-favorite-btn';
	const isFav = favoriteState.get(item.itemId) ?? false;
	favButton.setAttribute('aria-pressed', String(isFav));
	favButton.setAttribute('aria-label', isFav ? 'Quitar de favoritos' : 'Añadir a favoritos');
	favButton.append(createHeartIcon());

	favButton.addEventListener('click', async () => {
		const currentlyFav = favButton.getAttribute('aria-pressed') === 'true';
		favButton.disabled = true;
		try {
			if (currentlyFav) {
				await removeFavorite(userId, item.itemId);
				favoriteState.set(item.itemId, false);
				favButton.setAttribute('aria-pressed', 'false');
				favButton.setAttribute('aria-label', 'Añadir a favoritos');
			} else {
				await addFavorite(userId, item.itemId);
				favoriteState.set(item.itemId, true);
				favButton.setAttribute('aria-pressed', 'true');
				favButton.setAttribute('aria-label', 'Quitar de favoritos');
			}
		} catch (error) {
			const status = document.getElementById('catalog-status');
			if (status) {
				status.textContent = getErrorMessage(error);
				status.classList.add('is-error');
				status.hidden = false;
			}
		} finally {
			favButton.disabled = false;
		}
	});

	media.append(link, badge, favButton);

	const body = document.createElement('div');
	body.className = 'catalog-card-body';

	const title = document.createElement('h2');
	title.className = 'catalog-card-title';
	title.textContent = item.title;

	const price = document.createElement('p');
	price.className = 'catalog-card-price';
	price.textContent = formatPrice(item);

	const manageRow = document.createElement('div');
	manageRow.className = 'catalog-card-manage';

	const editButton = document.createElement('button');
	editButton.type = 'button';
	editButton.className = 'catalog-action-btn';
	editButton.textContent = 'Editar';
	editButton.setAttribute('aria-label', `Editar ${item.title}`);
	editButton.addEventListener('click', () => onEdit(item));

	const deleteButton = document.createElement('button');
	deleteButton.type = 'button';
	deleteButton.className = 'catalog-action-btn is-danger';
	deleteButton.textContent = 'Eliminar';
	deleteButton.setAttribute('aria-label', `Eliminar ${item.title}`);
	deleteButton.addEventListener('click', () => onDelete(item));

	body.append(title, price);
	if (item.saleStatus !== 'DISPONIBLE') {
		const action = document.createElement('a');
		action.className = 'catalog-card-button';
		action.href = detailUrl;
		action.textContent = 'Ver artículo';
		body.append(action);
	}
	if (item.saleStatus === 'DISPONIBLE') {
		manageRow.append(editButton, deleteButton);
		body.append(manageRow);
	}
	card.append(media, body);
	return card;
}

export async function setupCatalogPage(): Promise<void> {
	const grid = document.getElementById('catalog-grid');
	const status = document.getElementById('catalog-status');
	const empty = document.getElementById('catalog-empty');
	const emptyTitle = document.getElementById('empty-title');
	const emptyCopy = document.getElementById('empty-copy');
	const feedback = document.getElementById('catalog-feedback');
	const reviewsLink = document.getElementById('catalog-reviews-link');
	const filterButtons = Array.from(
		document.querySelectorAll<HTMLButtonElement>('.catalog-filter-pill[data-filter]'),
	);

	const editDialog = document.getElementById('catalog-edit-dialog');
	const editForm = document.getElementById('catalog-edit-form');
	const editTitleInput = document.getElementById('edit-title');
	const editCategorySelect = document.getElementById('edit-category');
	const editConditionSelect = document.getElementById('edit-condition');
	const editListingTypeSelect = document.getElementById('edit-listing-type');
	const editPriceInput = document.getElementById('edit-price');
	const editDescriptionInput = document.getElementById('edit-description');
	const editError = document.getElementById('catalog-edit-error');
	const editSubmitButton = document.getElementById('catalog-edit-submit');
	const editCloseButton = document.getElementById('catalog-edit-close');
	const editCancelButton = document.getElementById('catalog-edit-cancel');

	const deleteDialog = document.getElementById('catalog-delete-dialog');
	const deleteMessage = document.getElementById('catalog-delete-message');
	const deleteError = document.getElementById('catalog-delete-error');
	const deleteConfirmButton = document.getElementById('catalog-delete-confirm');
	const deleteCloseButton = document.getElementById('catalog-delete-close');
	const deleteCancelButton = document.getElementById('catalog-delete-cancel');

	if (!grid || !status || !empty) {
		return;
	}

	const showFeedback = (message: string, isError = false) => {
		if (!feedback) return;
		feedback.textContent = message;
		feedback.classList.toggle('is-error', isError);
		feedback.hidden = false;
	};

	const hideFeedback = () => {
		if (!feedback) return;
		feedback.hidden = true;
		feedback.textContent = '';
	};

	let user;
	try {
		user = await requireUser();
	} catch (error) {
		status.textContent = getErrorMessage(error);
		status.classList.add('is-error');
		status.hidden = false;
		return;
	}

	if (!user) {
		return;
	}

	renderSidebarSummary(user);

	if (reviewsLink instanceof HTMLAnchorElement) {
		reviewsLink.href = `/seller-reviews?id=${encodeURIComponent(user.userId)}`;
	}

	void renderSidebarRating(user.userId).then((count) => {
		setText('count-reviews', String(count));
	});

	let activeFilter: SaleStatus = 'DISPONIBLE';
	let allItems: CatalogItem[] = [];
	const favoriteState = new Map<number, boolean>();
	let cachedCategories: Category[] = [];
	let editingItem: CatalogItem | null = null;
	let deletingItem: CatalogItem | null = null;

	const syncPriceFieldMode = () => {
		if (
			!(editListingTypeSelect instanceof HTMLSelectElement) ||
			!(editPriceInput instanceof HTMLInputElement)
		) {
			return;
		}
		const requiresPrice = editListingTypeSelect.value === 'VENTA';
		editPriceInput.disabled = !requiresPrice;
		if (!requiresPrice) {
			editPriceInput.value = '0.00';
		}
	};

	const populateCategories = async (selectedCategoryId: number) => {
		if (!(editCategorySelect instanceof HTMLSelectElement)) return;
		if (cachedCategories.length === 0) {
			cachedCategories = await getSellCategories();
		}

		editCategorySelect.replaceChildren();
		const placeholder = document.createElement('option');
		placeholder.value = '';
		placeholder.disabled = true;
		placeholder.textContent = 'Selecciona una categoría';
		editCategorySelect.append(placeholder);

		for (const category of cachedCategories) {
			const option = document.createElement('option');
			option.value = String(category.categoryId);
			option.textContent = category.name;
			editCategorySelect.append(option);
		}
		editCategorySelect.value = String(selectedCategoryId);
	};

	const openEditModal = async (item: CatalogItem) => {
		if (
			item.saleStatus !== 'DISPONIBLE' ||
			!(editDialog instanceof HTMLDialogElement) ||
			!(editTitleInput instanceof HTMLInputElement) ||
			!(editConditionSelect instanceof HTMLSelectElement) ||
			!(editListingTypeSelect instanceof HTMLSelectElement) ||
			!(editPriceInput instanceof HTMLInputElement) ||
			!(editDescriptionInput instanceof HTMLTextAreaElement)
		) {
			return;
		}

		hideFeedback();
		editingItem = item;
		editTitleInput.value = item.title;
		editConditionSelect.value = item.itemCondition;
		editListingTypeSelect.value = item.listingType;
		editPriceInput.value =
			item.price != null ? Number(item.price).toFixed(2) : '0.00';
		editDescriptionInput.value = item.description;
		syncPriceFieldMode();

		if (editError) {
			editError.hidden = true;
			editError.textContent = '';
		}

		editDialog.showModal();

		try {
			await populateCategories(item.categoryId);
		} catch (error) {
			if (editError) {
				editError.textContent = getErrorMessage(error);
				editError.hidden = false;
			}
		}
	};

	const openDeleteModal = (item: CatalogItem) => {
		if (item.saleStatus !== 'DISPONIBLE' || !(deleteDialog instanceof HTMLDialogElement)) return;
		hideFeedback();
		deletingItem = item;
		if (deleteMessage) {
			deleteMessage.textContent = `¿Seguro que quieres eliminar «${item.title}»? El artículo, sus fotos y el historial de sus reservas canceladas se eliminarán de forma permanente.`;
		}
		if (deleteError) {
			deleteError.hidden = true;
			deleteError.textContent = '';
		}
		deleteDialog.showModal();
	};

	editListingTypeSelect?.addEventListener('change', syncPriceFieldMode);

	editCloseButton?.addEventListener('click', () => {
		if (editDialog instanceof HTMLDialogElement) editDialog.close();
	});
	editCancelButton?.addEventListener('click', () => {
		if (editDialog instanceof HTMLDialogElement) editDialog.close();
	});
	editDialog?.addEventListener('click', (event) => {
		if (event.target === editDialog && editDialog instanceof HTMLDialogElement) {
			editDialog.close();
		}
	});

	deleteCloseButton?.addEventListener('click', () => {
		if (deleteDialog instanceof HTMLDialogElement) deleteDialog.close();
	});
	deleteCancelButton?.addEventListener('click', () => {
		if (deleteDialog instanceof HTMLDialogElement) deleteDialog.close();
	});
	deleteDialog?.addEventListener('click', (event) => {
		if (event.target === deleteDialog && deleteDialog instanceof HTMLDialogElement) {
			deleteDialog.close();
		}
	});

	const renderGrid = () => {
		const filtered = allItems.filter((item) => item.saleStatus === activeFilter);
		grid.replaceChildren();

		if (filtered.length === 0) {
			grid.hidden = true;
			empty.hidden = false;
			if (emptyTitle && emptyCopy) {
				if (activeFilter === 'DISPONIBLE') {
					emptyTitle.textContent = 'No tienes artículos en venta';
					emptyCopy.textContent = 'Publica tu primer producto para que aparezca en tu catálogo.';
				} else if (activeFilter === 'ENTREGADO') {
					emptyTitle.textContent = 'Todavía no tienes artículos vendidos';
					emptyCopy.textContent = 'Aquí aparecerán los productos que hayas entregado.';
				} else {
					emptyTitle.textContent = 'No tienes artículos reservados';
					emptyCopy.textContent = 'Aquí aparecerán tus productos reservados por otros estudiantes.';
				}
			}
			return;
		}

		empty.hidden = true;
		grid.hidden = false;

		for (const item of filtered) {
			grid.append(
				createCatalogCard(
					item,
					user.userId,
					favoriteState,
					(selected) => void openEditModal(selected),
					(selected) => openDeleteModal(selected),
				),
			);
		}
	};

	const updateCounters = () => {
		const available = allItems.filter((item) => item.saleStatus === 'DISPONIBLE').length;
		const sold = allItems.filter((item) => item.saleStatus === 'ENTREGADO').length;
		const reserved = allItems.filter((item) => item.saleStatus === 'RESERVADO').length;
		setText('count-available', String(available));
		setText('count-sold', String(sold));
		setText('count-reserved', String(reserved));
	};

	if (editForm instanceof HTMLFormElement) {
		editForm.addEventListener('submit', async (event) => {
			event.preventDefault();
			if (
				editingItem?.saleStatus !== 'DISPONIBLE' ||
				!(editDialog instanceof HTMLDialogElement) ||
				!(editTitleInput instanceof HTMLInputElement) ||
				!(editCategorySelect instanceof HTMLSelectElement) ||
				!(editConditionSelect instanceof HTMLSelectElement) ||
				!(editListingTypeSelect instanceof HTMLSelectElement) ||
				!(editPriceInput instanceof HTMLInputElement) ||
				!(editDescriptionInput instanceof HTMLTextAreaElement)
			) {
				return;
			}

			const title = editTitleInput.value.trim();
			const categoryId = Number(editCategorySelect.value);
			const itemCondition = editConditionSelect.value as ItemCondition;
			const listingType = editListingTypeSelect.value as ListingType;
			const description = editDescriptionInput.value.trim();
			const parsedPrice =
				listingType === 'VENTA' ? Number(editPriceInput.value.replace(',', '.')) : 0;

			if (!title) {
				if (editError) {
					editError.textContent = 'El título es obligatorio.';
					editError.hidden = false;
				}
				return;
			}

			if (!Number.isInteger(categoryId) || categoryId <= 0) {
				if (editError) {
					editError.textContent = 'Selecciona una categoría válida.';
					editError.hidden = false;
				}
				return;
			}

			if (!description) {
				if (editError) {
					editError.textContent = 'La descripción es obligatoria.';
					editError.hidden = false;
				}
				return;
			}

			if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
				if (editError) {
					editError.textContent = 'Introduce un precio válido igual o mayor que 0.';
					editError.hidden = false;
				}
				return;
			}

			if (editError) {
				editError.hidden = true;
				editError.textContent = '';
			}

			if (editSubmitButton instanceof HTMLButtonElement) {
				editSubmitButton.disabled = true;
				editSubmitButton.textContent = 'Guardando...';
			}

			try {
				const updated = await updateCatalogItem(editingItem.itemId, {
					categoryId,
					title,
					description,
					price: Number(parsedPrice.toFixed(2)),
					itemCondition,
					listingType,
				});

				const preservedImage = updated.mainImageUrl ?? editingItem.mainImageUrl;
				allItems = allItems.map((entry) =>
					entry.itemId === editingItem?.itemId
						? { ...updated, mainImageUrl: preservedImage }
						: entry,
				);
				updateCounters();
				renderGrid();
				editDialog.close();
				showFeedback(`Artículo «${updated.title}» actualizado correctamente.`);
			} catch (error) {
				if (error instanceof ApiError && error.status === 401) {
					window.location.replace('/auth');
					return;
				}
				if (editError) {
					editError.textContent = getErrorMessage(error);
					editError.hidden = false;
				}
			} finally {
				if (editSubmitButton instanceof HTMLButtonElement) {
					editSubmitButton.disabled = false;
					editSubmitButton.textContent = 'Guardar cambios';
				}
			}
		});
	}

	deleteConfirmButton?.addEventListener('click', async () => {
		if (!deletingItem || !(deleteDialog instanceof HTMLDialogElement)) return;

		if (deleteError) {
			deleteError.hidden = true;
			deleteError.textContent = '';
		}
		if (deleteConfirmButton instanceof HTMLButtonElement) {
			deleteConfirmButton.disabled = true;
			deleteConfirmButton.textContent = 'Eliminando...';
		}

		try {
			const deletedTitle = deletingItem.title;
			const deletedId = deletingItem.itemId;
			await deleteCatalogItem(deletedId);
			allItems = allItems.filter((entry) => entry.itemId !== deletedId);
			favoriteState.delete(deletedId);
			updateCounters();
			renderGrid();
			deleteDialog.close();
			showFeedback(`Artículo «${deletedTitle}» eliminado del catálogo.`);
		} catch (error) {
			if (error instanceof ApiError && error.status === 401) {
				window.location.replace('/auth');
				return;
			}
			if (deleteError) {
				deleteError.textContent = getErrorMessage(error);
				deleteError.hidden = false;
			}
		} finally {
			if (deleteConfirmButton instanceof HTMLButtonElement) {
				deleteConfirmButton.disabled = false;
				deleteConfirmButton.textContent = 'Eliminar artículo';
			}
		}
	});

	for (const button of filterButtons) {
		button.addEventListener('click', () => {
			const nextFilter = button.dataset.filter as SaleStatus | undefined;
			if (!nextFilter) return;
			activeFilter = nextFilter;
			for (const other of filterButtons) {
				const selected = other === button;
				other.classList.toggle('is-active', selected);
				other.setAttribute('aria-pressed', String(selected));
			}
			renderGrid();
		});
	}

	try {
		allItems = await fetchOwnedCatalogItems(user.userId);
		updateCounters();
		status.hidden = true;
		renderGrid();

		await Promise.all(
			allItems.map(async (item) => {
				try {
					const fav = await isFavorite(user.userId, item.itemId);
					favoriteState.set(item.itemId, fav);
				} catch {
					favoriteState.set(item.itemId, false);
				}
			}),
		);
		renderGrid();
	} catch (error) {
		if (error instanceof ApiError && error.status === 401) {
			window.location.replace('/auth');
			return;
		}
		status.textContent = getErrorMessage(error);
		status.classList.add('is-error');
		status.hidden = false;
	}
}
