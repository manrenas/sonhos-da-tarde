import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { definirProdutos, formatarPrecoProduto, produtoPorId } from '../js/data/produtos.js';
import { mensagemPedido, mensagemProduto, textoTotal } from '../js/modules/pedido.js';
import { productCard } from '../js/modules/products.js';
import { linkWhatsApp } from '../js/modules/whatsapp.js';

const produtos = JSON.parse(fs.readFileSync(new URL('./dados/produtos.json', import.meta.url), 'utf8'));
definirProdutos(produtos);
const pedido = (itens) => Object.entries(itens).map(([id, quantidade]) => ({ produto: produtoPorId(id), quantidade }));
const recebida = (mensagem) => new URL(linkWhatsApp(mensagem)).searchParams.get('text');

test('vários produtos, acentos e quantidades numa só mensagem', () => {
    const mensagem = mensagemPedido(pedido({ 'bolo-coco': 2, rissois: 3, 'charutos-acucar': 1, 'pao-frances': 10 }));

    assert.equal(mensagem, [
        'Olá! Quero fazer este pedido:',
        '',
        '• 2 x Bolo de Coco: 50.000 Kz',
        '• 3 x Rissóis (12 Unidades cada): 36.000 Kz',
        '• 1 x Charutos de Açúcar (12 Unidades): 5.000 Kz',
        '• 10 x Francês (20 Unidades cada): 20.000 Kz',
        '',
        '*Total: 111.000 Kz*'
    ].join('\n'));
    assert.equal(recebida(mensagem), mensagem);
});

test('"a partir de" só no Bolo de Aniversário e no Bolo Premium, e passa para o total', () => {
    assert.deepEqual(produtos.filter((produto) => produto.aPartirDe).map(({ id }) => id).sort(), ['bolo-aniversario', 'bolo-premium']);
    assert.equal(formatarPrecoProduto(produtoPorId('bolo-premium')), 'a partir de 30.000 Kz');
    assert.equal(textoTotal(pedido({ 'bolo-coco': 1 })), '25.000 Kz');
    assert.equal(textoTotal(pedido({ 'bolo-coco': 1, 'bolo-aniversario': 2 })), 'a partir de 85.000 Kz');

    const mensagem = mensagemPedido(pedido({ 'bolo-coco': 1, 'bolo-aniversario': 2 }));
    assert.match(mensagem, /• 2 x Bolo de Aniversário: a partir de 60\.000 Kz/);
    assert.match(mensagem, /\*Total: a partir de 85\.000 Kz\*$/);
});

test('produtos com o mesmo nome levam o link que os distingue', () => {
    const mensagem = mensagemPedido(pedido({ 'bolo-chocolate-1': 1, 'bolo-chocolate-3': 1, 'bolo-coco': 1 }));
    assert.match(mensagem, /produtos\.html#produto-bolo-chocolate-1\n/);
    assert.match(mensagem, /produtos\.html#produto-bolo-chocolate-3\n/);
    assert.equal(mensagem.match(/https:/g).length, 2);
    assert.equal(recebida(mensagem), mensagem);
});

test('"Pedir no WhatsApp" envia só esse produto', () => {
    assert.equal(mensagemProduto(produtoPorId('rissois')), 'Olá! Quero pedir este produto:\n\n• Rissóis: 12.000 Kz/12 Unidades');

    for (const produto of produtos) {
        const href = productCard(produto).match(/href="([^"]+)"/)[1].replace(/&#039;/g, "'").replace(/&amp;/g, '&');
        assert.equal(new URL(href).searchParams.get('text'), mensagemProduto(produto));
    }
});

test('caracteres especiais e listas grandes chegam inteiros', () => {
    const produto = { id: 'x', nome: 'Pão & "Queijo" 100% #1 + chá?', preco: 1500 };
    const mensagem = mensagemPedido([{ produto, quantidade: 2 }]);
    assert.equal(recebida(mensagem), mensagem);

    const tudo = mensagemPedido(produtos.map((item) => ({ produto: item, quantidade: 999 })));
    assert.equal(recebida(tudo), tudo);
    assert.equal(tudo.match(/^• /gm).length, produtos.length);
    console.log('link com todos os produtos:', linkWhatsApp(tudo).length, 'caracteres');
});
