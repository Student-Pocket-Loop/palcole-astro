import { ApiError } from "../services/authService";
import {
	cancelSellerTransaction,
	completeSellerTransaction,
	deleteCatalogAcademicItem,
	fetchAcademicItemDetail,
	fetchOwnedCatalogItems,
	fetchReservedSellerTransactions,
	formatSaleStatusLabel,
	updateCatalogAcademicItem,
	type CatalogItem,
	type UpdateAcademicItemPayload,
} from "../services/catalogService";
import { requireUser } from "../services/tokenService";
import type { User } from "../types/auth";
import type { AcademicItem, ItemCondition, SaleStatus } from "../types/market";
import { formatPrice } from "../utils/productCard";

const VALID_CONDITIONS: ReadonlySet<ItemCondition> = new Set([
	"NUEVO",
	"COMO_NUEVO",
	"USADO",
	"DETERIORADO",
]);

function setText(id: string, value: string): void {
	const element = document.getElementById(id);
	if (element) element.textContent = value;
}

function setHidden(id: string, hidden: boolean): void {
	const element = document.getElementById(id);
	if (element) element.hidden = hidden;
}

function showFeedback(message: string, isError = false): void {
	const feedback = document.getElementById("catalog-feedback");
	if (!feedback) return;
	feedback.textContent = message;
	feedback.classList.toggle("is-error", isError);
	feedback.hidden = false;
}

function errorMessage(error: unknown, fallback: string): string {
	return error instanceof Error && error.message ? error.message : fallback;
}

function handleAuthError(error: unknown): boolean {
	if (error instanceof ApiError && error.status === 401) {
		window.location.replace("/auth");
		return true;
	}
	return false;
}

function createPlaceholder(): HTMLDivElement {
	const placeholder = document.createElement("div");
	placeholder.className = "product-placeholder";
	placeholder.setAttribute("role", "img");
	placeholder.setAttribute("aria-label", "Sin imagen disponible");
	placeholder.textContent = "Sin imagen";
	return placeholder;
}

function createButton(label: string, className: string): HTMLButtonElement {
	const button = document.createElement("button");
	button.type = "button";
	button.className = className;
	button.textContent = label;
	return button;
}

interface CardHandlers {
	onEdit: (item: CatalogItem) => void;
	onDelete: (item: CatalogItem) => void;
	onCompleteReservation: (
		item: CatalogItem,
		transactionId: number,
		button: HTMLButtonElement,
	) => void;
	onCancelReservation: (
		item: CatalogItem,
		transactionId: number,
		button: HTMLButtonElement,
	) => void;
}

