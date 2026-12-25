export function iniciarMenu() {
    const nav = document.querySelector(".nav");
    const toggle = document.querySelector(".menu-toggle");

    if (!nav || !toggle) {
        return;
    }

    const links = Array.from(nav.querySelectorAll("a"));
    const telemovel = window.matchMedia("(max-width: 760px)");
    const aberto = () => nav.classList.contains("is-open");

    function mostrar(abrir) {
        nav.classList.toggle("is-open", abrir);
        document.documentElement.classList.toggle("menu-aberto", abrir);
        toggle.setAttribute("aria-expanded", String(abrir));
        toggle.setAttribute("aria-label", abrir ? "Fechar menu" : "Abrir menu");
        links.forEach((link) => link.classList.remove("escolhida"));
    }

    toggle.addEventListener("click", () => mostrar(!aberto()));

    // A opção escolhida fica marcada e o menu aberto até a página nova aparecer.
    // O WhatsApp e os links abertos noutro separador não mudam a página: aí, fecha.
    links.forEach((link) => link.addEventListener("click", ({ ctrlKey, metaKey, shiftKey }) => {
        if (link.target === "_blank" || ctrlKey || metaKey || shiftKey) {
            mostrar(false);
        } else if (aberto()) {
            links.forEach((outro) => outro.classList.toggle("escolhida", outro === link));
        }
    }));

    // Tocar fora fecha, incluindo no botão da pesquisa. A pesquisa faz o mesmo ao abrir o menu.
    document.addEventListener("click", ({ target }) => {
        if (aberto() && !nav.contains(target) && !toggle.contains(target)) {
            mostrar(false);
        }
    });

    document.addEventListener("keydown", (event) => {
        if (!aberto()) {
            return;
        }

        if (event.key === "Escape") {
            mostrar(false);
            toggle.focus();
        } else if (event.key === "Tab") {
            // O foco anda em círculo entre o botão e as opções.
            const paragens = [toggle, ...links];
            const passo = event.shiftKey ? -1 : 1;
            const atual = paragens.indexOf(document.activeElement);
            event.preventDefault();
            paragens[(Math.max(atual, 0) + passo + paragens.length) % paragens.length].focus();
        }
    });

    // Ao rodar o telemóvel ou alargar a janela, a página não pode ficar bloqueada.
    telemovel.addEventListener("change", () => mostrar(false));
    // Ao voltar atrás, a página aparece com o menu fechado.
    window.addEventListener("pagehide", () => mostrar(false));
}
