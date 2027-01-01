import { getPostLoginUrl, login, redirectIfLoggedIn } from './auth.js';

const loginForm = document.getElementById('login-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const passwordToggle = document.getElementById('password-toggle');
const loginButton = document.getElementById('login-button');
const buttonText = document.getElementById('button-text');
const buttonSpinner = document.getElementById('button-spinner');
const errorBox = document.getElementById('error-box');
const errorMessage = document.getElementById('error-message');
const successBox = document.getElementById('success-box');
const successMessage = document.getElementById('success-message');
const eyeOpen = document.getElementById('eye-open');
const eyeClosed = document.getElementById('eye-closed');

// Active ou désactive les champs pendant une requête de connexion.
function setLoading(isLoading) {
    emailInput.disabled = isLoading;
    passwordInput.disabled = isLoading;
    passwordToggle.disabled = isLoading;
    loginButton.disabled = isLoading;
    loginForm.setAttribute('aria-busy', String(isLoading));
    loginButton.setAttribute('aria-busy', String(isLoading));
    buttonText.textContent = isLoading ? 'Connexion en cours...' : 'Se connecter';
    buttonSpinner.classList.toggle('hidden', !isLoading);
}

// Affiche une alerte et applique un état rouge aux deux champs.
function showError(message) {
    successBox.classList.add('hidden');
    successBox.classList.remove('flex');
    errorMessage.textContent = message;
    errorBox.classList.remove('hidden');
    errorBox.classList.add('flex');

    for (const input of [emailInput, passwordInput]) {
        input.setAttribute('aria-invalid', 'true');
        input.classList.remove('border-gray-300', 'focus:border-accent', 'focus:ring-blue-100');
        input.classList.add('border-red-400', 'focus:border-red-400', 'focus:ring-red-100');
    }
}

// Affiche une confirmation de réinitialisation réussie.
function showSuccess(message) {
    errorBox.classList.add('hidden');
    errorBox.classList.remove('flex');
    successMessage.textContent = message;
    successBox.classList.remove('hidden');
    successBox.classList.add('flex');
}

// Masque l’alerte et rétablit le style normal des champs.
function clearError() {
    errorBox.classList.add('hidden');
    errorBox.classList.remove('flex');

    for (const input of [emailInput, passwordInput]) {
        input.setAttribute('aria-invalid', 'false');
        input.classList.remove('border-red-400', 'focus:border-red-400', 'focus:ring-red-100');
        input.classList.add('border-gray-300', 'focus:border-accent', 'focus:ring-blue-100');
    }
}

// Retourne le premier message de validation fourni par l’API.
function getValidationMessage(error) {
    const responseData = error.data;

    if (responseData && typeof responseData.message === 'string') {
        return responseData.message;
    }

    if (responseData && responseData.errors && typeof responseData.errors === 'object') {
        const firstError = Object.values(responseData.errors)[0];

        if (Array.isArray(firstError) && firstError.length > 0) {
            return firstError[0];
        }

        if (typeof firstError === 'string') {
            return firstError;
        }
    }

    return error.message || 'Les données saisies sont invalides.';
}

// Traite la connexion et affiche les erreurs adaptées à la réponse de l’API.
async function handleLogin(event) {
    event.preventDefault();
    clearError();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
        showError('Veuillez remplir tous les champs');
        (!email ? emailInput : passwordInput).focus();
        return;
    }

    if (!emailInput.validity.valid) {
        showError('Veuillez saisir une adresse e-mail valide');
        emailInput.focus();
        return;
    }

    setLoading(true);

    try {
        const user = await login(email, password);
        window.location.assign(getPostLoginUrl(user));
    } catch (error) {
        if (error.status === 401) {
            showError('Email ou mot de passe incorrect');
        } else if (error.status === 422) {
            showError(getValidationMessage(error));
        } else if (error.status === 429) {
            showError('Trop de tentatives. Réessayez dans une minute.');
        } else if (error.isNetworkError) {
            showError('Serveur injoignable, réessayez plus tard');
        } else {
            showError(error.message || 'Une erreur est survenue. Veuillez réessayer.');
        }
    } finally {
        setLoading(false);
    }
}

// Affiche ou masque le mot de passe saisi.
function togglePassword() {
    const isPasswordHidden = passwordInput.type === 'password';
    passwordInput.type = isPasswordHidden ? 'text' : 'password';
    passwordToggle.setAttribute(
        'aria-label',
        isPasswordHidden ? 'Masquer le mot de passe' : 'Afficher le mot de passe',
    );
    passwordToggle.setAttribute('aria-pressed', String(isPasswordHidden));
    eyeOpen.classList.toggle('hidden', isPasswordHidden);
    eyeClosed.classList.toggle('hidden', !isPasswordHidden);
}

if (new URLSearchParams(window.location.search).get('reset') === 'success') {
    showSuccess('Mot de passe réinitialisé. Vous pouvez vous connecter.');
}

// Soumet le formulaire de connexion lors de sa validation.
loginForm.addEventListener('submit', handleLogin);
// Efface les erreurs visuelles dès que l'adresse e-mail est modifiée.
emailInput.addEventListener('input', clearError);
// Efface les erreurs visuelles dès que le mot de passe est modifié.
passwordInput.addEventListener('input', clearError);
// Bascule la visibilité du mot de passe au clic sur le bouton dédié.
passwordToggle.addEventListener('click', togglePassword);
// Vérifie la session active au chargement et affiche une erreur si le serveur répond mal.
redirectIfLoggedIn().catch((error) => {
    showError(error.message || 'Impossible de vérifier la session auprès du serveur.');
});