function createCatalogCard(
	item: CatalogItem,
	user: User,
	reservedTransactionId: number | undefined,
	handlers: CardHandlers,
): HTMLElement {
	const detailUrl = `/academicItem?id=${encodeURIComponent(item.itemId)}`;

	const card = document.createElement("article");
	card.className = "product-card";

	const media = document.createElement("div");
	media.className = "product-media";

	const mediaLink = document.createElement("a");
	mediaLink.className = "product-media-link";
	mediaLink.href = detailUrl;
	mediaLink.setAttribute("aria-label", `Ver ${item.title}`);

	if (item.mainImageUrl) {
		const image = document.createElement("img");
		image.src = item.mainImageUrl;
		image.alt = item.title;
		image.loading = "lazy";
		image.addEventListener("error", () => image.replaceWith(createPlaceholder()), {
			once: true,
		});
		mediaLink.append(image);
	} else {
		mediaLink.append(createPlaceholder());
	}

	const badge = document.createElement("span");
	badge.className = `product-badge ${item.saleStatus.toLowerCase()}`;
	badge.textContent = formatSaleStatusLabel(item.saleStatus);
	media.append(mediaLink, badge);

	const body = document.createElement("div");
	body.className = "product-body";

	const titleLink = document.createElement("a");
	titleLink.className = "product-title-link";
	titleLink.href = detailUrl;

	const title = document.createElement("h2");
	title.className = "product-title";
	title.textContent = item.title;
	titleLink.append(title);

	const price = document.createElement("p");
	price.className = "product-price";
	price.textContent = formatPrice(item);

	body.append(titleLink, price);

	if (item.studentId === user.userId) {
		const actions = document.createElement("div");
		actions.className = "product-actions";

		if (item.saleStatus === "RESERVADO") {
			const completeButton = createButton("Marcar como entregado", "product-primary-button");
			const cancelButton = createButton("Cancelar reserva", "catalog-secondary-button");

			if (reservedTransactionId === undefined) {
				completeButton.disabled = true;
				cancelButton.disabled = true;
				completeButton.title = "No se encontró una transacción RESERVADO asociada.";
				cancelButton.title = "No se encontró una transacción RESERVADO asociada.";
			} else {
				completeButton.addEventListener("click", () =>
					handlers.onCompleteReservation(item, reservedTransactionId, completeButton),
				);
				cancelButton.addEventListener("click", () =>
					handlers.onCancelReservation(item, reservedTransactionId, cancelButton),
				);
			}

			const secondaryRow = document.createElement("div");
			secondaryRow.className = "product-secondary-row";
			const editButton = createButton("Editar", "catalog-secondary-button");
			editButton.addEventListener("click", () => handlers.onEdit(item));
			const deleteButton = createButton("Eliminar", "catalog-danger-button");
			deleteButton.addEventListener("click", () => handlers.onDelete(item));
			secondaryRow.append(editButton, deleteButton);

			actions.append(completeButton, cancelButton, secondaryRow);
		} else {
			const editButton = createButton("Editar", "product-primary-button");
			editButton.addEventListener("click", () => handlers.onEdit(item));
			const deleteButton = createButton("Eliminar", "catalog-danger-button");
			deleteButton.addEventListener("click", () => handlers.onDelete(item));
			actions.append(editButton, deleteButton);
		}

		body.append(actions);
	}

	card.append(media, body);
	return card;
}

/**
 * Inicializa la página del catálogo del usuario autenticado.
 */
