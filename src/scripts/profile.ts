import { API_BASE_URL, API_ENDPOINTS } from '../config/api';

interface UserProfile {
	userId: number;
	username: string;
	email: string;
	createDate: string | null;
	accountExpirationDate: string | null;
	isLocked: boolean | null;
	credentialsExpirationDate: string | null;
	isEnabled: boolean | null;
	userRolName: string;
}

function nullableText(value: unknown): string | null {
	return typeof value === 'string' ? value : null;
}

function parseUserProfile(value: unknown): UserProfile {
	if (typeof value !== 'object' || value === null) {
		throw new Error('El servidor devolvió un perfil no válido.');
	}

	const data = value as Record<string, unknown>;
	if (typeof data.userId !== 'number' || !Number.isInteger(data.userId)) {
		throw new Error('El perfil recibido no contiene un identificador válido.');
	}

	return {
		userId: data.userId,
		username: nullableText(data.username) ?? '',
		email: nullableText(data.email) ?? '',
		createDate: nullableText(data.createDate),
		accountExpirationDate: nullableText(data.accountExpirationDate),
		isLocked: typeof data.isLocked === 'boolean' ? data.isLocked : null,
		credentialsExpirationDate: nullableText(data.credentialsExpirationDate),
		isEnabled: typeof data.isEnabled === 'boolean' ? data.isEnabled : null,
		userRolName: nullableText(data.userRolName) ?? '',
	};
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

function renderProfile(user: UserProfile): void {
	setFieldValue('username', user.username);
	setFieldValue('email', user.email);
	setFieldValue('name', '');
	setFieldValue('surname', '');
	setFieldValue('phone', '');
	setFieldValue('bio', '');
	setFieldValue('location', '');

	const username = user.username.trim();
	const initial = username.charAt(0).toLocaleUpperCase();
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

	const bio = document.getElementById('bio');
	if (bio instanceof HTMLTextAreaElement) {
		updateBioCounter(bio);
	}
}

function redirectToLogin(status: HTMLElement | null): void {
	try {
		localStorage.removeItem('access_token');
	} catch {
		setStatus(status, 'No se pudo borrar el token de sesión.');
	}
	window.location.assign('/login');
}

export async function setupProfilePage(): Promise<void> {
	const form = document.getElementById('profile-form');
	const status = document.getElementById('profile-status');
	if (!(form instanceof HTMLFormElement)) {
		return;
	}

	let token: string | null;
	try {
		token = localStorage.getItem('access_token');
	} catch {
		form.setAttribute('aria-busy', 'false');
		setStatus(status, 'No se pudo acceder al almacenamiento de sesión.');
		return;
	}

	if (!token) {
		window.location.assign('/login');
		return;
	}

	setStatus(status, 'Cargando...');
	setFormBusy(form, true);

	let response: Response;
	try {
		response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.me}`, {
			headers: { Authorization: `Bearer ${token}` },
		});
	} catch {
		form.setAttribute('aria-busy', 'false');
		setStatus(status, 'No se pudo conectar con el servidor. Inténtalo de nuevo.');
		return;
	}

	if (response.status === 401 || response.status === 403) {
		redirectToLogin(status);
		return;
	}
	if (!response.ok) {
		form.setAttribute('aria-busy', 'false');
		setStatus(status, `No se pudo cargar el perfil (${response.status}).`);
		return;
	}

	let currentUser: UserProfile;
	try {
		currentUser = parseUserProfile(await response.json());
	} catch (error) {
		form.setAttribute('aria-busy', 'false');
		setStatus(
			status,
			error instanceof Error ? error.message : 'No se pudo leer el perfil.',
		);
		return;
	}

	let originalUser = { ...currentUser };
	renderProfile(currentUser);
	const usernameField = document.getElementById('username');
	const emailField = document.getElementById('email');
	if (usernameField instanceof HTMLInputElement) usernameField.disabled = false;
	if (emailField instanceof HTMLInputElement) emailField.disabled = false;
	setFormReady(form);
	setStatus(status, 'El backend permite editar el nombre de usuario y el correo.');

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
		const credentialsChanged =
			username !== currentUser.username || email !== currentUser.email;
		if (!credentialsChanged) {
			setStatus(
				status,
				bioValue
					? 'El backend actual no permite guardar la biografía.'
					: 'No hay cambios para guardar.',
			);
			return;
		}

		const saveButton = document.getElementById('save-profile');
		if (saveButton instanceof HTMLButtonElement) saveButton.disabled = true;
		setStatus(status, 'Guardando cambios...');

		try {
			const saveResponse = await fetch(
				`${API_BASE_URL}${API_ENDPOINTS.user(currentUser.userId)}`,
				{
					method: 'PUT',
					headers: {
						Authorization: `Bearer ${token}`,
						'Content-Type': 'application/json',
					},
					body: JSON.stringify({ username, email }),
				},
			);

			if (saveResponse.status === 401 || saveResponse.status === 403) {
				redirectToLogin(status);
				return;
			}
			if (!saveResponse.ok) {
				const message = await saveResponse.text();
				throw new Error(message || `No se pudieron guardar los cambios (${saveResponse.status}).`);
			}

			currentUser = { ...currentUser, username, email };
			originalUser = { ...currentUser };
			renderProfile(currentUser);
			setStatus(
				status,
				bioValue
					? 'Usuario y correo guardados. El backend no admite la biografía y no se guardó.'
					: 'Cambios guardados correctamente.',
			);
		} catch (error) {
			setStatus(
				status,
				error instanceof Error
					? error.message
					: 'No se pudieron guardar los cambios.',
			);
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
		const newPassword = window.prompt('Nueva contraseña (mínimo 8 caracteres)');
		if (!currentPassword || !newPassword) {
			return;
		}

		try {
			const passwordResponse = await fetch(
				`${API_BASE_URL}${API_ENDPOINTS.changePassword}`,
				{
					method: 'PUT',
					headers: {
						Authorization: `Bearer ${token}`,
						'Content-Type': 'application/json',
					},
					body: JSON.stringify({ currentPassword, newPassword }),
				},
			);

			if (passwordResponse.status === 401 || passwordResponse.status === 403) {
				redirectToLogin(status);
				return;
			}
			if (!passwordResponse.ok) {
				throw new Error(`No se pudo cambiar la contraseña (${passwordResponse.status}).`);
			}
			setStatus(status, 'Contraseña cambiada correctamente.');
		} catch (error) {
			setStatus(
				status,
				error instanceof Error ? error.message : 'No se pudo cambiar la contraseña.',
			);
		}
	});
}
