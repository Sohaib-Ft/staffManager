export const API_URL = 'http://127.0.0.1:8000/api';
export const TOKEN_STORAGE_KEY = 'staffmanager_token';

// Envoie une requête JSON à l’API et expose les erreurs HTTP avec leur statut.
export async function apiFetch(endpoint, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');
    headers.set('Content-Type', 'application/json');

    const token = localStorage.getItem(TOKEN_STORAGE_KEY);

    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    } else {
        headers.delete('Authorization');
    }

    const requestOptions = {
        ...options,
        headers,
    };

    let response;

    try {
        response = await fetch(`${API_URL}${endpoint}`, requestOptions);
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
