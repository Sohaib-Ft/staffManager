<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAdminRole
{
    // Autorise la requête uniquement si l'utilisateur connecté est administrateur.
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user || $user->role !== 'admin') {
            return response()->json([
                'message' => 'Accès refusé. Droits administrateur requis.',
            ], 403);
        }

        return $next($request);
    }
}
