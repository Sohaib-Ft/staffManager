import { routeByAuthenticatedRole } from './middleware/auth-guard.js';
import { showSkeleton, showSkeletonError } from './utils/skeleton.js';

const status = document.getElementById('auth-status');
showSkeleton(status, 'redirect');

// Affiche une erreur avec bouton de réessai si le routage de session échoue.
// Shows a retry state in the main area when session routing fails.
routeByAuthenticatedRole().catch((error) => {
    console.error('Unable to initialize the application session.', error);
    showSkeletonError(status, {
        message: error.message || 'Unable to verify your session.',
        // Recharge la page entière lorsque l'utilisateur clique sur réessayer.
        onRetry: () => window.location.reload(),
    });
});
