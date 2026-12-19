<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    // Crée les comptes administrateur et utilisateur de test.
    public function run(): void
    {
        User::query()->updateOrCreate(
            ['email' => 'admin@staffmanager.com'],
            [
                'name' => 'Administrateur',
                'password' => 'Admin@1234',
                'role' => 'admin',
            ],
        );

        User::query()->updateOrCreate(
            ['email' => 'user@staffmanager.com'],
            [
                'name' => 'Utilisateur',
                'password' => 'User@1234',
                'role' => 'user',
            ],
        );
    }
}
