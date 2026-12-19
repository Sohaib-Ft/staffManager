import { getUser, logout, requireAuth } from './auth.js';

const logoutButtons = document.querySelectorAll('[data-logout]');

// Affiche le nom, l’adresse e-mail et le rôle du compte connecté.
function renderUserInfo(user) {
    const role = user.role === 'admin'
        ? 'Administrateur'
        : user.role === 'user'
            ? 'Utilisateur'
            : user.role || 'Non renseigné';

    document.getElementById('user-name').textContent = user.name || 'Non renseigné';
    document.getElementById('user-email').textContent = user.email || 'Non renseigné';
    document.getElementById('user-role').textContent = role;
}

// Affiche les éléments réservés à l’administration pour le rôle admin.
function renderMenuByRole(user) {
    const isAdmin = user.role === 'admin';
    const adminMenuItem = document.getElementById('admin-menu-item');
    adminMenuItem.classList.toggle('hidden', !isAdmin);
    adminMenuItem.classList.toggle('flex', isAdmin);
    document.getElementById('admin-space').classList.toggle('hidden', !isAdmin);
}

// Termine la session après l’action de déconnexion.
async function handleLogout() {
    await logout();
}

// Protège la page puis remplit le tableau de bord avec le profil connecté.
function initDashboard() {
    if (!requireAuth()) {
        return;
    }

    const user = getUser();

    if (!user) {
        window.location.replace('login.html');
        return;
    }

    renderUserInfo(user);
    renderMenuByRole(user);
}

for (const logoutButton of logoutButtons) {
    logoutButton.addEventListener('click', handleLogout);
}

initDashboard();
