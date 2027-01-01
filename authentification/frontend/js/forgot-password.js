import { forgotPassword } from './auth.js';

const forgotForm = document.getElementById('forgot-password-form');
const emailInput = document.getElementById('email');
const submitButton = document.getElementById('forgot-button');
const buttonText = document.getElementById('button-text');
const buttonSpinner = document.getElementById('button-spinner');
const errorBox = document.getElementById('error-box');
const errorMessage = document.getElementById('error-message');
const successBox = document.getElementById('success-box');
const successMessage = document.getElementById('success-message');

// Active ou désactive le champ et le bouton pendant l’envoi.
function setLoading(isLoading) {
    emailInput.disabled = isLoading;
    submitButton.disabled = isLoading;
    forgotForm.setAttribute('aria-busy', String(isLoading));
    submitButton.setAttribute('aria-busy', String(isLoading));
    buttonText.textContent = isLoading ? 'Envoi en cours...' : 'Envoyer le lien';
    buttonSpinner.classList.toggle('hidden', !isLoading);
}

// Affiche l’erreur et colore le champ en rouge.
function showError(message) {
    successBox.classList.add('hidden');
    successBox.classList.remove('flex');
    errorMessage.textContent = message;
    errorBox.classList.remove('hidden');
    errorBox.classList.add('flex');
    emailInput.setAttribute('aria-invalid', 'true');
    emailInput.classList.remove('border-gray-300', 'focus:border-accent', 'focus:ring-blue-100');
    emailInput.classList.add('border-red-400', 'focus:border-red-400', 'focus:ring-red-100');
}

// Affiche le message et masque le formulaire après l’envoi.
function showSuccess(message) {
    errorBox.classList.add('hidden');
    errorBox.classList.remove('flex');
    successMessage.textContent = message;
    successBox.classList.remove('hidden');
    successBox.classList.add('flex');
    forgotForm.classList.add('hidden');
}

// Masque l’erreur et rétablit le style normal du champ.
function clearError() {
    errorBox.classList.add('hidden');
    errorBox.classList.remove('flex');
    emailInput.setAttribute('aria-invalid', 'false');
    emailInput.classList.remove('border-red-400', 'focus:border-red-400', 'focus:ring-red-100');
    emailInput.classList.add('border-gray-300', 'focus:border-accent', 'focus:ring-blue-100');
}

// Retourne un message clair pour les erreurs HTTP et réseau.
function getErrorMessage(error) {
    if (error.status === 429) {
        return 'Trop de demandes. Réessayez dans une minute.';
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

// Envoie une demande de réinitialisation et affiche son résultat.
async function handleForgotPassword(event) {
    event.preventDefault();
    clearError();

    const email = emailInput.value.trim();

    if (!email || !emailInput.validity.valid) {
        showError(email ? 'Veuillez saisir une adresse e-mail valide.' : 'Veuillez saisir une adresse e-mail.');
        emailInput.focus();
        return;
    }

    setLoading(true);

    try {
        const message = await forgotPassword(email);
        showSuccess(message);
    } catch (error) {
        showError(getErrorMessage(error));
    } finally {
        setLoading(false);
    }
}

// Déclenche l'envoi du formulaire de mot de passe oublié lors de sa soumission.
forgotForm.addEventListener('submit', handleForgotPassword);
// Efface l'erreur affichée dès que l'utilisateur modifie son adresse e-mail.
emailInput.addEventListener('input', clearError);
