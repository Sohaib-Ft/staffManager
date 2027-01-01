<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Ajoute l'indicateur de changement obligatoire du mot de passe.
    public function up(): void
    {
        // Ajoute l'indicateur à la table des utilisateurs.
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('must_change_password')->default(false)->after('role');
        });
    }

    // Retire l'indicateur ajouté par cette migration.
    public function down(): void
    {
        // Supprime la colonne de changement obligatoire du mot de passe.
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('must_change_password');
        });
    }
};
