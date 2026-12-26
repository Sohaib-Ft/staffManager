import {
    CHANGE_PASSWORD_PAGE,
    createLoginRedirectUrl,
    getCurrentUser,
    getRoleHomePage,
    logout,
    verifyActiveSessionAccess,
} from '../services/auth.service.js';

function redirectToLogin(returnTo = window.location.href) {
    window.location.replace(createLoginRedirectUrl(returnTo));
}

function redirectToChangePassword() {
    window.location.replace(new URL(CHANGE_PASSWORD_PAGE, window.location.origin));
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

    if (user.must_change_password) {
        redirectToChangePassword();
        return;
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

export async function logoutAndRedirect() {
    await logout();
    redirectToLogin(new URL('/', window.location.origin).href);
}
