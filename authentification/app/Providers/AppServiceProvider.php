<?php

namespace App\Providers;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    // Configure le lien et le message des courriels de réinitialisation.
    public function boot(): void
    {
        // Construit le lien de réinitialisation avec le jeton et l'adresse du compte.
        $makeResetUrl = static function (object $notifiable, string $token): string {
            return rtrim((string) config('app.frontend_url'), '/')
                .'/reset-password.html?'
                .http_build_query([
                    'token' => $token,
                    'email' => $notifiable->getEmailForPasswordReset(),
                ], '', '&', PHP_QUERY_RFC3986);
        };

        ResetPassword::createUrlUsing($makeResetUrl);
        // Rédige le courriel de réinitialisation avec le lien personnalisé.
        ResetPassword::toMailUsing(static function (object $notifiable, string $token) use ($makeResetUrl): MailMessage {
            return (new MailMessage)
                ->subject('Réinitialisation de votre mot de passe')
                ->line('Pour réinitialiser votre mot de passe, cliquez sur le bouton ci-dessous.')
                ->action('Réinitialiser le mot de passe', $makeResetUrl($notifiable, $token))
                ->line("Ce lien expire dans 60 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.");
        });
    }
}
