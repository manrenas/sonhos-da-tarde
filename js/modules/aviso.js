const TEXTOS = {
    demora: "Os produtos estão a demorar a chegar. A ligação pode estar lenta.",
    erro: "Não foi possível carregar os produtos. Verifique a ligação à internet."
};

// Aviso por cima dos provisórios (Início, Produtos e Lista), com "Tentar de novo". Não muda a altura da página.
// Devolve a função que o mostra; "" esconde-o.
export function iniciarAviso(tentar) {
    const caixa = document.querySelector("[data-aviso]");

    if (!caixa) {
        return null;
    }

    const lista = document.querySelector("#lista-itens");
    const contador = document.querySelector("[data-catalogo-contador]");
    caixa.querySelector("button").addEventListener("click", () => tentar(true));

    return (estado) => {
        // Com a lista vazia não há nada à espera de produtos.
        if (lista && !lista.children.length) {
            return;
        }

        const comFoco = caixa.contains(document.activeElement);
        caixa.hidden = !estado;

        if (estado) {
            caixa.querySelector("p").textContent = TEXTOS[estado];
        }

        if (contador) {
            contador.textContent = estado ? "Os produtos ainda não chegaram." : "A carregar os produtos…";
        }

        // O botão desapareceu com o foco: quem usa o teclado continua no mesmo sítio.
        if (comFoco && !estado) {
            caixa.parentElement.tabIndex = -1;
            caixa.parentElement.focus({ preventScroll: true });
        }
    };
}