export async function setupCatalogPage(): Promise<void> {
	const catalogRoot = document.getElementById("catalog-root");
	const productGrid = document.getElementById("product-grid");
	const catalogEmpty = document.getElementById("catalog-empty");
	const catalogError = document.getElementById("catalog-error");
	const errorRetry = document.getElementById("retry-catalog");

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

	let user: User | null = null;
	let products: CatalogItem[] = [];
	let reservedTransactions = new Map<number, number>();
	let activeFilter: SaleStatus = "DISPONIBLE";
	let editingItem: AcademicItem | null = null;
	let editRequestId = 0;
	let deletingItem: CatalogItem | null = null;

	const filterButtons = Array.from(
		document.querySelectorAll<HTMLButtonElement>("[data-filter]"),
	);
	const editDialog = document.getElementById("edit-dialog");
	const editForm = document.getElementById("edit-form");
	const editFields = document.getElementById("edit-fields");
	const saveEdit = document.getElementById("save-edit");
	const editTitle = document.getElementById("edit-title");
	const editDescription = document.getElementById("edit-description");
	const editPrice = document.getElementById("edit-price");
	const editCondition = document.getElementById("edit-condition");
	const editStatusDisplay = document.getElementById("edit-status-display");
	const deleteDialog = document.getElementById("delete-dialog");
	const confirmDelete = document.getElementById("confirm-delete");

	function ownerCanManage(item: CatalogItem): boolean {
		return user !== null && item.studentId === user.userId;
	}

	function updateCounts(): void {
		setText(
			"available-count",
			String(products.filter((item) => item.saleStatus === "DISPONIBLE").length),
		);
		setText(
			"reserved-count",
			String(products.filter((item) => item.saleStatus === "RESERVADO").length),
		);
		setText(
			"sold-count",
			String(products.filter((item) => item.saleStatus === "ENTREGADO").length),
		);
	}

	function renderProducts(): void {
		if (!user) return;
		updateCounts();
		productGridElement.replaceChildren();
		const visibleItems = products.filter((item) => item.saleStatus === activeFilter);

		for (const item of visibleItems) {
			productGridElement.append(
				createCatalogCard(item, user, reservedTransactions.get(item.itemId), {
					onEdit: (product) => void openEdit(product),
					onDelete: (product) => openDeleteConfirmation(product),
					onCompleteReservation: (product, transactionId, button) =>
						void handleReservationAction(product, transactionId, "complete", button),
					onCancelReservation: (product, transactionId, button) =>
						void handleReservationAction(product, transactionId, "cancel", button),
				}),
			);
		}

		const hasNoProducts = products.length === 0;
		const hasReservedProducts = products.some((item) => item.saleStatus === "RESERVADO");

		productGridElement.hidden = visibleItems.length === 0;
		emptyStateElement.hidden = visibleItems.length > 0;
		setHidden("empty-publish-link", !hasNoProducts);
		setHidden(
			"show-reserved-button",
			hasNoProducts || activeFilter === "RESERVADO" || !hasReservedProducts,
		);

		if (hasNoProducts) {
			setText("empty-title", "Todavía no tienes productos publicados");
			setText("empty-copy", "Publica tu primer producto para que aparezca en tu catálogo.");
		} else if (activeFilter === "DISPONIBLE") {
			setText("empty-title", "No tienes productos en venta");
			setText("empty-copy", "Tus productos vendidos o reservados siguen disponibles en sus pestañas.");
		} else if (activeFilter === "ENTREGADO") {
			setText("empty-title", "No tienes productos vendidos");
			setText("empty-copy", "Los productos entregados aparecerán aquí.");
		} else {
			setText("empty-title", "No tienes productos reservados");
			setText("empty-copy", "Los productos reservados aparecerán aquí.");
		}
	}

	function setActiveFilter(filter: SaleStatus): void {
		activeFilter = filter;
		for (const button of filterButtons) {
			const selected = button.dataset.filter === filter;
			button.classList.toggle("is-selected", selected);
			button.setAttribute("aria-pressed", String(selected));
		}
		renderProducts();
	}

	function showFatalError(message: string): void {
		pageRoot.setAttribute("aria-busy", "false");
		setHidden("catalog-filters-skeleton", true);
		setHidden("catalog-filters", true);
		productGridElement.hidden = true;
		emptyStateElement.hidden = true;
		errorStateElement.hidden = false;
		setText("catalog-error-message", message);
	}

	async function handleReservationAction(
		product: CatalogItem,
		transactionId: number,
		action: "complete" | "cancel",
		triggerButton: HTMLButtonElement,
	): Promise<void> {
		if (!ownerCanManage(product)) return;
		triggerButton.disabled = true;

		const actionError =
			action === "complete"
				? "No se pudo marcar el producto como entregado."
				: "No se pudo cancelar la reserva.";

		try {
			if (action === "complete") {
				await completeSellerTransaction(transactionId);
			} else {
				await cancelSellerTransaction(transactionId);
			}

			const nextStatus: SaleStatus = action === "complete" ? "ENTREGADO" : "DISPONIBLE";
			reservedTransactions.delete(product.itemId);
			products = products.map((item) =>
				item.itemId === product.itemId ? { ...item, saleStatus: nextStatus } : item,
			);
			renderProducts();
			showFeedback(
				action === "complete"
					? "El producto se ha marcado como entregado."
					: "La reserva se ha cancelado y el producto vuelve a estar en venta.",
			);
		} catch (error) {
			if (handleAuthError(error)) return;
			triggerButton.disabled = false;
			showFeedback(errorMessage(error, actionError), true);
		}
	}

	async function openEdit(product: CatalogItem): Promise<void> {
		if (!ownerCanManage(product)) return;
		if (
			!(editDialog instanceof HTMLDialogElement) ||
			!(editFields instanceof HTMLFieldSetElement) ||
			!(saveEdit instanceof HTMLButtonElement)
		) {
			showFeedback("No se pudo abrir el formulario de edición.", true);
			return;
		}

		const requestId = ++editRequestId;
		editDialog.showModal();
		editFields.disabled = true;
		saveEdit.disabled = true;
		setText("edit-feedback", "Cargando los datos actuales del producto...");
		editingItem = null;

		try {
			const detail = await fetchAcademicItemDetail(product.itemId);
			if (requestId !== editRequestId || !editDialog.open) return;
			if (!user || detail.studentId !== user.userId) {
				throw new Error("No tienes permiso para editar este producto.");
			}
			editingItem = detail;
			if (editTitle instanceof HTMLInputElement) editTitle.value = detail.title;
			if (editDescription instanceof HTMLTextAreaElement) {
				editDescription.value = detail.description;
			}
			if (editPrice instanceof HTMLInputElement) {
				editPrice.value = String(detail.price ?? 0);
			}
			if (editCondition instanceof HTMLSelectElement) {
				editCondition.value = detail.itemCondition;
			}
			if (editStatusDisplay instanceof HTMLInputElement) {
				editStatusDisplay.value = formatSaleStatusLabel(detail.saleStatus);
			}
			editFields.disabled = false;
			saveEdit.disabled = false;
			setText("edit-feedback", "Actualiza los campos que quieras cambiar.");
		} catch (error) {
			if (handleAuthError(error)) return;
			if (requestId !== editRequestId) return;
			const msg = errorMessage(error, "No se pudieron cargar los datos del producto.");
			setText("edit-feedback", msg);
			showFeedback(msg, true);
		}
	}

	function openDeleteConfirmation(product: CatalogItem): void {
		if (!ownerCanManage(product)) return;
		if (!(deleteDialog instanceof HTMLDialogElement)) {
			showFeedback("No se pudo abrir la confirmación de eliminación.", true);
			return;
		}
		deletingItem = product;
		setText("delete-feedback", "");
		setText(
			"delete-dialog-copy",
			`¿Seguro que quieres eliminar «${product.title}»? Esta acción no se puede deshacer.`,
		);
		deleteDialog.showModal();
	}

	for (const button of filterButtons) {
		button.addEventListener("click", () => {
			const filter = button.dataset.filter;
			if (filter === "DISPONIBLE" || filter === "ENTREGADO" || filter === "RESERVADO") {
				setActiveFilter(filter);
			}
		});
	}

	const showReservedButton = document.getElementById("show-reserved-button");
	showReservedButton?.addEventListener("click", () => setActiveFilter("RESERVADO"));

	const cancelEdit = document.getElementById("cancel-edit");
	cancelEdit?.addEventListener("click", () => {
		editRequestId += 1;
		if (editDialog instanceof HTMLDialogElement) editDialog.close();
		editingItem = null;
	});

	if (editForm instanceof HTMLFormElement) {
		editForm.addEventListener("submit", async (event) => {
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
				setText("edit-feedback", "No se pudo validar el producto para guardar.");
				return;
			}

			const rawPrice = Number(editPrice.value);
			const roundedPrice = Math.round(rawPrice * 100) / 100;
			const conditionValue =
				editCondition instanceof HTMLSelectElement &&
				VALID_CONDITIONS.has(editCondition.value as ItemCondition)
					? (editCondition.value as ItemCondition)
					: itemBeingEdited.itemCondition;

			if (
				!editTitle.value.trim() ||
				!editDescription.value.trim() ||
				!Number.isFinite(rawPrice) ||
				rawPrice < 0 ||
				rawPrice > 999999.99
			) {
				setText("edit-feedback", "Revisa el título, la descripción y el precio.");
				return;
			}

			const payload: UpdateAcademicItemPayload = {
				categoryId: itemBeingEdited.categoryId,
				title: editTitle.value.trim(),
				description: editDescription.value.trim(),
				price: roundedPrice,
				itemCondition: conditionValue,
				listingType: itemBeingEdited.listingType,
			};

			saveEdit.disabled = true;
			setText("edit-feedback", "Guardando cambios...");

			try {
				const updated = await updateCatalogAcademicItem(itemBeingEdited.itemId, payload);
				const editedItemId = itemBeingEdited.itemId;
				products = products.map((item) =>
					item.itemId === editedItemId
						? { ...item, ...updated, mainImageUrl: item.mainImageUrl }
						: item,
				);
				if (editDialog instanceof HTMLDialogElement && editDialog.open) {
					editDialog.close();
				}
				if (editingItem?.itemId === editedItemId) editingItem = null;
				renderProducts();
				showFeedback("Los cambios se han guardado.");
			} catch (error) {
				if (handleAuthError(error)) return;
				const msg = errorMessage(error, "No se pudieron guardar los cambios.");
				setText("edit-feedback", msg);
				saveEdit.disabled = false;
				showFeedback(msg, true);
			}
		});
	}

	const cancelDelete = document.getElementById("cancel-delete");
	cancelDelete?.addEventListener("click", () => {
		if (deleteDialog instanceof HTMLDialogElement) deleteDialog.close();
		deletingItem = null;
	});

	if (confirmDelete instanceof HTMLButtonElement) {
		confirmDelete.addEventListener("click", async () => {
			if (!deletingItem || !ownerCanManage(deletingItem)) return;
			const itemId = deletingItem.itemId;
			confirmDelete.disabled = true;
			setText("delete-feedback", "Eliminando producto...");
			try {
				await deleteCatalogAcademicItem(itemId);
				products = products.filter((item) => item.itemId !== itemId);
				reservedTransactions.delete(itemId);
				if (deleteDialog instanceof HTMLDialogElement) deleteDialog.close();
				deletingItem = null;
				renderProducts();
				showFeedback("El producto se ha eliminado.");
			} catch (error) {
				if (handleAuthError(error)) return;
				const msg = errorMessage(error, "No se pudo eliminar el producto.");
				setText("delete-feedback", msg);
				showFeedback(msg, true);
			} finally {
				confirmDelete.disabled = false;
			}
		});
	}

	errorRetry.addEventListener("click", () => window.location.reload());

	try {
		const authenticatedUser = await requireUser();
		if (!authenticatedUser) return;
		user = authenticatedUser;

		setText("profile-display-name", user.username);
		setText("profile-sidebar-avatar", user.username.trim().charAt(0).toLocaleUpperCase() || "U");

		const memberSince = document.getElementById("profile-member-since");
		const year = user.createDate?.match(/^\d{4}/)?.[0];
		if (memberSince && year) {
			memberSince.textContent = `Miembro desde ${year}`;
			memberSince.hidden = false;
		}

		const reviewsLink = document.getElementById("reviews-link");
		if (reviewsLink instanceof HTMLAnchorElement) {
			reviewsLink.href = `/seller-reviews?id=${encodeURIComponent(user.userId)}`;
			reviewsLink.hidden = false;
		}

		products = await fetchOwnedCatalogItems(user.userId);
		if (products.some((item) => item.saleStatus === "RESERVADO")) {
			try {
				reservedTransactions = await fetchReservedSellerTransactions(user.userId);
			} catch (txError) {
				if (handleAuthError(txError)) return;
				showFeedback(
					errorMessage(
						txError,
						"No se pudieron cargar las transacciones de los productos reservados.",
					),
					true,
				);
			}
		}

		pageRoot.setAttribute("aria-busy", "false");
		setHidden("catalog-filters-skeleton", true);
		setHidden("catalog-filters", false);
		errorStateElement.hidden = true;
		renderProducts();
	} catch (error) {
		if (handleAuthError(error)) return;
		showFatalError(errorMessage(error, "No se pudo cargar tu catálogo."));
	}
}
