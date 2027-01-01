<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AdminEmployeeAccountController extends Controller
{
    private const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    private const LOWER = 'abcdefghijkmnopqrstuvwxyz';
    private const DIGITS = '23456789';
    private const SYMBOLS = '!@#$%&*?-';

    /**
     * Crée un compte d'authentification Employé (rôle `user`) avec un mot de passe
     * temporaire généré de manière cryptographiquement sûre.
     */
    public function store(Request $request): JsonResponse
    {
        $request->merge([
            'email' => mb_strtolower(trim((string) $request->input('email', ''))),
            'firstName' => trim((string) $request->input('firstName', '')),
            'lastName' => trim((string) $request->input('lastName', '')),
        ]);

        $validated = $request->validate([
            'firstName' => ['required', 'string', 'max:100'],
            'lastName' => ['required', 'string', 'max:100'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
        ], [
            'email.unique' => 'Un compte utilisateur existe déjà avec cette adresse e-mail.',
        ]);

        $temporaryPassword = $this->generateTemporaryPassword(14);
        $fullName = trim($validated['firstName'].' '.$validated['lastName']);

        $user = User::query()->create([
            'name' => $fullName,
            'email' => $validated['email'],
            'password' => Hash::make($temporaryPassword),
            'role' => 'user',
            'must_change_password' => true,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Employee account created successfully.',
            'data' => [
                'authUserId' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'temporaryPassword' => $temporaryPassword,
                'mustChangePassword' => true,
            ],
        ], 201);
    }

    /**
     * Génère un mot de passe aléatoire à l'aide de random_bytes() sans biais modulo.
     */
    private function generateTemporaryPassword(int $length = 14): string
    {
        $all = self::UPPER.self::LOWER.self::DIGITS.self::SYMBOLS;

        $chars = [
            $this->pickChar(self::UPPER),
            $this->pickChar(self::LOWER),
            $this->pickChar(self::DIGITS),
            $this->pickChar(self::SYMBOLS),
        ];

        for ($i = count($chars); $i < $length; $i++) {
            $chars[] = $this->pickChar($all);
        }

        // Mélange de Fisher-Yates piloté par random_bytes().
        for ($i = count($chars) - 1; $i > 0; $i--) {
            $j = $this->secureIndex($i + 1);
            [$chars[$i], $chars[$j]] = [$chars[$j], $chars[$i]];
        }

        return implode('', $chars);
    }

    // Choisit un caractère de l'alphabet sans biais modulo.
    private function pickChar(string $alphabet): string
    {
        return $alphabet[$this->secureIndex(strlen($alphabet))];
    }

    // Tire un index aléatoire uniforme inférieur à la borne fournie.
    private function secureIndex(int $maxExclusive): int
    {
        $limit = intdiv(256, $maxExclusive) * $maxExclusive;

        do {
            $byte = ord(random_bytes(1));
        } while ($byte >= $limit);

        return $byte % $maxExclusive;
    }
}
