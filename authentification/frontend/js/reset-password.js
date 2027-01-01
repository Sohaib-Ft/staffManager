import { clearSessionData, resetPassword } from './auth.js';

const resetForm = document.getElementById('reset-password-form');
const passwordInput = document.getElementById('password');
const confirmationInput = document.getElementById('password-confirmation');
const passwordToggle = document.getElementById('password-toggle');
const confirmationToggle = document.getElementById('confirmation-toggle');
const submitButton = document.getElementById('reset-button');
const buttonText = document.getElementById('button-text');
const buttonSpinner = document.getElementById('button-spinner');
const errorBox = document.getElementById('error-box');
const errorMessage = document.getElementById('error-message');
const resetParams = getResetParams();

// Lit le jeton et l’adresse du lien de réinitialisation.
function getResetParams() {
    const searchParams = new URLSearchParams(window.location.search);

    return {
        token: searchParams.get('token') || '',
        email: searchParams.get('email') || '',
    };
}

// Active ou désactive les champs et boutons pendant la requête.
function setLoading(isLoading) {
    passwordInput.disabled = isLoading;
    confirmationInput.disabled = isLoading;
    passwordToggle.disabled = isLoading;
    confirmationToggle.disabled = isLoading;
    submitButton.disabled = isLoading;
    resetForm.setAttribute('aria-busy', String(isLoading));
    submitButton.setAttribute('aria-busy', String(isLoading));
    buttonText.textContent = isLoading ? 'Réinitialisation en cours...' : 'Réinitialiser le mot de passe';
    buttonSpinner.classList.toggle('hidden', !isLoading);
}

// Affiche l’erreur et colore les deux champs en rouge.
function showError(message) {
    errorMessage.textContent = message;
    errorBox.classList.remove('hidden');
    errorBox.classList.add('flex');

    for (const input of [passwordInput, confirmationInput]) {
        input.setAttribute('aria-invalid', 'true');
        input.classList.remove('border-gray-300', 'focus:border-accent', 'focus:ring-blue-100');
        input.classList.add('border-red-400', 'focus:border-red-400', 'focus:ring-red-100');
    }
}

// Masque l’erreur et rétablit le style normal des champs.
function clearError() {
    errorBox.classList.add('hidden');
    errorBox.classList.remove('flex');

    for (const input of [passwordInput, confirmationInput]) {
        input.setAttribute('aria-invalid', 'false');
        input.classList.remove('border-red-400', 'focus:border-red-400', 'focus:ring-red-100');
        input.classList.add('border-gray-300', 'focus:border-accent', 'focus:ring-blue-100');
    }
}

// Affiche ou masque le champ de mot de passe indiqué.
function togglePassword(inputId, buttonId) {
    const input = document.getElementById(inputId);
    const button = document.getElementById(buttonId);
    const isPasswordHidden = input.type === 'password';

    input.type = isPasswordHidden ? 'text' : 'password';
    button.setAttribute('aria-label', isPasswordHidden ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    button.setAttribute('aria-pressed', String(isPasswordHidden));
    button.querySelector('[data-eye-open]').classList.toggle('hidden', isPasswordHidden);
    button.querySelector('[data-eye-closed]').classList.toggle('hidden', !isPasswordHidden);
}

// Retourne un message clair pour les erreurs HTTP et réseau.
function getErrorMessage(error) {
    if (error.status === 429) {
        return 'Trop de tentatives. Réessayez dans une minute.';
    }

    if (error.isNetworkError) {
        return 'Serveur injoignable, réessayez plus tard';
    }

    const responseData = error.data;

    if (responseData && responseData.errors && typeof responseData.errors === 'object') {
        const firstError = Object.values(responseData.errors)[0];

        if (Array.isArray(firstError) && firstError.length > 0) {
            return firstError[0];
        }

        if (typeof firstError === 'string') {
            return firstError;
        }
    }

    return (responseData && responseData.message) || error.message || 'Une erreur est survenue. Veuillez réessayer.';
}

// Valide les mots de passe puis envoie la nouvelle valeur à l’API.
async function handleResetPassword(event) {
    event.preventDefault();
    clearError();

    if (!resetParams.token || !resetParams.email) {
        showError('Lien invalide');
        return;
    }

    const password = passwordInput.value;
    const passwordConfirmation = confirmationInput.value;

    if (!password || !passwordConfirmation) {
        showError('Veuillez remplir tous les champs');
        (!password ? passwordInput : confirmationInput).focus();
        return;
    }

    if (password.length < 8) {
        showError('Le mot de passe doit contenir au moins 8 caractères');
        passwordInput.focus();
        return;
    }

    if (password !== passwordConfirmation) {
        showError('Les mots de passe ne correspondent pas');
        confirmationInput.focus();
        return;
    }

    setLoading(true);

    try {
        await resetPassword(
            resetParams.token,
            resetParams.email,
            password,
            passwordConfirmation,
        );
        clearSessionData();
        window.location.assign('login.html?reset=success');
    } catch (error) {
        showError(getErrorMessage(error));
    } finally {
        setLoading(false);
    }
}

if (!resetParams.token || !resetParams.email) {
    for (const control of resetForm.elements) {
        control.disabled = true;
    }

    showError('Lien invalide');
} else {
    // Soumet le formulaire de réinitialisation lors de son envoi.
    resetForm.addEventListener('submit', handleResetPassword);
    // Efface l'erreur visuelle lors de la saisie du nouveau mot de passe.
    passwordInput.addEventListener('input', clearError);
    // Efface l'erreur visuelle lors de la saisie de la confirmation.
    confirmationInput.addEventListener('input', clearError);
    // Affiche ou masque le champ du nouveau mot de passe au clic.
    passwordToggle.addEventListener('click', () => togglePassword('password', 'password-toggle'));
    // Affiche ou masque le champ de confirmation au clic.
    confirmationToggle.addEventListener('click', () => togglePassword('password-confirmation', 'confirmation-toggle'));
}
