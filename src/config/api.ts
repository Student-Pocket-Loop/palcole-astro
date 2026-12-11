export const API_BASE_URL =
	import.meta.env.PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

export const API_ENDPOINTS = {
	login: '/api/v1/auth/login',
	me: '/api/v1/auth/me',
	refresh: '/api/v1/auth/refresh',
	changePassword: '/api/v1/users/me/password',
	user: (userId: number) => `/api/v1/users/${userId}`,
} as const;
