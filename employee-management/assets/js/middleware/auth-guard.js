import {
    CHANGE_PASSWORD_PAGE,
    createLoginRedirectUrl,
    getCurrentUser,
    getRoleHomePage,
    logout,
    verifyActiveSessionAccess,
} from '../services/auth.service.js';

// Redirige l'utilisateur vers la page de connexion avec l'URL de retour.
function redirectToLogin(returnTo = window.location.href) {
    window.location.replace(createLoginRedirectUrl(returnTo));
}

// Redirige l'utilisateur vers la page de changement de mot de passe obligatoire.
function redirectToChangePassword() {
    window.location.replace(new URL(CHANGE_PASSWORD_PAGE, window.location.origin));
}

// Oriente l'utilisateur authentifié vers l'accueil correspondant à son rôle.
export async function routeByAuthenticatedRole() {
    let user;

    try {
        user = await getCurrentUser();
    } catch (error) {
        if (error.status === 401) {
            redirectToLogin();
            return;
        }

        throw error;
    }

    if (user.must_change_password) {
        redirectToChangePassword();
        return;
    }

    const homePage = getRoleHomePage(user.role);
    window.location.replace(new URL(homePage, window.location.origin));
}

// Vérifie que l'utilisateur connecté possède le rôle attendu avant d'autoriser l'accès.
export async function requireRole(expectedRole) {
    let user;

    try {
        user = await getCurrentUser();
    } catch (error) {
        if (error.status === 401) {
            redirectToLogin();
            return null;
        }

        throw error;
    }

    if (user.must_change_password) {
        redirectToChangePassword();
        return null;
    }

    const homePage = getRoleHomePage(user.role);

    if (user.role !== expectedRole && !(expectedRole === 'employee' && user.role === 'user')) {
        window.location.replace(new URL(homePage, window.location.origin));
        return null;
    }

    try {
        await verifyActiveSessionAccess();
    } catch (error) {
        if (error.status === 401) {
            redirectToLogin();
            return null;
        }
        if (error.status === 403 && error.data?.code === 'PASSWORD_CHANGE_REQUIRED') {
            redirectToChangePassword();
            return null;
        }
        throw error;
    }

    return user;
}

// Vérifie que l'utilisateur connecté doit effectivement changer son mot de passe.
export async function requirePasswordChangePending() {
    let user;

    try {
        user = await getCurrentUser();
    } catch (error) {
        if (error.status === 401) {
            redirectToLogin();
            return null;
        }

        throw error;
    }

    if (!user.must_change_password) {
        const homePage = getRoleHomePage(user.role);
        window.location.replace(new URL(homePage, window.location.origin));
        return null;
    }

    return user;
}

// Déconnecte l'utilisateur puis le redirige vers la page de connexion.
export async function logoutAndRedirect() {
    await logout();
    redirectToLogin(new URL('/', window.location.origin).href);
}
