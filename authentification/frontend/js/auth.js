import { apiFetch, TOKEN_STORAGE_KEY } from './api.js';

const USER_STORAGE_KEY = 'staffmanager_user';

// Supprime les éléments de session conservés dans le navigateur.
export function clearSessionData() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
}

// Enregistre le jeton et le profil renvoyés après une connexion réussie.
export function saveSession(token, user) {
    if (
        typeof token !== 'string'
        || token.length === 0
        || !user
        || typeof user !== 'object'
        || Array.isArray(user)
    ) {
        throw new Error('La réponse de connexion ne contient pas une session valide.');
    }

    const storedUser = JSON.stringify(user);
    localStorage.setItem(USER_STORAGE_KEY, storedUser);
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

// Retourne le jeton conservé dans le navigateur.
export function getToken() {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
}

// Retourne le profil conservé ou vide une session mal formée.
export function getUser() {
    const storedUser = localStorage.getItem(USER_STORAGE_KEY);

    if (!storedUser) {
        return null;
    }

    try {
        const user = JSON.parse(storedUser);

        if (!user || typeof user !== 'object' || Array.isArray(user)) {
            throw new TypeError('Le profil enregistré n’est pas un objet valide.');
        }

        return user;
    } catch (error) {
        console.error('Impossible de lire le profil enregistré.', error);
        clearSessionData();
        return null;
    }
}

// Indique si un jeton de connexion est enregistré.
export function isLoggedIn() {
    return Boolean(getToken());
}

// Authentifie l’utilisateur et enregistre la session renvoyée par l’API.
export async function login(email, password) {
    const response = await apiFetch('/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
    });
    const token = response && (response.token || response.access_token);
    const user = response && response.user;

    saveSession(token, user);
    return user;
}

// Demande l’envoi d’un lien de réinitialisation à l’adresse saisie.
export async function forgotPassword(email) {
    const response = await apiFetch('/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
    });

    return response.message;
}

// Envoie le nouveau mot de passe avec le jeton et l’adresse du lien.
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

// Révoque la session puis efface les données locales même si l’API échoue.
export async function logout() {
    try {
        await apiFetch('/logout', { method: 'POST' });
    } catch (error) {
        console.error('La révocation de la session a échoué.', error);
    } finally {
        clearSessionData();
        window.location.replace('login.html');
    }
}

// Redirige vers la connexion lorsqu’aucune session complète n’est disponible.
export function requireAuth() {
    if (!isLoggedIn() || !getUser()) {
        clearSessionData();
        window.location.replace('login.html');
        return false;
    }

    return true;
}

// Redirige vers le tableau de bord lorsqu’une session complète existe déjà.
export function redirectIfLoggedIn() {
    if (isLoggedIn() && getUser()) {
        window.location.replace('dashboard.html');
        return true;
    }

    return false;
}

// Vérifie si le profil connecté possède le rôle demandé.
export function hasRole(role) {
    const user = getUser();
    return Boolean(user && user.role === role);
}
