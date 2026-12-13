import { fetchSellerReviews } from '../services/academicItemService';
import { ApiError, getErrorMessage } from '../services/authService';
import { clearSession, requireUser } from '../services/tokenService';
import {
	changeOwnPassword,
	getUserProfileDetails,
	updateOwnProfile,
} from '../services/userService';
import type { UserProfileDetails } from '../types/auth';

interface LocalProfileExtras {
	avatarDataUrl: string | null;
	name: string;
	surname: string;
	phone: string;
	bio: string;
	educationalCenter: string;
	course: string;
	location: string;
	notifications: {
		promotions: boolean;
		inbox: boolean;
		favorites: boolean;
	};
}

const DEFAULT_EXTRAS: LocalProfileExtras = {
	avatarDataUrl: null,
	name: '',
	surname: '',
	phone: '',
	bio: '',
	educationalCenter: '',
	course: '',
	location: '',
	notifications: {
		promotions: true,
		inbox: true,
		favorites: false,
	},
};

function getExtrasStorageKey(userId: number): string {
	return `palcole_profile_extras_${userId}`;
}

function loadLocalExtras(userId: number, serverCenter: string | null): LocalProfileExtras {
	const fallback: LocalProfileExtras = {
		...DEFAULT_EXTRAS,
		educationalCenter: serverCenter?.trim() || '',
		notifications: { ...DEFAULT_EXTRAS.notifications },
	};

	try {
		const raw = localStorage.getItem(getExtrasStorageKey(userId));
		if (!raw) return fallback;
		const parsed = JSON.parse(raw) as Partial<LocalProfileExtras>;
		return {
			avatarDataUrl:
				typeof parsed.avatarDataUrl === 'string' ? parsed.avatarDataUrl : null,
			name: typeof parsed.name === 'string' ? parsed.name : '',
			surname: typeof parsed.surname === 'string' ? parsed.surname : '',
			phone: typeof parsed.phone === 'string' ? parsed.phone : '',
			bio: typeof parsed.bio === 'string' ? parsed.bio : '',
			educationalCenter:
				typeof parsed.educationalCenter === 'string' && parsed.educationalCenter.trim()
					? parsed.educationalCenter
					: fallback.educationalCenter,
			course: typeof parsed.course === 'string' ? parsed.course : '',
			location: typeof parsed.location === 'string' ? parsed.location : '',
			notifications: {
				promotions:
					typeof parsed.notifications?.promotions === 'boolean'
						? parsed.notifications.promotions
						: DEFAULT_EXTRAS.notifications.promotions,
				inbox:
					typeof parsed.notifications?.inbox === 'boolean'
						? parsed.notifications.inbox
						: DEFAULT_EXTRAS.notifications.inbox,
				favorites:
					typeof parsed.notifications?.favorites === 'boolean'
						? parsed.notifications.favorites
						: DEFAULT_EXTRAS.notifications.favorites,
			},
		};
	} catch {
		return fallback;
	}
}

function saveLocalExtras(userId: number, extras: LocalProfileExtras): boolean {
	try {
		localStorage.setItem(getExtrasStorageKey(userId), JSON.stringify(extras));
		return true;
	} catch {
		return false;
	}
}

function getFieldValue(id: string): string {
	const field = document.getElementById(id);
	if (
		field instanceof HTMLInputElement ||
		field instanceof HTMLTextAreaElement ||
		field instanceof HTMLSelectElement
	) {
		return field.value;
	}
	return '';
}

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

function ensureSelectOption(selectId: string, value: string): void {
	const select = document.getElementById(selectId);
	if (!(select instanceof HTMLSelectElement) || !value) {
		return;
	}

	const exists = Array.from(select.options).some((opt) => opt.value === value);
	if (!exists) {
		const option = document.createElement('option');
		option.value = value;
		option.textContent = value;
		select.append(option);
	}
	select.value = value;
}

function setToggleState(id: string, checked: boolean): void {
	const button = document.getElementById(id);
	if (button instanceof HTMLButtonElement) {
		button.setAttribute('aria-checked', String(checked));
		button.classList.toggle('on', checked);
	}
}

