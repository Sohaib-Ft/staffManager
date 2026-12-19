// Synchronous pre-paint Tailwind & theme bootstrap to prevent dark-mode flicker.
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
    } catch (_e) {
        // Ignore corrupted settings during early boot; storage layer recovers safely.
    }

    if (window.tailwind) {
        window.tailwind.config = {
            darkMode: 'class',
            theme: {
                extend: {
                    fontFamily: {
                        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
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
