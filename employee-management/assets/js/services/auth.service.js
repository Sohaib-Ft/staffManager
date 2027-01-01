import { AUTH_LOGIN_URL } from '../config/config.js';
import { t } from '../i18n/index.js';
import { apiRequest } from './api.js';

export const CHANGE_PASSWORD_PAGE = '/pages/change-password.html';

const ROLE_HOME_PAGES = {
    admin: '/pages/admin/dashboard.html',
    employee: '/pages/employee/index.html',
};

// Normalise le rôle renvoyé par l'API en rôle applicatif ('admin' ou 'employee').
function getAppRole(role) {
    if (role === 'admin') {
        return 'admin';
    }

    if (role === 'user' || role === 'employee') {
        return 'employee';
    }

    throw new Error(t('errors.noSupportedRole'));
}

// Récupère le profil de l'utilisateur connecté depuis l'API d'authentification.
export async function getCurrentUser() {
    const response = await apiRequest('/me');

    if (!response || !response.user || typeof response.user !== 'object') {
        throw new Error(t('errors.invalidUserProfile'));
    }

    return response.user;
}

// Vérifie que la session côté serveur reste autorisée à accéder aux routes protégées.
export async function verifyActiveSessionAccess() {
    return apiRequest('/user');
}

// Crée un compte de connexion Laravel pour un nouvel employé et renvoie ses identifiants initiaux.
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
        throw new Error(t('errors.invalidAccountPayload'));
    }

    return response.data;
}

// Envoie la demande de modification de mot de passe de l'utilisateur connecté.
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
        throw new Error(t('errors.invalidUserProfile'));
    }

    return response.user;
}

// Retourne le chemin de la page d'accueil correspondant au rôle de l'utilisateur.
export function getRoleHomePage(role) {
    return ROLE_HOME_PAGES[getAppRole(role)];
}

// Construit l'URL de redirection vers la page de connexion avec le paramètre de retour.
export function createLoginRedirectUrl(returnTo = window.location.href) {
    const loginUrl = new URL(AUTH_LOGIN_URL, window.location.origin);
    const returnUrl = new URL(returnTo, window.location.origin);

    if (returnUrl.origin !== window.location.origin) {
        throw new Error(t('errors.returnUrlOrigin'));
    }

    loginUrl.searchParams.set('return', returnUrl.href);
    return loginUrl.href;
}

// Termine la session côté Laravel en ignorant une éventuelle erreur 401.
export async function logout() {
    try {
        await apiRequest('/logout', { method: 'POST' });
    } catch (error) {
        if (error.status !== 401) {
            throw error;
        }
    }
}
