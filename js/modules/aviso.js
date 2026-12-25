const TEXTOS = {
    demora: "Os produtos estão a demorar a chegar. A ligação pode estar lenta.",
    erro: "Não foi possível carregar os produtos. Verifique a ligação à internet."
};

// Aviso no lugar dos produtos (Início, Produtos e Lista), com "Tentar de novo".
// Devolve a função que o mostra; "" esconde-o e volta aos cartões provisórios.
export function iniciarAviso(tentar) {
    const alvo = document.querySelector("[data-catalogo-resultados], [data-featured-products], #lista-itens");

    if (!alvo) {
        return null;
    }

    const caixa = document.createElement("div");
    caixa.className = "aviso";
    caixa.setAttribute("role", "alert");
    caixa.hidden = true;
    caixa.innerHTML = `
        <p></p>
        <div class="aviso-acoes">
            <button class="btn btn-primary" type="button">Tentar de novo</button>
            <a class="btn btn-outline-dark" href="https://wa.me/244926907474" target="_blank" rel="noopener">Falar no WhatsApp</a>
        </div>
    `;
    caixa.querySelector("button").addEventListener("click", tentar);
    alvo.before(caixa);

    return (estado) => {
        // Com a lista vazia não há nada à espera de produtos.
        if (alvo.id === "lista-itens" && !alvo.children.length) {
            return;
        }

        caixa.querySelector("p").textContent = TEXTOS[estado] ?? "";
        caixa.hidden = !estado;
        alvo.hidden = Boolean(estado);
        document.querySelector("[data-catalogo-contador]")?.toggleAttribute("hidden", Boolean(estado));
    };
}
