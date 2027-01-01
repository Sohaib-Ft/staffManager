<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Crée la table qui stocke les jetons d'accès personnels.
    public function up(): void
    {
        // Définit les colonnes et relations des jetons Sanctum.
        Schema::create('personal_access_tokens', function (Blueprint $table) {
            $table->id();
            $table->morphs('tokenable');
            $table->text('name');
            $table->string('token', 64)->unique();
            $table->text('abilities')->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();
        });
    }

    // Supprime la table des jetons d'accès personnels.
    public function down(): void
    {
        Schema::dropIfExists('personal_access_tokens');
    }
};
