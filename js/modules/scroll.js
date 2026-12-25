// Só nos toques: no CSS, também fazia deslizar a página ao recarregar ou ao voltar atrás.
export function deslize() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
}

export function iniciarScrollSuave() {
    document.querySelectorAll('a[href^="#"]').forEach((link) => {
        link.addEventListener("click", (event) => {
            const targetId = link.getAttribute("href");
            const target = document.querySelector(targetId);

            if (target) {
                event.preventDefault();
                target.scrollIntoView({ behavior: deslize(), block: "start" });
            }
        });
    });
}