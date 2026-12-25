// O tema inicial é aplicado por js/inicio.js; aqui trata-se só do botão.
export function iniciarDarkMode() {
    const toggle = document.querySelector('[data-theme-toggle]');

    if (!toggle) {
        return;
    }

    const raiz = document.documentElement;

    const atualizarBotao = () => {
        const isDark = raiz.classList.contains('dark-mode');
        toggle.setAttribute('aria-pressed', String(isDark));
    };

    atualizarBotao();
    new MutationObserver(atualizarBotao).observe(raiz, { attributeFilter: ['class'] });

    // O tema mudou noutro separador, ou noutra página antes de voltar atrás.
    window.addEventListener('storage', ({ key }) => {
        if (key === 'sonhos-theme' || key === null) {
            window.sonhos.aplicarTema();
        }
    });
    window.addEventListener('pageshow', ({ persisted }) => {
        if (persisted) {
            window.sonhos.aplicarTema();
        }
    });

    toggle.addEventListener('click', () => {
        const isDark = raiz.classList.toggle('dark-mode');

        try {
            localStorage.setItem('sonhos-theme', isDark ? 'dark' : 'light');
        } catch {
            // A escolha vale só para esta página.
        }
    });
}
