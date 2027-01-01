import { apiFetch } from './api.js';

// Accepts the current frontend origin so the app works on any local port.
const MAIN_APP_ORIGINS = new Set([window.location.origin, 'http://127.0.0.1:5501']);
const MAIN_APP_URL = `${window.location.origin}/`;
const CHANGE_PASSWORD_PATH = '/pages/change-password.html';

// Supprime les anciennes données d'authentification stockées dans localStorage.
export function clearSessionData() {
    try {
        localStorage.removeItem('staffmanager_token');
        localStorage.removeItem('staffmanager_user');
    } catch (error) {
        console.warn('Unable to clear legacy authentication storage.', error);
    }
}

// Calcule l'URL de destination après connexion en tenant compte du changement de mot de passe.
export function getPostLoginUrl(user = null) {
    const returnUrl = new URLSearchParams(window.location.search).get('return');
    let targetUrl = MAIN_APP_URL;

    if (returnUrl) {
        try {
            const destination = new URL(returnUrl);

            if (MAIN_APP_ORIGINS.has(destination.origin)) {
                targetUrl = destination.href;
            }
        } catch (error) {
            console.warn('Ignoring an invalid post-login return URL.', error);
        }
    }

    if (user && user.must_change_password) {
        const resolved = new URL(targetUrl, window.location.origin);
        return new URL(CHANGE_PASSWORD_PATH, resolved.origin).href;
    }

    return targetUrl;
}

// Récupère le profil de l'utilisateur actuellement connecté via l'API.
export async function getCurrentUser() {
    clearSessionData();

    const response = await apiFetch('/me');

    if (!response || !response.user || typeof response.user !== 'object') {
        throw new Error('The authentication service returned an invalid user profile.');
    }

    return response.user;
}

// Connecte l'utilisateur auprès de Laravel avec son e-mail et son mot de passe.
// Authenticates through Laravel and keeps the session in its HttpOnly cookie.
export async function login(email, password) {
    const response = await apiFetch('/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
    });

    if (!response || !response.user || typeof response.user !== 'object') {
        throw new Error('La réponse de connexion ne contient pas un profil valide.');
    }

    return response.user;
}

// Envoie une demande de réinitialisation de mot de passe pour l'e-mail fourni.
// Requests a password reset for the supplied email address.
export async function forgotPassword(email) {
    const response = await apiFetch('/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
    });

    return response.message;
}

// Soumet le jeton et le nouveau mot de passe pour finaliser la réinitialisation.
// Submits the reset token and new password to Laravel.
export async function resetPassword(token, email, password, passwordConfirmation) {
    const response = await apiFetch('/reset-password', {
        method: 'POST',
        body: JSON.stringify({
            token,
            email,
            password,
            password_confirmation: passwordConfirmation,
        }),
    });

    return response.message;
}

// Ferme la session côté serveur puis redirige vers la page de connexion.
// Invalidates the Laravel session; no credential is stored in browser storage.
export async function logout() {
    try {
        await apiFetch('/logout', { method: 'POST' });
    } catch (error) {
        if (error.status !== 401) {
            throw error;
        }
    }

    window.location.replace('login.html');
}

// Exige une session valide et redirige vers la connexion en cas d'erreur 401.
export async function requireAuth() {
    try {
        return await getCurrentUser();
    } catch (error) {
        if (error.status === 401) {
            window.location.replace('login.html');
            return null;
        }

        throw error;
    }
}

// Redirige automatiquement vers l'application si l'utilisateur est déjà connecté.
export async function redirectIfLoggedIn() {
    try {
        const user = await getCurrentUser();
        window.location.replace(getPostLoginUrl(user));
        return true;
    } catch (error) {
        if (error.status === 401) {
            return false;
        }

        throw error;
    }
}
