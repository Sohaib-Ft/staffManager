<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    // Authentifie l’administrateur avec une session Laravel, sans jeton côté navigateur.
    public function test_admin_can_log_in(): void
    {
        $this->withHeader('Origin', 'http://127.0.0.1:5500');
        User::query()->create([
            'name' => 'Administrateur',
            'email' => 'admin@staffmanager.com',
            'password' => 'Admin@1234',
            'role' => 'admin',
        ]);

        $this->postJson('/api/login', [
            'email' => 'admin@staffmanager.com',
            'password' => 'Admin@1234',
        ])->assertOk()
            ->assertJsonPath('user.role', 'admin')
            ->assertJsonPath('user.email', 'admin@staffmanager.com')
            ->assertJsonStructure(['user' => ['name', 'email', 'role']])
            ->assertJsonMissingPath('token');

        $this->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('user.role', 'admin')
            ->assertJsonPath('user.email', 'admin@staffmanager.com');
    }

    // Vérifie qu'un employé peut s'authentifier et retrouver sa session.
    public function test_employee_can_log_in_with_a_session(): void
    {
        $this->withHeader('Origin', 'http://127.0.0.1:5500');
        User::query()->create([
            'name' => 'Employé',
            'email' => 'employee@staffmanager.com',
            'password' => 'Employee@1234',
            'role' => 'user',
        ]);

        $this->postJson('/api/login', [
            'email' => 'employee@staffmanager.com',
            'password' => 'Employee@1234',
        ])->assertOk()
            ->assertJsonPath('user.role', 'user');

        $this->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('user.role', 'user');
    }

    // Vérifie que la déconnexion invalide la session authentifiée.
    public function test_session_logout_invalidates_the_authenticated_session(): void
    {
        $this->withHeader('Origin', 'http://127.0.0.1:5500');
        User::query()->create([
            'name' => 'Employé',
            'email' => 'employee@staffmanager.com',
            'password' => 'Employee@1234',
            'role' => 'user',
        ]);

        $this->postJson('/api/login', [
            'email' => 'employee@staffmanager.com',
            'password' => 'Employee@1234',
        ])->assertOk();

        $this->postJson('/api/logout')
            ->assertOk()
            ->assertExactJson(['message' => 'Déconnexion réussie']);

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/me')->assertUnauthorized();
    }

    // Retourne la même erreur pour un mot de passe faux ou un compte inconnu.
    public function test_invalid_credentials_share_the_same_response(): void
    {
        $this->withHeader('Origin', 'http://127.0.0.1:5500');
        User::query()->create([
            'name' => 'Utilisateur',
            'email' => 'user@staffmanager.com',
            'password' => 'User@1234',
            'role' => 'user',
        ]);

        $incorrectPassword = $this->postJson('/api/login', [
            'email' => 'user@staffmanager.com',
            'password' => 'wrong-password',
        ]);
        $unknownEmail = $this->postJson('/api/login', [
            'email' => 'unknown@staffmanager.com',
            'password' => 'wrong-password',
        ]);

        $incorrectPassword->assertUnauthorized()
            ->assertExactJson(['message' => 'Email ou mot de passe incorrect']);
        $unknownEmail->assertUnauthorized()
            ->assertExactJson(['message' => 'Email ou mot de passe incorrect']);
    }

    // Retourne les erreurs de validation Laravel lorsque les champs manquent.
    public function test_login_requires_email_and_password(): void
    {
        $this->withHeader('Origin', 'http://127.0.0.1:5500');
        $this->postJson('/api/login', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'password']);
    }

    // Protège le profil et invalide uniquement le jeton déconnecté.
    public function test_me_requires_authentication_and_logout_revokes_only_current_token(): void
    {
        $user = User::query()->create([
            'name' => 'Utilisateur',
            'email' => 'user@staffmanager.com',
            'password' => 'User@1234',
            'role' => 'user',
        ]);
        $token = $user->createToken('first')->plainTextToken;
        $otherToken = $user->createToken('second')->plainTextToken;

        $this->getJson('/api/me')->assertUnauthorized()
            ->assertJsonPath('message', 'Unauthenticated.');
        $this->withToken($token)->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('user.role', 'user');
        $this->withToken($token)->postJson('/api/logout')
            ->assertOk()
            ->assertExactJson(['message' => 'Déconnexion réussie']);
        $this->assertDatabaseCount('personal_access_tokens', 1);
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/me')->assertUnauthorized();
        $this->withToken($otherToken)->getJson('/api/me')->assertOk();
    }

    // Retourne le même message de confirmation pour toute adresse valide.
    public function test_forgot_password_does_not_disclose_account_existence(): void
    {
        Notification::fake();
        User::query()->create([
            'name' => 'Administrateur',
            'email' => 'admin@staffmanager.com',
            'password' => 'Admin@1234',
            'role' => 'admin',
        ]);

        $existing = $this->postJson('/api/forgot-password', [
            'email' => 'admin@staffmanager.com',
        ]);
        $unknown = $this->postJson('/api/forgot-password', [
            'email' => 'unknown@staffmanager.com',
        ]);
        $message = 'Si cette adresse existe, un lien de réinitialisation vient d\'être envoyé.';

        $existing->assertOk()->assertExactJson(['message' => $message]);
        $unknown->assertOk()->assertExactJson(['message' => $message]);
    }

    // Réinitialise le mot de passe et révoque tous les jetons Sanctum.
    public function test_reset_password_changes_password_and_revokes_tokens(): void
    {
        $this->withHeader('Origin', 'http://127.0.0.1:5501');
        $user = User::query()->create([
            'name' => 'Administrateur',
            'email' => 'admin@staffmanager.com',
            'password' => 'Admin@1234',
            'role' => 'admin',
        ]);
        $user->createToken('existing');
        $token = Password::createToken($user);

        $this->postJson('/api/reset-password', [
            'token' => $token,
            'email' => 'admin@staffmanager.com',
            'password' => 'NewPassword123',
            'password_confirmation' => 'NewPassword123',
        ])->assertOk()
            ->assertExactJson(['message' => 'Mot de passe réinitialisé avec succès']);

        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->postJson('/api/login', [
            'email' => 'admin@staffmanager.com',
            'password' => 'Admin@1234',
        ])->assertUnauthorized();
        $this->postJson('/api/login', [
            'email' => 'admin@staffmanager.com',
            'password' => 'NewPassword123',
        ])->assertOk();
        $this->postJson('/api/reset-password', [
            'token' => $token,
            'email' => 'admin@staffmanager.com',
            'password' => 'AnotherPassword123',
            'password_confirmation' => 'AnotherPassword123',
        ])->assertUnprocessable()
            ->assertExactJson(['message' => 'Le lien est invalide ou a expiré']);
    }

    // Limite à cinq tentatives de connexion par minute.
    public function test_login_is_rate_limited_with_a_json_response(): void
    {
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/login', [
                'email' => 'unknown@staffmanager.com',
                'password' => 'wrong-password',
            ])->assertUnauthorized();
        }

        $this->postJson('/api/login', [
            'email' => 'unknown@staffmanager.com',
            'password' => 'wrong-password',
        ])->assertTooManyRequests()
            ->assertJsonStructure(['message']);
    }

    // Retourne une erreur JSON pour les routes API inconnues.
    public function test_unknown_api_route_returns_json_404(): void
    {
        $this->getJson('/api/unknown')->assertNotFound()
            ->assertJsonStructure(['message']);
    }
}
