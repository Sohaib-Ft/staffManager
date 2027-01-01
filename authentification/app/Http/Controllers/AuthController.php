<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    // Prépare les informations publiques de l'utilisateur connecté.
    public static function serializeUser(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'must_change_password' => (bool) $user->must_change_password,
        ];
    }

    // Authentifie via la session Laravel utilisée par Sanctum SPA.
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required'],
        ]);

        $credentials['email'] = mb_strtolower(trim($credentials['email']));

        if (! Auth::guard('web')->attempt($credentials)) {
            return response()->json(['message' => 'Email ou mot de passe incorrect'], 401);
        }

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }
        $user = Auth::guard('web')->user();

        return response()->json([
            'user' => self::serializeUser($user),
        ]);
    }

    // Supprime uniquement le jeton Sanctum utilisé par la requête.
    public function logout(Request $request): JsonResponse
    {
        $currentToken = $request->user()->currentAccessToken();

        if ($currentToken instanceof PersonalAccessToken) {
            $currentToken->delete();
        }

        if (Auth::guard('web')->check()) {
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
        }

        return response()->json(['message' => 'Déconnexion réussie']);
    }

    // Retourne le profil de l’utilisateur authentifié.
    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'user' => self::serializeUser($request->user()),
        ]);
    }

    // Permet à l'utilisateur connecté de remplacer son mot de passe temporaire.
    public function changePassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed', 'different:current_password'],
        ], [
            'password.different' => 'Le nouveau mot de passe doit être différent du mot de passe temporaire.',
        ]);

        /** @var User $user */
        $user = $request->user();

        if (! Hash::check($validated['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Le mot de passe actuel est incorrect.'],
            ]);
        }

        $user->password = Hash::make($validated['password']);
        $user->must_change_password = false;
        $user->save();

        return response()->json([
            'message' => 'Mot de passe mis à jour avec succès.',
            'user' => self::serializeUser($user),
        ]);
    }

    // Envoie un lien de réinitialisation sans révéler si le compte existe.
    public function forgotPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
        ]);

        Password::sendResetLink($validated);

        return response()->json([
            'message' => 'Si cette adresse existe, un lien de réinitialisation vient d\'être envoyé.',
        ]);
    }

    // Vérifie le lien, change le mot de passe et révoque tous les jetons.
    public function resetPassword(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'token' => ['required'],
            'email' => ['required', 'email'],
            'password' => ['required', 'min:8', 'confirmed'],
        ]);

        $status = Password::reset(
            $credentials,
            // Enregistre le nouveau mot de passe et révoque les jetons existants.
            function (User $user, string $password): void {
                $user->password = $password;
                $user->must_change_password = false;
                $user->save();
                $user->tokens()->delete();
            },
        );

        if ($status === Password::PASSWORD_RESET) {
            return response()->json(['message' => 'Mot de passe réinitialisé avec succès']);
        }

        return response()->json(['message' => 'Le lien est invalide ou a expiré'], 422);
    }
}
