import { AUTH_LOGIN_URL } from '../config/config.js';
import { apiRequest } from './api.js';

export const CHANGE_PASSWORD_PAGE = '/pages/change-password.html';

const ROLE_HOME_PAGES = {
    admin: '/pages/admin/dashboard.html',
    employee: '/pages/employee/index.html',
};

function getAppRole(role) {
    if (role === 'admin') {
        return 'admin';
    }

    if (role === 'user' || role === 'employee') {
        return 'employee';
    }

    throw new Error('Your account does not have a supported application role.');
}

export async function getCurrentUser() {
    const response = await apiRequest('/me');

    if (!response || !response.user || typeof response.user !== 'object') {
        throw new Error('The authentication service returned an invalid user profile.');
    }

    return response.user;
}

export async function verifyActiveSessionAccess() {
    return apiRequest('/user');
}

export async function createEmployeeAuthAccount({ firstName, lastName, email }) {
    const response = await apiRequest('/admin/employees/accounts', {
        method: 'POST',
        body: JSON.stringify({
            firstName: String(firstName || '').trim(),
            lastName: String(lastName || '').trim(),
            email: String(email || '').trim().toLowerCase(),
        }),
    });

    if (!response || !response.data || !response.data.authUserId) {
        throw new Error('The authentication service returned an invalid account payload.');
    }

    return response.data;
}

export async function changePassword({ currentPassword, password, passwordConfirmation }) {
    const response = await apiRequest('/change-password', {
        method: 'POST',
        body: JSON.stringify({
            current_password: currentPassword,
            password,
            password_confirmation: passwordConfirmation,
        }),
    });

    if (!response || !response.user || typeof response.user !== 'object') {
        throw new Error('The authentication service returned an invalid user profile.');
    }

    return response.user;
}

export function getRoleHomePage(role) {
    return ROLE_HOME_PAGES[getAppRole(role)];
}

export function createLoginRedirectUrl(returnTo = window.location.href) {
    const loginUrl = new URL(AUTH_LOGIN_URL, window.location.origin);
    const returnUrl = new URL(returnTo, window.location.origin);

    if (returnUrl.origin !== window.location.origin) {
        throw new Error('The post-login return URL must belong to this application.');
    }

    loginUrl.searchParams.set('return', returnUrl.href);
    return loginUrl.href;
}

export async function logout() {
    try {
        await apiRequest('/logout', { method: 'POST' });
    } catch (error) {
        if (error.status !== 401) {
            throw error;
        }
    }
}
