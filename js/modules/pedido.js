import { formatarKwanza, formatarPrecoProduto, temNomeRepetido } from '../data/produtos.js';
import { linkProduto } from './search.js';

const SITE = 'https://manrenas.github.io/sonhos-da-tarde/';

// Um "pedido" é uma lista de { produto, quantidade }.
export function precoComPrefixo(valor, aPartirDe) {
    return `${aPartirDe ? 'a partir de ' : ''}${formatarKwanza(valor)}`;
}

export function textoSubtotal({ produto, quantidade }) {
    return precoComPrefixo(produto.preco * quantidade, produto.aPartirDe);
}

// Basta um produto "a partir de" para o total também o ser.
export function textoTotal(pedido) {
    const valor = pedido.reduce((soma, { produto, quantidade }) => soma + produto.preco * quantidade, 0);
    return precoComPrefixo(valor, pedido.some(({ produto }) => produto.aPartirDe));
}

// Produtos com o mesmo nome levam o link, para se saber qual é.
function linkSeRepetido(produto) {
    return temNomeRepetido(produto)
        ? `\n   ${new URL(linkProduto(produto), globalThis.location?.href ?? SITE)}`
        : '';
}

export function mensagemPedido(pedido) {
    const linhas = pedido.map(({ produto, quantidade }) => {
        const unidade = produto.unidade ? ` (${produto.unidade}${quantidade > 1 ? ' cada' : ''})` : '';
        return `• ${quantidade} x ${produto.nome}${unidade}: ${textoSubtotal({ produto, quantidade })}${linkSeRepetido(produto)}`;
    });

    return `Olá! Quero fazer este pedido:\n\n${linhas.join('\n')}\n\n*Total: ${textoTotal(pedido)}*`;
}

export function mensagemProduto(produto) {
    return `Olá! Quero pedir este produto:\n\n• ${produto.nome}: ${formatarPrecoProduto(produto)}${linkSeRepetido(produto)}`;
}
