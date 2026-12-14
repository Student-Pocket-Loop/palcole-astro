
import type {
    AcademicItem,
    SaleStatus
} from "../types/market";

import { getImageUrl } from "../services/marketService";

const currencyFormatter = new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR"
});

const saleStatusLabels: Record<SaleStatus, string> = {
    DISPONIBLE: "Disponible",
    RESERVADO: "Reservado",
    ENTREGADO: "Entregado"
};

export function formatPrice(item: AcademicItem): string {
    if (item.listingType === "REGALO") {
        return "Gratis";
    }

    if (item.listingType === "INTERCAMBIO") {
        return "Intercambio";
    }

    if (item.price === null) {
        return "Precio no disponible";
    }

    return currencyFormatter.format(item.price);
}

export function createProductCard(
    item: AcademicItem,
    template: HTMLTemplateElement,
    purchaseUrl?: string
): HTMLElement {

    const fragment =
        template.content.cloneNode(true) as DocumentFragment;

    const card =
        fragment.querySelector<HTMLElement>(".product-card")!;

    const image =
        card.querySelector<HTMLImageElement>(".product-image")!;

    const imageFallback =
        card.querySelector<HTMLElement>(".image-fallback")!;

    const imageLink =
        card.querySelector<HTMLAnchorElement>(".product-image-link")!;

    const purchaseButton =
        card.querySelector<HTMLAnchorElement>(".product-button")!;

    const status =
        card.querySelector<HTMLElement>(".product-status")!;

    card.dataset.itemId = String(item.itemId);

    card.querySelector(".product-title")!
        .textContent = item.title;

    card.querySelector(".product-price")!
        .textContent = formatPrice(item);

    const detailUrl =
        `/academicItem?id=${encodeURIComponent(item.itemId)}`;

    imageLink.href = detailUrl;

    imageLink.setAttribute(
        "aria-label",
        `Ver ${item.title}`
    );

    purchaseButton.href = detailUrl;

    const mainImage = [...(item.images ?? [])]
        .sort((a, b) => a.position - b.position)[0];

    if (mainImage) {
        const url = getImageUrl(mainImage.imageUrl);

        if (url) {
            image.addEventListener("error", () => {
                image.hidden = true;
                imageFallback.hidden = false;
            });

            image.alt = item.title;
            image.hidden = false;
            imageFallback.hidden = true;

            image.src = url;
        }
    }

    const canPurchase =
        item.listingType === "VENTA" &&
        item.saleStatus === "DISPONIBLE";

    purchaseButton.href =
        canPurchase && purchaseUrl ? purchaseUrl : detailUrl;

    purchaseButton.hidden = !canPurchase;
    purchaseButton.textContent = "Comprar";

    if (item.saleStatus !== "DISPONIBLE") {
        status.textContent =
            saleStatusLabels[item.saleStatus];

        status.hidden = false;
    }

    return card;
}
