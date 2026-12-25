import { formatarPrecoProduto, produtoPorId } from '../data/produtos.js';
import { CART_UPDATED_EVENT, clearCart, readCart, removeCartItem, setCartItemQuantity, writeCart } from './cart.js';
import { escapeHtml } from './html.js';
import { mensagemPedido, textoSubtotal, textoTotal } from './pedido.js';
import { linkWhatsApp } from './whatsapp.js';

// Mantém "30.000 Kz" na mesma linha.
const precoHtml = (texto) => escapeHtml(texto).replace(/ Kz/g, '&nbsp;Kz');

function itemHtml({ produto, quantidade }) {
    const id = escapeHtml(produto.id);
    const nome = escapeHtml(produto.nome);

    return `
        <div class="lista-item">
            <div>
                <strong>${nome}</strong>
                <p>${precoHtml(formatarPrecoProduto(produto))}</p>
            </div>
            <div class="lista-item-acoes">
                <span>${precoHtml(textoSubtotal({ produto, quantidade }))}</span>
                <div class="quantity-control" role="group" aria-label="Quantidade de ${nome}">
                    <button type="button" data-acao="menos" data-id="${id}" aria-label="Diminuir quantidade">-</button>
                    <input type="number" min="1" max="999" inputmode="numeric" value="${quantidade}" data-acao="quantidade" data-id="${id}" aria-label="Quantidade">
                    <button type="button" data-acao="mais" data-id="${id}" aria-label="Aumentar quantidade">+</button>
                </div>
                <button class="remove-cart-item" type="button" data-acao="remover" data-id="${id}" aria-label="Remover ${nome}">Remover</button>
            </div>
        </div>
    `;
}

export function iniciarLista() {
    const itens = document.querySelector('#lista-itens');
    const resumo = document.querySelector('#lista-resumo');

    if (!itens || !resumo) {
        return;
    }

    const vazia = document.querySelector('#lista-vazia');
    const total = document.querySelector('#lista-total');
    const enviar = document.querySelector('#lista-enviar');

    const mostrar = () => {
        const pedido = readCart()
            .map(({ id, quantity }) => ({ produto: produtoPorId(id), quantidade: quantity }))
            .filter(({ produto }) => produto);
        const { acao, id } = itens.contains(document.activeElement) ? document.activeElement.dataset : {};

        resumo.hidden = !pedido.length;
        resumo.classList.remove('a-carregar');
        vazia.hidden = pedido.length > 0;

        itens.innerHTML = pedido.map(itemHtml).join('');
        total.textContent = textoTotal(pedido);
        enviar.href = linkWhatsApp(mensagemPedido(pedido));

        // A lista foi redesenhada: devolve o foco a quem usa o teclado.
        if (acao) {
            itens.querySelector(`[data-acao="${acao}"][data-id="${CSS.escape(id)}"]`)?.focus();
        }
    };

    itens.addEventListener('click', (event) => {
        const { acao, id } = event.target.closest('button[data-acao]')?.dataset ?? {};
        const atual = readCart().find((item) => item.id === id)?.quantity ?? 0;

        if (acao === 'remover') {
            removeCartItem(id);
        } else if (acao === 'mais' || acao === 'menos') {
            setCartItemQuantity(id, atual + (acao === 'mais' ? 1 : -1));
        }
    });

    itens.addEventListener('change', (event) => {
        const { acao, id } = event.target.dataset;

        if (acao !== 'quantidade') {
            return;
        }

        // Campo vazio ou inválido: fica a quantidade que estava.
        if (Number(event.target.value) >= 1) {
            setCartItemQuantity(id, event.target.value);
        } else {
            mostrar();
        }
    });

    document.querySelector('#lista-limpar').addEventListener('click', clearCart);

    // Produtos que já não existem saem da lista.
    const guardados = readCart();
    const existentes = guardados.filter(({ id }) => produtoPorId(id));
    if (existentes.length < guardados.length) {
        writeCart(existentes);
    }

    window.addEventListener(CART_UPDATED_EVENT, mostrar);
    mostrar();
}
