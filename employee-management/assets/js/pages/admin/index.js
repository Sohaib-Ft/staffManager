import { requireRole } from '../../middleware/auth-guard.js';
import { showSkeleton, showSkeletonError } from '../../utils/skeleton.js';

const status = document.getElementById('auth-status');
showSkeleton(status, 'redirect');

// Verifies the administrator session and redirects to the dashboard.
async function redirectAdmin() {
    showSkeleton(status, 'redirect');

    try {
        const user = await requireRole('admin');
        if (user) {
            window.location.replace('./dashboard.html');
        }
    } catch (error) {
        console.error('Unable to verify administrator session.', error);
        showSkeletonError(status, {
            message: error.message || 'Unable to verify your session.',
            onRetry: redirectAdmin,
        });
    }
}

redirectAdmin();
