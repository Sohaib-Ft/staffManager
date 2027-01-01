<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePasswordChanged
{
    // Bloque les requêtes normales tant que l'utilisateur n'a pas changé son mot de passe temporaire.
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && $user->must_change_password) {
            return response()->json([
                'message' => 'Vous devez modifier votre mot de passe temporaire avant de continuer.',
                'code' => 'PASSWORD_CHANGE_REQUIRED',
                'must_change_password' => true,
            ], 403);
        }

        return $next($request);
    }
}
