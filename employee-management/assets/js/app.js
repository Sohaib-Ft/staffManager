import { routeByAuthenticatedRole } from './middleware/auth-guard.js';
import { showSkeleton, showSkeletonError } from './components/skeleton.js';

const status = document.getElementById('auth-status');
showSkeleton(status, 'redirect');

// Shows a retry state in the main area when session routing fails.
routeByAuthenticatedRole().catch((error) => {
    console.error('Unable to initialize the application session.', error);
    showSkeletonError(status, {
        message: error.message || 'Unable to verify your session.',
        onRetry: () => window.location.reload(),
    });
});
