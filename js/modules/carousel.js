const INTERVALO = 4000;
const DESLIZE_MINIMO = 40;

export function iniciarCarousel() {
    const carousel = document.querySelector(".hero-carousel");
    const slides = Array.from(document.querySelectorAll(".hero-carousel .slide"));

    if (!carousel || !slides.length) {
        return;
    }

    const menosMovimento = window.matchMedia("(prefers-reduced-motion: reduce)");
    let index = 0;
    let intervalo;
    let comRato = false;
    let toque = null;

    function mostrarSlide(numero) {
        index = (numero + slides.length) % slides.length;
        slides.forEach((slide, slideIndex) => {
            slide.classList.toggle("active", slideIndex === index);
        });
    }

    // Não muda sozinho com o rato em cima, com o dedo a deslizar, a navegar
    // com o teclado ou com "reduzir movimento" ativo no sistema.
    function reiniciarAutoPlay() {
        clearInterval(intervalo);

        if (menosMovimento.matches || comRato || toque || carousel.querySelector(":focus-visible")) {
            return;
        }

        intervalo = window.setInterval(() => {
            // Sozinho, só passa para uma fotografia que já chegou.
            if (slides[(index + 1) % slides.length].querySelector("img")?.complete !== false) {
                mostrarSlide(index + 1);
            }
        }, INTERVALO);
    }

    function mudar(passo) {
        mostrarSlide(index + passo);
        reiniciarAutoPlay();
    }

    carousel.querySelector(".next")?.addEventListener("click", () => mudar(1));
    carousel.querySelector(".prev")?.addEventListener("click", () => mudar(-1));

    carousel.addEventListener("pointerenter", ({ pointerType }) => {
        comRato = pointerType === "mouse";
        reiniciarAutoPlay();
    });
    carousel.addEventListener("pointerleave", () => {
        comRato = false;
        reiniciarAutoPlay();
    });

    carousel.addEventListener("focusin", reiniciarAutoPlay);
    // No focusout, o foco ainda não passou para o elemento seguinte.
    carousel.addEventListener("focusout", () => window.setTimeout(reiniciarAutoPlay));
    menosMovimento.addEventListener("change", reiniciarAutoPlay);

    // Deslizar com o dedo. Um movimento vertical continua a ser scroll da página
    // (touch-action no CSS) e chega aqui como pointercancel.
    carousel.addEventListener("pointerdown", ({ pointerType, isPrimary, clientX, clientY }) => {
        if (pointerType !== "mouse") {
            toque = isPrimary ? { x: clientX, y: clientY } : null;
            reiniciarAutoPlay();
        }
    });
    carousel.addEventListener("pointerup", ({ isPrimary, clientX, clientY }) => {
        if (!toque || !isPrimary) {
            return;
        }

        const x = clientX - toque.x;
        const y = clientY - toque.y;
        toque = null;

        if (Math.abs(x) >= DESLIZE_MINIMO && Math.abs(x) > Math.abs(y)) {
            mudar(x < 0 ? 1 : -1);
        } else {
            reiniciarAutoPlay();
        }
    });
    carousel.addEventListener("pointercancel", () => {
        toque = null;
        reiniciarAutoPlay();
    });

    mostrarSlide(0);
    reiniciarAutoPlay();
}
