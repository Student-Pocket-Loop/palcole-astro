import type { Promotion } from '../types/favorites';
import type { PromotionCategory } from '../types/promotion';

const promotionArtColors = [
	'var(--color-peach)',
	'var(--color-sky-blue)',
	'var(--color-pink-pastel)',
	'var(--color-mint)',
	'var(--color-yellow-pastel)',
	'var(--color-sky-blue)',
];

function getCategoryName(categoryId: number, categories: readonly PromotionCategory[]): string {
	return categories.find((category) => category.categoryId === categoryId)?.name || 'Otras ofertas';
}

function normalizedText(value: string): string {
	return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function getIconPath(promotion: Promotion, categoryName: string): string {
	const value = normalizedText(`${categoryName} ${promotion.title} ${promotion.description}`);
	if (/cafe|comida|bebida|bolleria/.test(value)) return '/images/cafe.png';
	if (/cine|ocio|entrada|video/.test(value)) return '/images/boton-de-reproduccion.png';
	if (/libro|lectura/.test(value)) return '/images/libro.png';
	if (/tecnolog|ordenador|informat|electron|raton|calculadora/.test(value)) return '/images/monitor2.png';
	if (/apunte|cuaderno|fotocopia|encuadern|papel|escolar|lapiz|material/.test(value)) return '/images/lapiz.png';
	if (/mochila|estuche/.test(value)) return '/images/etiqueta.png';
	return '/images/etiqueta.png';
}

function remainingText(endDate: string): string {
	const date = new Date(`${endDate}T23:59:59`);
	if (Number.isNaN(date.getTime())) return 'Vigencia no disponible';
	const days = Math.ceil((date.getTime() - Date.now()) / 86400000);
	if (days < 0) return 'Promoción caducada';
	if (days === 0) return 'Último día';
	return `Quedan ${days} días`;
}

function formatPrice(value: number | null): string {
	if (value === null || !Number.isFinite(Number(value))) return '';
	return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(value);
}

export function createPromotionCard(
	promotion: Promotion,
	template: HTMLTemplateElement,
	categories: readonly PromotionCategory[],
): HTMLElement {
	const fragment = template.content.cloneNode(true) as DocumentFragment;
	const card = fragment.querySelector<HTMLElement>('.promotion-card');
	if (!card) throw new Error('La plantilla de promoción no contiene una tarjeta.');

	card.style.setProperty(
		'--promotion-art-bg',
		promotionArtColors[Math.abs(promotion.promotionId - 1) % promotionArtColors.length],
	);

	const categoryName = getCategoryName(promotion.categoryId, categories);
	const icon = card.querySelector<HTMLImageElement>('.promotion-icon');
	const title = card.querySelector<HTMLElement>('.promotion-title');
	const category = card.querySelector<HTMLElement>('.promotion-category');
	const discount = card.querySelector<HTMLElement>('.promotion-discount');
	const description = card.querySelector<HTMLElement>('.promotion-description');
	const remaining = card.querySelector<HTMLElement>('.promotion-remaining');
	const codeButton = card.querySelector<HTMLButtonElement>('.promotion-code');
	const codeText = card.querySelector<HTMLElement>('.promotion-code-text');
	const noCode = card.querySelector<HTMLElement>('.promotion-no-code');
	const pricePanel = card.querySelector<HTMLElement>('.promotion-price');
	const discountPrice = card.querySelector<HTMLElement>('.promotion-discount-price');
	const originalPrice = card.querySelector<HTMLElement>('.promotion-original-price');

	if (!icon || !title || !category || !discount || !description || !remaining
		|| !codeButton || !codeText || !noCode || !pricePanel || !discountPrice || !originalPrice) {
		throw new Error('La plantilla de promoción está incompleta.');
	}

	icon.src = getIconPath(promotion, categoryName);
	title.textContent = promotion.title;
	category.textContent = categoryName;
	discount.hidden = promotion.discountPercentage === null;
	discount.textContent = promotion.discountPercentage === null ? '' : `${promotion.discountPercentage}% de descuento`;
	description.textContent = promotion.description;
	remaining.textContent = remainingText(promotion.endDate);

	if (promotion.promoCode?.trim()) {
		codeText.textContent = promotion.promoCode;
		codeButton.dataset.copyCode = promotion.promoCode;
		codeButton.setAttribute('aria-label', `Copiar código ${promotion.promoCode}`);
	} else {
		codeButton.hidden = true;
		noCode.hidden = false;
	}

	if (promotion.discountPrice !== null) {
		discountPrice.textContent = formatPrice(promotion.discountPrice);
		originalPrice.textContent = formatPrice(promotion.originalPrice);
		pricePanel.hidden = false;
		originalPrice.hidden = promotion.originalPrice === null;
	}

	return card;
}

export async function copyPromotionCode(code: string): Promise<void> {
	if (navigator.clipboard?.writeText) {
		await navigator.clipboard.writeText(code);
		return;
	}

	const input = document.createElement('textarea');
	input.value = code;
	input.setAttribute('readonly', '');
	input.style.position = 'fixed';
	input.style.opacity = '0';
	document.body.append(input);
	input.select();
	const copied = document.execCommand('copy');
	input.remove();
	if (!copied) throw new Error('El navegador no ha permitido copiar el código.');
}
