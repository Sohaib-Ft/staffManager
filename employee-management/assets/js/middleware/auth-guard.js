import {
    createLoginRedirectUrl,
    getCurrentUser,
    getRoleHomePage,
    logout,
} from '../services/auth.service.js';

function redirectToLogin(returnTo = window.location.href) {
    window.location.replace(createLoginRedirectUrl(returnTo));
}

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

    const homePage = getRoleHomePage(user.role);
    window.location.replace(new URL(homePage, window.location.origin));
}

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

    const homePage = getRoleHomePage(user.role);

    if (user.role !== expectedRole && !(expectedRole === 'employee' && user.role === 'user')) {
        window.location.replace(new URL(homePage, window.location.origin));
        return null;
    }

    return user;
}

export async function logoutAndRedirect() {
    await logout();
    redirectToLogin();
}
