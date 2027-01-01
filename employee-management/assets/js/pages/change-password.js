import { logoutAndRedirect, requirePasswordChangePending } from '../middleware/auth-guard.js';
import { changePassword, getRoleHomePage } from '../services/auth.service.js';
import { applyFormErrors } from '../utils/validation.js';

const loadingGate = document.getElementById('loading-gate');
const card = document.getElementById('change-password-card');
const accountEmail = document.getElementById('account-email');
const form = document.getElementById('change-password-form');
const errorBox = document.getElementById('error-box');
const submitBtn = document.getElementById('submit-btn');
const logoutBtn = document.getElementById('logout-btn');
const toggleCheckbox = document.getElementById('toggle-passwords');

// Affiche un message d'erreur dans le bandeau prévu à cet effet.
function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.remove('hidden');
}

// Efface les messages d'erreur généraux et ceux des champs du formulaire.
function clearErrors() {
    errorBox.classList.add('hidden');
    errorBox.textContent = '';
    applyFormErrors(form, {});
}

// Vérifie la session en attente de changement de mot de passe et affiche le formulaire.
async function init() {
    try {
        const user = await requirePasswordChangePending();
        if (!user) return;

        accountEmail.textContent = user.email;
        loadingGate.classList.add('hidden');
        card.classList.remove('hidden');
    } catch (error) {
        loadingGate.textContent = error.message || 'Unable to verify your session.';
    }
}

toggleCheckbox?.addEventListener('change',
    // Affiche ou masque en clair les trois champs de mot de passe.
    () => {
    const type = toggleCheckbox.checked ? 'text' : 'password';
    for (const id of ['current_password', 'password', 'password_confirmation']) {
        const input = document.getElementById(id);
        if (input) input.type = type;
    }
});

logoutBtn?.addEventListener('click',
    // Déconnecte l'utilisateur lorsqu'il clique sur le bouton de déconnexion.
    async () => {
    logoutBtn.disabled = true;
    try {
        await logoutAndRedirect();
    } catch (error) {
        showError(error.message || 'Logout failed.');
        logoutBtn.disabled = false;
    }
});

form?.addEventListener('submit',
    // Valide les mots de passe saisis puis envoie la mise à jour à l'API.
    async (event) => {
    event.preventDefault();
    clearErrors();

    const fd = new FormData(form);
    const currentPassword = String(fd.get('current_password') || '');
    const password = String(fd.get('password') || '');
    const passwordConfirmation = String(fd.get('password_confirmation') || '');

    const clientErrors = {};
    if (!currentPassword) clientErrors.current_password = 'Current temporary password is required.';
    if (password.length < 8) clientErrors.password = 'New password must be at least 8 characters.';
    if (password && currentPassword && password === currentPassword) {
        clientErrors.password = 'New password must be different from your temporary password.';
    }
    if (password !== passwordConfirmation) {
        clientErrors.password_confirmation = 'Passwords do not match.';
    }

    if (Object.keys(clientErrors).length > 0) {
        applyFormErrors(form, clientErrors);
        return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Updating password...';

    try {
        const updatedUser = await changePassword({
            currentPassword,
            password,
            passwordConfirmation,
        });
        const homePage = getRoleHomePage(updatedUser.role);
        window.location.replace(new URL(homePage, window.location.origin));
    } catch (error) {
        const apiErrors = error.data?.errors;
        if (apiErrors && typeof apiErrors === 'object') {
            const mapped = {};
            for (const [key, val] of Object.entries(apiErrors)) {
                mapped[key] = Array.isArray(val) ? val[0] : String(val);
            }
            applyFormErrors(form, mapped);
        }
        showError(error.message || 'Unable to update password.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Update Password & Continue';
    }
});

init();
