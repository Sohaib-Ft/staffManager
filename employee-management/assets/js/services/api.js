import { API_BASE_URL, AUTH_SERVICE_URL } from '../config/config.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Lit et décode un cookie du navigateur à partir de son nom.
function getCookie(name) {
    const cookie = document.cookie
        .split('; ')
        .find((entry) => entry.startsWith(`${name}=`));

    return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : null;
}

// Récupère le jeton CSRF depuis Sanctum et lit le cookie XSRF-TOKEN.
async function getCsrfToken() {
    const response = await fetch(`${AUTH_SERVICE_URL}/sanctum/csrf-cookie`, {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
        throw new Error(`CSRF initialization failed with status ${response.status}.`);
    }

    const csrfToken = getCookie('XSRF-TOKEN');

    if (!csrfToken) {
        throw new Error('The authentication service did not provide a CSRF cookie.');
    }

    return csrfToken;
}

// Exécute une requête API authentifiée par cookie et gère les erreurs réseau ou HTTP.
export async function apiRequest(path, options = {}) {
    const endpoint = path.startsWith('/') ? path : `/${path}`;
    const method = (options.method || 'GET').toUpperCase();
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');

    if (options.body !== undefined && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }

    if (!SAFE_METHODS.has(method)) {
        headers.set('X-XSRF-TOKEN', await getCsrfToken());
    }

    let response;

    try {
        response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            method,
            credentials: 'include',
            headers,
        });
    } catch (cause) {
        const networkError = new Error('The authentication service could not be reached.');
        networkError.isNetworkError = true;
        networkError.cause = cause;
        throw networkError;
    }

    const responseText = await response.text();
    let data = null;

    if (responseText) {
        try {
            data = JSON.parse(responseText);
        } catch {
            data = { message: responseText };
        }
    }

    if (!response.ok) {
        const message = data && typeof data === 'object' && typeof data.message === 'string'
            ? data.message
            : `API request failed with status ${response.status}.`;
        const error = new Error(message);
        error.status = response.status;
        error.data = data;
        throw error;
    }

    return data;
}
