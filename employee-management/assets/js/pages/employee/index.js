import { logoutAndRedirect, requireRole } from '../../middleware/auth-guard.js';
import { hideSkeleton, showSkeleton, showSkeletonError, waitForSkeleton } from '../../utils/skeleton.js';

const status = document.getElementById('auth-status');
const logoutButton = document.getElementById('logout-button');
const content = document.getElementById('employee-content');

// Loads the employee session while showing a skeleton in the main content area.
async function initializePage() {
    showSkeleton(status, 'employee');

    try {
        const user = await requireRole('employee');

        if (user) {
            document.getElementById('user-name').textContent = user.name || user.email;
            document.getElementById('user-email').textContent = user.email;
            await waitForSkeleton(status);
            hideSkeleton(status);
            content?.classList.remove('hidden');
            logoutButton?.classList.remove('hidden');
        }
    } catch (error) {
        console.error('Unable to load the employee session.', error);
        showSkeletonError(status, {
            message: error.message || 'Unable to verify your session.',
            onRetry: initializePage,
        });
    }
}

// Logs the employee out and redirects to the login page.
logoutButton.addEventListener('click', async () => {
    logoutButton.disabled = true;

    try {
        await logoutAndRedirect();
    } catch (error) {
        console.error('Logout failed.', error);
        status.textContent = error.message || 'Logout failed. Please try again.';
        logoutButton.disabled = false;
    }
});

initializePage();
