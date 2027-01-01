export const API_URL = 'http://127.0.0.1:8000/api';
const CSRF_COOKIE_URL = 'http://127.0.0.1:8000/sanctum/csrf-cookie';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Lit et décode la valeur d'un cookie navigateur à partir de son nom.
function getCookie(name) {
    const cookie = document.cookie
        .split('; ')
        .find((entry) => entry.startsWith(`${name}=`));

    return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : null;
}

// Demande un cookie CSRF à Sanctum et retourne le jeton XSRF-TOKEN.
async function getCsrfToken() {
    const response = await fetch(CSRF_COOKIE_URL, {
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

// Envoie une requête JSON à l'API Laravel avec cookies de session et jeton CSRF.
// Sends JSON requests using the Laravel session cookie and CSRF protection.
export async function apiFetch(endpoint, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');

    if (options.body !== undefined && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }

    const method = (options.method || 'GET').toUpperCase();

    if (!SAFE_METHODS.has(method)) {
        headers.set('X-XSRF-TOKEN', await getCsrfToken());
    }

    let response;

    try {
        response = await fetch(`${API_URL}${endpoint}`, {
            ...options,
            method,
            credentials: 'include',
            headers,
        });
    } catch (cause) {
        const networkError = new Error('La connexion au serveur API a échoué.');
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
        let message = '';

        if (data && typeof data === 'object' && typeof data.message === 'string') {
            message = data.message;
        }

        if (!message && data && data.errors && typeof data.errors === 'object') {
            const firstError = Object.values(data.errors)[0];
            message = Array.isArray(firstError) ? firstError[0] : firstError;
        }

        const error = new Error(message || response.statusText || 'Erreur HTTP.');
        error.status = response.status;
        error.data = data;
        throw error;
    }

    return data;
}
