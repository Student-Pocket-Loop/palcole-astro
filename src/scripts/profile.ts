import { fetchSellerReviews } from '../services/academicItemService';
import { ApiError, getErrorMessage } from '../services/authService';
import { clearSession, requireUser } from '../services/tokenService';
import {
	changeOwnPassword,
	getUserProfileDetails,
	updateOwnProfile,
} from '../services/userService';
import type { UserProfileDetails } from '../types/auth';

function setFieldValue(id: string, value: string): void {
	const field = document.getElementById(id);
	if (
		field instanceof HTMLInputElement ||
		field instanceof HTMLTextAreaElement ||
		field instanceof HTMLSelectElement
	) {
		field.value = value;
	}
}

function setEducationalCenter(center: string | null): void {
	const select = document.getElementById('center');
	if (!(select instanceof HTMLSelectElement)) {
		return;
	}

	const label = center?.trim() || 'Sin datos disponibles';
	select.replaceChildren();
	const option = document.createElement('option');
	option.value = center?.trim() || '';
	option.textContent = label;
	option.selected = true;
	select.append(option);
}

function updateBioCounter(bio: HTMLTextAreaElement): void {
	const counter = document.getElementById('bio-counter');
	if (counter) {
		counter.textContent = `${bio.value.length}/200 caracteres`;
	}
}

function setStatus(status: HTMLElement | null, message: string): void {
	if (status) {
		status.textContent = message;
	}
}

function setFormBusy(form: HTMLFormElement, busy: boolean): void {
	form.setAttribute('aria-busy', String(busy));
}

function setFormReady(form: HTMLFormElement): void {
	setFormBusy(form, false);
	const saveButton = document.getElementById('save-profile');
	const cancelButton = document.getElementById('cancel-profile');
	if (saveButton instanceof HTMLButtonElement) saveButton.disabled = false;
	if (cancelButton instanceof HTMLButtonElement) cancelButton.disabled = false;
}

function renderProfile(user: UserProfileDetails): void {
	setFieldValue('username', user.username);
	setFieldValue('email', user.email);
	setFieldValue('name', '');
	setFieldValue('surname', '');
	setFieldValue('phone', '');
	setFieldValue('bio', '');
	setFieldValue('location', '');
	setEducationalCenter(user.educationalCenter);

	const username = user.username.trim();
	const initial = username.charAt(0).toLocaleUpperCase() || 'U';
	const displayName = document.getElementById('profile-display-name');
	const sidebarAvatar = document.getElementById('profile-sidebar-avatar');
	const avatarPreview = document.querySelector<HTMLElement>('.avatar-preview');

	if (displayName) {
		displayName.textContent = username;
	}
	if (sidebarAvatar) {
		sidebarAvatar.textContent = initial;
	}
	if (avatarPreview) {
		avatarPreview.textContent = initial;
	}

	const memberSince = document.getElementById('profile-member-since');
	const year = user.createDate?.slice(0, 4) ?? '';
	if (memberSince && /^\d{4}$/.test(year)) {
		memberSince.textContent = `Miembro desde ${year}`;
		memberSince.hidden = false;
	} else if (memberSince) {
		memberSince.textContent = '';
		memberSince.hidden = true;
	}

	const catalogLink = document.getElementById('sidebar-catalog-link');
	if (catalogLink instanceof HTMLAnchorElement) {
		catalogLink.href = `/seller-profile?id=${encodeURIComponent(user.userId)}`;
	}

	const reviewsLink = document.getElementById('sidebar-reviews-link');
	if (reviewsLink instanceof HTMLAnchorElement) {
		reviewsLink.href = `/seller-reviews?id=${encodeURIComponent(user.userId)}`;
	}

	const bio = document.getElementById('bio');
	if (bio instanceof HTMLTextAreaElement) {
		updateBioCounter(bio);
	}
}

async function renderRatingSummary(userId: number): Promise<void> {
	const ratingElement = document.getElementById('profile-rating');
	if (!ratingElement) {
		return;
	}

	try {
		const reviews = await fetchSellerReviews(userId);
		const visible = reviews.filter(
			(review) => !review.deletedAt && Number.isFinite(Number(review.rating)),
		);

		if (visible.length === 0) {
			ratingElement.textContent = 'Sin valoraciones';
			ratingElement.hidden = false;
			return;
		}

		const average =
			visible.reduce((sum, review) => sum + Number(review.rating), 0) /
			visible.length;
		ratingElement.textContent = `★ ${average.toFixed(1)} (${visible.length})`;
		ratingElement.hidden = false;
	} catch {
		ratingElement.hidden = true;
	}
}

function redirectToAuth(): void {
	clearSession();
	window.location.replace('/auth');
}