function getToggleState(id: string): boolean {
	const button = document.getElementById(id);
	return button instanceof HTMLButtonElement
		? button.getAttribute('aria-checked') === 'true'
		: false;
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

function renderAvatar(initial: string, avatarDataUrl: string | null): void {
	const avatarPreview = document.querySelector<HTMLElement>('.avatar-preview');
	const sidebarAvatar = document.getElementById('profile-sidebar-avatar');

	if (avatarPreview) {
		avatarPreview.replaceChildren();
		if (avatarDataUrl) {
			const img = document.createElement('img');
			img.src = avatarDataUrl;
			img.alt = 'Foto de perfil';
			avatarPreview.append(img);
		} else {
			avatarPreview.textContent = initial;
		}
	}

	if (sidebarAvatar) {
		sidebarAvatar.textContent = initial;
	}
}

function renderProfile(user: UserProfileDetails, extras: LocalProfileExtras): void {
	setFieldValue('username', user.username);
	setFieldValue('email', user.email);
	setFieldValue('name', extras.name);
	setFieldValue('surname', extras.surname);
	setFieldValue('phone', extras.phone);
	setFieldValue('bio', extras.bio);
	setFieldValue('location', extras.location);

	ensureSelectOption(
		'center',
		extras.educationalCenter || user.educationalCenter || 'Santa Joaquina de Vedruna',
	);
	setFieldValue('course', extras.course);

	setToggleState('notif-promotions', extras.notifications.promotions);
	setToggleState('notif-inbox', extras.notifications.inbox);
	setToggleState('notif-favorites', extras.notifications.favorites);

	const fullName = [extras.name.trim(), extras.surname.trim()].filter(Boolean).join(' ');
	const displayLabel = fullName || user.username.trim();
	const initial = (displayLabel || user.username.trim()).charAt(0).toLocaleUpperCase() || 'U';

	const displayName = document.getElementById('profile-display-name');
	if (displayName) {
		displayName.textContent = displayLabel;
	}

	renderAvatar(initial, extras.avatarDataUrl);

	const verifiedBadge = document.getElementById('email-verified-badge');
	if (verifiedBadge) {
		verifiedBadge.hidden = !(user.isEnabled && user.email);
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

		ratingElement.replaceChildren();

		if (visible.length === 0) {
			const stars = document.createElement('span');
			stars.className = 'profile-stars';
			stars.textContent = '☆☆☆☆☆';
			ratingElement.append(stars, ' (0)');
			ratingElement.hidden = false;
			return;
		}

		const average =
			visible.reduce((sum, review) => sum + Number(review.rating), 0) /
			visible.length;
		const rounded = Math.max(0, Math.min(5, Math.round(average)));
		const stars = document.createElement('span');
		stars.className = 'profile-stars';
		stars.textContent = `${'★'.repeat(rounded)}${'☆'.repeat(5 - rounded)}`;
		ratingElement.append(stars, ` (${visible.length})`);
		ratingElement.hidden = false;
	} catch {
		ratingElement.hidden = true;
	}
}

function redirectToAuth(): void {
	clearSession();
	window.location.replace('/auth');
}

function collectCurrentExtras(avatarDataUrl: string | null): LocalProfileExtras {
	return {
		avatarDataUrl,
		name: getFieldValue('name').trim(),
		surname: getFieldValue('surname').trim(),
		phone: getFieldValue('phone').trim(),
		bio: getFieldValue('bio').trim(),
		educationalCenter: getFieldValue('center').trim(),
		course: getFieldValue('course').trim(),
		location: getFieldValue('location').trim(),
		notifications: {
			promotions: getToggleState('notif-promotions'),
			inbox: getToggleState('notif-inbox'),
			favorites: getToggleState('notif-favorites'),
		},
	};
}

function extrasEqual(a: LocalProfileExtras, b: LocalProfileExtras): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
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
	let originalExtras = loadLocalExtras(currentUser.userId, currentUser.educationalCenter);
	let pendingAvatarDataUrl = originalExtras.avatarDataUrl;

	renderProfile(currentUser, originalExtras);
	void renderRatingSummary(currentUser.userId);

	const usernameField = document.getElementById('username');
	const emailField = document.getElementById('email');
	if (usernameField instanceof HTMLInputElement) usernameField.disabled = false;
	if (emailField instanceof HTMLInputElement) emailField.disabled = false;
	setFormReady(form);
	setStatus(
		status,
		'Usuario, correo y contraseña se guardan en el servidor; los datos adicionales y notificaciones se guardan en este navegador.',
	);

	const bio = document.getElementById('bio');
	if (bio instanceof HTMLTextAreaElement) {
		bio.addEventListener('input', () => updateBioCounter(bio));
	}

	for (const toggleId of ['notif-promotions', 'notif-inbox', 'notif-favorites']) {
		const toggleButton = document.getElementById(toggleId);
		if (toggleButton instanceof HTMLButtonElement) {
			toggleButton.addEventListener('click', () => {
				const next = toggleButton.getAttribute('aria-checked') !== 'true';
				setToggleState(toggleId, next);
			});
		}
	}

	const changePhotoButton = document.getElementById('change-photo');
	const removePhotoButton = document.getElementById('remove-photo');
	const avatarInput = document.getElementById('avatar-input');

	if (
		changePhotoButton instanceof HTMLButtonElement &&
		avatarInput instanceof HTMLInputElement
	) {
		changePhotoButton.addEventListener('click', () => avatarInput.click());
		avatarInput.addEventListener('change', () => {
			const file = avatarInput.files?.[0];
			if (!file) return;
			if (!['image/jpeg', 'image/png'].includes(file.type)) {
				setStatus(status, 'Selecciona una imagen JPG o PNG.');
				avatarInput.value = '';
				return;
			}
			if (file.size > 5 * 1024 * 1024) {
				setStatus(status, 'La imagen no puede superar los 5 MB.');
				avatarInput.value = '';
				return;
			}
			const reader = new FileReader();
			reader.onload = () => {
				if (typeof reader.result === 'string') {
					pendingAvatarDataUrl = reader.result;
					const initial = currentUser.username.trim().charAt(0).toLocaleUpperCase() || 'U';
					renderAvatar(initial, pendingAvatarDataUrl);
					setStatus(status, 'Vista previa actualizada. Pulsa "Guardar cambios" para conservarla.');
				}
			};
			reader.readAsDataURL(file);
		});
	}

	if (removePhotoButton instanceof HTMLButtonElement) {
		removePhotoButton.addEventListener('click', () => {
			pendingAvatarDataUrl = null;
			if (avatarInput instanceof HTMLInputElement) avatarInput.value = '';
			const initial = currentUser.username.trim().charAt(0).toLocaleUpperCase() || 'U';
			renderAvatar(initial, null);
		});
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
		const nextExtras = collectCurrentExtras(pendingAvatarDataUrl);

		if (!username || !email) {
			setStatus(status, 'El nombre de usuario y el correo son obligatorios.');
			return;
		}

		const usernameChanged = username !== currentUser.username;
		const credentialsChanged = usernameChanged || email !== currentUser.email;
		const extrasChanged = !extrasEqual(nextExtras, originalExtras);

		if (!credentialsChanged && !extrasChanged) {
			setStatus(status, 'No hay cambios para guardar.');
			return;
		}

		const saveButton = document.getElementById('save-profile');
		if (saveButton instanceof HTMLButtonElement) saveButton.disabled = true;
		setStatus(status, 'Guardando cambios...');

		try {
			if (credentialsChanged) {
				const updated = await updateOwnProfile(currentUser.userId, {
					username,
					email,
				});
				currentUser = updated;
				originalUser = { ...updated };
			}

			if (extrasChanged) {
				const savedLocally = saveLocalExtras(currentUser.userId, nextExtras);
				if (!savedLocally) {
					throw new Error('No se pudieron guardar las preferencias locales.');
				}
				originalExtras = nextExtras;
				pendingAvatarDataUrl = nextExtras.avatarDataUrl;
			}

			renderProfile(currentUser, originalExtras);

			if (usernameChanged) {
				setStatus(
					status,
					'Nombre de usuario actualizado. Por seguridad, inicia sesión de nuevo con tu nuevo usuario.',
				);
				window.setTimeout(() => redirectToAuth(), 1500);
				return;
			}

			if (credentialsChanged && extrasChanged) {
				setStatus(
					status,
					'Cambios de usuario/correo guardados en el servidor y preferencias locales guardadas en este navegador.',
				);
			} else if (credentialsChanged) {
				setStatus(status, 'Cambios guardados correctamente en el servidor.');
			} else {
				setStatus(
					status,
					'Preferencias de perfil, centro/ubicación y notificaciones guardadas en este navegador (el backend actual no persiste estos campos).',
				);
			}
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
		pendingAvatarDataUrl = originalExtras.avatarDataUrl;
		renderProfile(currentUser, originalExtras);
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
