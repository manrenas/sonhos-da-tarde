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
        <div class="lista-item" data-id="${id}">
            <div>
                <strong>${nome}</strong>
                <p>${precoHtml(formatarPrecoProduto(produto))}</p>
            </div>
            <div class="lista-item-acoes">
                <span data-subtotal>${precoHtml(textoSubtotal({ produto, quantidade }))}</span>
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

    const bloqueada = document.querySelector('#lista-bloqueada');

    const mostrar = () => {
        const pedido = readCart()
            .map(({ id, quantity }) => ({ produto: produtoPorId(id), quantidade: quantity }))
            .filter(({ produto }) => produto);
        const linhas = [...itens.querySelectorAll('.lista-item[data-id]')];
        const mesmos = linhas.length === pedido.length && linhas.every((linha, i) => linha.dataset.id === pedido[i].produto.id);
        const comFoco = itens.contains(document.activeElement);

        resumo.hidden = !pedido.length;
        resumo.classList.remove('a-carregar');
        vazia.hidden = pedido.length > 0;

        if (mesmos) {
            // Só mudaram quantidades: trocar a linha inteira perdia o toque seguinte e o foco.
            linhas.forEach((linha, i) => {
                linha.querySelector('[data-subtotal]').innerHTML = precoHtml(textoSubtotal(pedido[i]));
                linha.querySelector('input').value = pedido[i].quantidade;
            });
        } else {
            itens.innerHTML = pedido.map(itemHtml).join('');
        }

        if (pedido.length) {
            total.textContent = textoTotal(pedido);
            enviar.href = linkWhatsApp(mensagemPedido(pedido));
        }

        // O produto removido tinha o foco: passa para o seguinte.
        if (comFoco && !itens.contains(document.activeElement)) {
            (itens.querySelector('.remove-cart-item') ?? vazia.querySelector('a')).focus({ preventScroll: true });
        }
    };

    // Se o navegador não deixar guardar, volta a mostrar o que está guardado e avisa.
    const guardar = (guardado) => {
        bloqueada.hidden = guardado;
        if (!guardado) {
            mostrar();
        }
    };

    itens.addEventListener('click', (event) => {
        const { acao, id } = event.target.closest('button[data-acao]')?.dataset ?? {};
        const atual = readCart().find((item) => item.id === id)?.quantity ?? 0;

        if (acao === 'remover') {
            guardar(removeCartItem(id));
        } else if (acao === 'mais' || acao === 'menos') {
            guardar(setCartItemQuantity(id, atual + (acao === 'mais' ? 1 : -1)));
        }
    });

    itens.addEventListener('change', (event) => {
        const { acao, id } = event.target.dataset;

        if (acao !== 'quantidade') {
            return;
        }

        // Campo vazio ou inválido: fica a quantidade que estava.
        if (Number(event.target.value) >= 1) {
            guardar(setCartItemQuantity(id, event.target.value));
        } else {
            mostrar();
        }
    });

    document.querySelector('#lista-limpar').addEventListener('click', () => guardar(clearCart()));

    // Produtos que já não existem saem da lista.
    const guardados = readCart();
    const existentes = guardados.filter(({ id }) => produtoPorId(id));
    if (existentes.length < guardados.length) {
        writeCart(existentes);
    }

    window.addEventListener(CART_UPDATED_EVENT, mostrar);
    mostrar();
}
