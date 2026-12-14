import type { AcademicItem, PublicSeller } from '../types/academicItem';

export function availableItemsLabel(items: PublicSeller['activeItems'], currentItem?: AcademicItem): string {
	if (!Array.isArray(items)) return '';

	const count = items.filter((item) => {
		const status = currentItem && Number(item.itemId) === Number(currentItem.itemId)
			? currentItem.saleStatus
			: item.saleStatus;
		return status?.toUpperCase() === 'DISPONIBLE';
	}).length;

	return count === 1 ? '1 artículo disponible' : `${count} artículos disponibles`;
}
