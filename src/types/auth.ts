export interface AuthCredentials {
    username: string;
    password: string;
}

export interface RegisterCredentials extends AuthCredentials {
    email: string;
}

export interface AuthResponse {
    token_type: string;
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope: string | null;
}

export interface User {
    userId: number;
    username: string;
    email: string;
    createDate: string;
    accountExpirationDate: string | null;
    credentialsExpirationDate: string | null;
    isLocked: boolean;
    isEnabled: boolean;
    userRolName: string;
}

export interface ApiErrorResponse {
    status?: number;
    title?: string;
    detail?: string;
    message?: string;
    error?: string;
    errors?: Record<string, string>;
}

export interface Session {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
}

export interface UserProfileDetails {
    userId: number;
    rolesRoleId: number;
    username: string;
    email: string;
    educationalCenter: string | null;
    createDate: string;
    accountExpirationDate: string | null;
    credentialsExpirationDate: string | null;
    isLocked: boolean;
    isEnabled: boolean;
}

export interface UpdateOwnProfileRequest {
    username: string;
    email: string;
    password?: string;
}

export interface ChangePasswordRequest {
    currentPassword: string;
    newPassword: string;
}
