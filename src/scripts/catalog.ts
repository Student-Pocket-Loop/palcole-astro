import { ApiError, getErrorMessage } from '../services/authService';
import { fetchOwnedCatalogItems, type CatalogItem } from '../services/catalogService';
import { addFavorite, isFavorite, removeFavorite } from '../services/marketService';
import { requireUser } from '../services/tokenService';
import type { SaleStatus } from '../types/market';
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

	const action = document.createElement('a');
	action.className = 'catalog-card-button';
	action.href = detailUrl;
	action.textContent = item.saleStatus === 'DISPONIBLE' ? 'Comprar' : 'Ver artículo';

	body.append(title, price, action);
	card.append(media, body);
	return card;
}

export async function setupCatalogPage(): Promise<void> {
	const grid = document.getElementById('catalog-grid');
	const status = document.getElementById('catalog-status');
	const empty = document.getElementById('catalog-empty');
	const emptyTitle = document.getElementById('empty-title');
	const emptyCopy = document.getElementById('empty-copy');
	const reviewsLink = document.getElementById('catalog-reviews-link');
	const filterButtons = Array.from(
		document.querySelectorAll<HTMLButtonElement>('.catalog-filter-pill[data-filter]'),
	);

	if (!grid || !status || !empty) {
		return;
	}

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
			grid.append(createCatalogCard(item, user.userId, favoriteState));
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
