// O tema inicial é aplicado por js/tema.js; aqui trata-se só do botão.
export function iniciarDarkMode() {
    const toggle = document.querySelector('[data-theme-toggle]');

    if (!toggle) {
        return;
    }

    const raiz = document.documentElement;

    const atualizarBotao = () => {
        const isDark = raiz.classList.contains('dark-mode');
        toggle.setAttribute('aria-pressed', String(isDark));
        toggle.textContent = isDark ? '☀️' : '🌙';
    };

    atualizarBotao();

    toggle.addEventListener('click', () => {
        const isDark = raiz.classList.toggle('dark-mode');
        atualizarBotao();

        try {
            localStorage.setItem('sonhos-theme', isDark ? 'dark' : 'light');
        } catch {
            // A escolha vale só para esta página.
        }
    });
}