export async function setupProfilePage(): Promise<void> {
	const form = document.getElementById('profile-form');
	const status = document.getElementById('profile-status');
	if (!(form instanceof HTMLFormElement)) {
		return;
	}

	setStatus(status, 'Cargando...');
	setFormBusy(form, true);

	let sessionUser;
	try {
		sessionUser = await requireUser();
	} catch (error) {
		setFormBusy(form, false);
		setStatus(status, getErrorMessage(error));
		return;
	}

	if (!sessionUser) {
		return;
	}

	let currentUser: UserProfileDetails;
	try {
		currentUser = await getUserProfileDetails(sessionUser.userId);
	} catch (error) {
		if (error instanceof ApiError && error.status === 401) {
			redirectToAuth();
			return;
		}
		currentUser = {
			userId: sessionUser.userId,
			rolesRoleId: 2,
			username: sessionUser.username,
			email: sessionUser.email,
			educationalCenter: null,
			createDate: sessionUser.createDate,
			accountExpirationDate: sessionUser.accountExpirationDate,
			credentialsExpirationDate: sessionUser.credentialsExpirationDate,
			isLocked: sessionUser.isLocked,
			isEnabled: sessionUser.isEnabled,
		};
	}

	let originalUser: UserProfileDetails = { ...currentUser };
	renderProfile(currentUser);
	void renderRatingSummary(currentUser.userId);

	const usernameField = document.getElementById('username');
	const emailField = document.getElementById('email');
	if (usernameField instanceof HTMLInputElement) usernameField.disabled = false;
	if (emailField instanceof HTMLInputElement) emailField.disabled = false;
	setFormReady(form);
	setStatus(
		status,
		'Puedes editar tu nombre de usuario, correo electrónico y contraseña.',
	);

	const bio = document.getElementById('bio');
	if (bio instanceof HTMLTextAreaElement) {
		bio.disabled = false;
		bio.addEventListener('input', () => updateBioCounter(bio));
	}

	form.addEventListener('submit', async (event) => {
		event.preventDefault();
		if (
			!(usernameField instanceof HTMLInputElement) ||
			!(emailField instanceof HTMLInputElement)
		) {
			setStatus(status, 'No se encontraron los campos de usuario y correo.');
			return;
		}

		const username = usernameField.value.trim();
		const email = emailField.value.trim();
		const bioValue = bio instanceof HTMLTextAreaElement ? bio.value.trim() : '';

		if (!username || !email) {
			setStatus(status, 'El nombre de usuario y el correo son obligatorios.');
			return;
		}

		const usernameChanged = username !== currentUser.username;
		const credentialsChanged = usernameChanged || email !== currentUser.email;
		if (!credentialsChanged) {
			setStatus(
				status,
				bioValue
					? 'El backend actual solo guarda nombre de usuario, correo y contraseña.'
					: 'No hay cambios para guardar.',
			);
			return;
		}

		const saveButton = document.getElementById('save-profile');
		if (saveButton instanceof HTMLButtonElement) saveButton.disabled = true;
		setStatus(status, 'Guardando cambios...');

		try {
			const updated = await updateOwnProfile(currentUser.userId, {
				username,
				email,
			});

			currentUser = updated;
			originalUser = { ...updated };
			renderProfile(currentUser);

			if (usernameChanged) {
				setStatus(
					status,
					'Nombre de usuario actualizado. Por seguridad, inicia sesión de nuevo con tu nuevo usuario.',
				);
				window.setTimeout(() => redirectToAuth(), 1500);
				return;
			}

			setStatus(
				status,
				bioValue
					? 'Usuario y correo guardados. La biografía no se guarda porque el backend actual no la admite.'
					: 'Cambios guardados correctamente.',
			);
		} catch (error) {
			if (error instanceof ApiError && error.status === 401) {
				redirectToAuth();
				return;
			}
			setStatus(status, getErrorMessage(error));
		} finally {
			if (saveButton instanceof HTMLButtonElement) saveButton.disabled = false;
		}
	});

	const cancelButton = document.getElementById('cancel-profile');
	cancelButton?.addEventListener('click', () => {
		currentUser = { ...originalUser };
		renderProfile(currentUser);
		setStatus(status, 'Se han descartado los cambios.');
	});

	const changePassword = document.getElementById('change-password');
	changePassword?.addEventListener('click', async () => {
		const currentPassword = window.prompt('Contraseña actual');
		if (!currentPassword) {
			return;
		}

		const newPassword = window.prompt('Nueva contraseña (mínimo 8 caracteres)');
		if (!newPassword) {
			return;
		}

		if (newPassword.length < 8) {
			setStatus(status, 'La nueva contraseña debe tener al menos 8 caracteres.');
			return;
		}

		try {
			await changeOwnPassword({ currentPassword, newPassword });
			setStatus(status, 'Contraseña cambiada correctamente.');
		} catch (error) {
			if (error instanceof ApiError && error.status === 401) {
				redirectToAuth();
				return;
			}
			setStatus(status, getErrorMessage(error));
		}
	});
}
