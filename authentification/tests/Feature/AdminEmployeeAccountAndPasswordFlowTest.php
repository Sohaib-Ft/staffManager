<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminEmployeeAccountAndPasswordFlowTest extends TestCase
{
    use RefreshDatabase;

    // Vérifie que l'administrateur crée un compte employé avec un mot de passe temporaire sûr.
    public function test_admin_can_create_employee_account_with_secure_temporary_password(): void
    {
        $admin = User::query()->create([
            'name' => 'Administrateur',
            'email' => 'admin@staffmanager.com',
            'password' => 'Admin@1234',
            'role' => 'admin',
            'must_change_password' => false,
        ]);

        Sanctum::actingAs($admin);

        $response = $this->postJson('/api/admin/employees/accounts', [
            'firstName' => 'Ahmed',
            'lastName' => 'Benali',
            'email' => 'AHMED.BENALI@staffmanager.com',
            // Attempted privilege escalation must be ignored by backend.
            'role' => 'admin',
            'password' => 'ManualAttempt123',
        ]);

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.email', 'ahmed.benali@staffmanager.com')
            ->assertJsonPath('data.role', 'user')
            ->assertJsonPath('data.mustChangePassword', true);

        $data = $response->json('data');
        $this->assertIsInt($data['authUserId']);
        $this->assertGreaterThanOrEqual(12, strlen($data['temporaryPassword']));
        $this->assertNotSame('ManualAttempt123', $data['temporaryPassword']);

        $created = User::query()->findOrFail($data['authUserId']);
        $this->assertSame('user', $created->role);
        $this->assertTrue($created->must_change_password);
        $this->assertTrue(Hash::check($data['temporaryPassword'], $created->password));
        $this->assertNotSame($data['temporaryPassword'], $created->password);

        // Normal auth endpoints must never leak passwords or hashes.
        Sanctum::actingAs($created);
        $this->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('user.id', $created->id)
            ->assertJsonPath('user.must_change_password', true)
            ->assertJsonMissingPath('user.password');
    }

    // Vérifie que seuls les administrateurs peuvent créer des comptes employés.
    public function test_unauthenticated_and_non_admin_users_cannot_create_employee_accounts(): void
    {
        $this->postJson('/api/admin/employees/accounts', [
            'firstName' => 'Sara',
            'lastName' => 'Idrisi',
            'email' => 'sara@staffmanager.com',
        ])->assertUnauthorized();

        $employee = User::query()->create([
            'name' => 'Employee',
            'email' => 'emp@staffmanager.com',
            'password' => 'Employee@1234',
            'role' => 'user',
            'must_change_password' => false,
        ]);

        Sanctum::actingAs($employee);
        $this->postJson('/api/admin/employees/accounts', [
            'firstName' => 'Sara',
            'lastName' => 'Idrisi',
            'email' => 'sara@staffmanager.com',
        ])->assertForbidden();
    }

    // Vérifie que les adresses en double et les données invalides sont refusées.
    public function test_duplicate_email_and_invalid_input_are_rejected(): void
    {
        $admin = User::query()->create([
            'name' => 'Admin',
            'email' => 'admin@staffmanager.com',
            'password' => 'Admin@1234',
            'role' => 'admin',
        ]);

        User::query()->create([
            'name' => 'Existing User',
            'email' => 'existing@staffmanager.com',
            'password' => 'Existing@1234',
            'role' => 'user',
        ]);

        Sanctum::actingAs($admin);

        $this->postJson('/api/admin/employees/accounts', [
            'firstName' => 'Existing',
            'lastName' => 'User',
            'email' => 'EXISTING@staffmanager.com',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);

        $this->postJson('/api/admin/employees/accounts', [
            'firstName' => '',
            'lastName' => '',
            'email' => 'not-an-email',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['firstName', 'lastName', 'email']);
    }

    // Vérifie que le premier accès impose un nouveau mot de passe avant d'ouvrir les routes protégées.
    public function test_first_login_enforces_password_change_on_backend_and_unlocks_access(): void
    {
        User::query()->create([
            'name' => 'Admin',
            'email' => 'admin@staffmanager.com',
            'password' => 'Admin@1234',
            'role' => 'admin',
        ]);

        // Log in as Admin via real Sanctum SPA session flow.
        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->postJson('/api/login', [
                'email' => 'admin@staffmanager.com',
                'password' => 'Admin@1234',
            ])->assertOk();

        $createRes = $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->postJson('/api/admin/employees/accounts', [
                'firstName' => 'Lina',
                'lastName' => 'Mansour',
                'email' => 'lina@staffmanager.com',
            ])->assertCreated();

        $tempPassword = $createRes->json('data.temporaryPassword');
        $userId = $createRes->json('data.authUserId');

        // Log out admin, then log in as the new employee with the temporary password.
        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->postJson('/api/logout')
            ->assertOk();
        $this->app['auth']->forgetGuards();

        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->postJson('/api/login', [
                'email' => 'lina@staffmanager.com',
                'password' => $tempPassword,
            ])
            ->assertOk()
            ->assertJsonPath('user.id', $userId)
            ->assertJsonPath('user.role', 'user')
            ->assertJsonPath('user.must_change_password', true);

        // Protected normal routes must block until password is changed.
        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->getJson('/api/user')
            ->assertForbidden()
            ->assertJsonPath('code', 'PASSWORD_CHANGE_REQUIRED')
            ->assertJsonPath('must_change_password', true);

        // Wrong current password must fail validation.
        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->postJson('/api/change-password', [
                'current_password' => 'WrongTemp123!',
                'password' => 'NewSecurePass123!',
                'password_confirmation' => 'NewSecurePass123!',
            ])->assertUnprocessable()->assertJsonValidationErrors(['current_password']);

        // Reusing temporary password must be rejected.
        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->postJson('/api/change-password', [
                'current_password' => $tempPassword,
                'password' => $tempPassword,
                'password_confirmation' => $tempPassword,
            ])->assertUnprocessable()->assertJsonValidationErrors(['password']);

        // Valid password change updates hash and clears must_change_password.
        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->postJson('/api/change-password', [
                'current_password' => $tempPassword,
                'password' => 'NewSecurePass123!',
                'password_confirmation' => 'NewSecurePass123!',
            ])
            ->assertOk()
            ->assertJsonPath('user.must_change_password', false);

        // Now /api/user succeeds and never exposes password.
        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('id', $userId)
            ->assertJsonPath('must_change_password', false)
            ->assertJsonMissingPath('password');

        // Old temporary password can no longer log in; new password works.
        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->postJson('/api/logout')
            ->assertOk();
        $this->app['auth']->forgetGuards();

        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->postJson('/api/login', [
                'email' => 'lina@staffmanager.com',
                'password' => $tempPassword,
            ])->assertUnauthorized();

        $this->withHeader('Origin', 'http://127.0.0.1:5501')
            ->postJson('/api/login', [
                'email' => 'lina@staffmanager.com',
                'password' => 'NewSecurePass123!',
            ])
            ->assertOk()
            ->assertJsonPath('user.must_change_password', false);
    }
}
