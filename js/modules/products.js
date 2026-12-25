import {
    formatarPrecoProduto,
    produtoPorId,
    produtosEmDestaque
} from '../data/produtos.js';
import { addCartItem } from './cart.js';
import { escapeHtml } from './html.js';
import { mensagemProduto } from './pedido.js';
import { linkWhatsApp } from './whatsapp.js';

const ADICIONAR = 'Adicionar à lista';
// O navegador bloqueia o armazenamento: o botão do WhatsApp, logo abaixo, funciona.
const BLOQUEADO = 'Lista bloqueada no navegador';
const esperas = new WeakMap();

export function productCard(produto, { catalogo = false } = {}) {
    const classes = [
        'produto-card',
        catalogo ? 'catalogo-card' : '',
        produto.etiqueta ? 'destaque' : ''
    ].filter(Boolean).join(' ');

    const etiqueta = produto.etiqueta
        ? `<span class="produto-etiqueta">${escapeHtml(produto.etiqueta)}</span>`
        : '';

    return `
        <article class="${classes}" data-product-id="${escapeHtml(produto.id)}"${catalogo ? ` id="produto-${escapeHtml(produto.id)}" tabindex="-1"` : ''}>
            <img src="${escapeHtml(produto.imagem)}" alt="${escapeHtml(produto.alt || produto.nome)}" width="420" height="300" loading="lazy" decoding="async">
            <div class="produto-info">
                ${etiqueta}
                <h3>${escapeHtml(produto.nome)}</h3>
                <p>${escapeHtml(produto.descricao)}</p>
                <span class="produto-preco">${escapeHtml(formatarPrecoProduto(produto))}</span>
                <div class="produto-acoes">
                    <button class="btn btn-primary" type="button" data-add-cart="${escapeHtml(produto.id)}">${ADICIONAR}</button>
                    <a class="btn btn-outline-dark" href="${escapeHtml(linkWhatsApp(mensagemProduto(produto)))}" target="_blank" rel="noopener" aria-label="Pedir no WhatsApp: ${escapeHtml(produto.nome)}">Pedir no WhatsApp</a>
                </div>
            </div>
        </article>
    `;
}

function renderFeaturedProducts() {
    const containers = document.querySelectorAll('[data-featured-products]');

    containers.forEach((container) => {
        const requestedIds = container.dataset.featuredProducts
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean);
        const featuredProducts = produtosEmDestaque();
        const products = requestedIds.length
            ? requestedIds.map(produtoPorId).filter(Boolean)
            : featuredProducts;

        container.innerHTML = products.map((produto) => productCard(produto)).join('');
    });
}

function bindCartActions() {
    document.addEventListener('click', (event) => {
        const button = event.target.closest('[data-add-cart]');

        if (!button) {
            return;
        }

        const productId = button.dataset.addCart;

        if (!productId) {
            return;
        }

        const guardado = addCartItem(productId);
        button.textContent = guardado ? 'Adicionado' : BLOQUEADO;

        clearTimeout(esperas.get(button));
        esperas.set(button, setTimeout(() => {
            button.textContent = ADICIONAR;
        }, guardado ? 1000 : 4000));
    });
}

export function iniciarProdutos() {
    renderFeaturedProducts();
    bindCartActions();
}
