<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    /**
     * The current password being used by the factory.
     */
    protected static ?string $password;

    // Prépare les valeurs par défaut d'un nouvel utilisateur de test.
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
        ];
    }

    // Retourne un état de fabrique avec l'adresse courriel non vérifiée.
    public function unverified(): static
    {
        // Efface la date de vérification du compte généré.
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }
}
