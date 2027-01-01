// Applique le thème, la langue et la configuration Tailwind avant le premier affichage de la page.
// Synchronous pre-paint Tailwind, theme & language/RTL bootstrap to prevent flicker.
(function () {
    try {
        var raw = localStorage.getItem('ems_settings');
        var theme = 'light';
        if (raw) {
            var parsed = JSON.parse(raw);
            if (parsed && (parsed.theme === 'dark' || parsed.theme === 'light')) {
                theme = parsed.theme;
            }
        } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            theme = 'dark';
        }
        document.documentElement.classList.toggle('dark', theme === 'dark');

        var storedLang = localStorage.getItem('ems_language');
        var lang = (storedLang === 'en' || storedLang === 'fr' || storedLang === 'ar') ? storedLang : 'en';
        document.documentElement.lang = lang;
        document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    } catch (_e) {
        // Ignore corrupted storage during early boot; storage layer recovers safely.
    }

    if (window.tailwind) {
        window.tailwind.config = {
            darkMode: 'class',
            theme: {
                extend: {
                    fontFamily: {
                        sans: ['Inter', 'Cairo', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
                    },
                    colors: {
                        brand: {
                            50: '#eff6ff',
                            100: '#dbeafe',
                            500: '#3b82f6',
                            600: '#2563eb',
                            700: '#1d4ed8',
                        },
                    },
                },
            },
        };
    }
})();
