const DEFAULT_API_URL = 'http://localhost:8080/api/v1';

export const API_BASE_URL = (
	import.meta.env.PUBLIC_API_URL ||
	(import.meta.env.PUBLIC_API_BASE_URL
		? `${import.meta.env.PUBLIC_API_BASE_URL.replace(/\/+$/, '')}/api/v1`
		: DEFAULT_API_URL)
).trim().replace(/\/+$/, '');

export const AUTH_API_URL = (
	import.meta.env.PUBLIC_AUTH_API_URL || `${API_BASE_URL}/auth`
).trim().replace(/\/+$/, '');

export const API_ENDPOINTS = {
	login: '/login',
	register: '/register',
	me: '/me',
	refresh: '/refresh',
	changePassword: '/users/me/password',
	user: (userId: number) => `/users/${userId}`,
} as const;
