import { produtosVisiveis } from './validar.js';

const MAXIMO_DESTAQUES = 6;
let produtos = [];

async function lerJson(ficheiro) {
  const resposta = await fetch(`data/${ficheiro}`);

  if (!resposta.ok) {
    throw new Error(`${ficheiro}: ${resposta.status}`);
  }

  return resposta.json();
}

// Os sinónimos são um extra: se falharem ou demorarem, a pesquisa funciona sem eles.
export async function carregarDados() {
  const sinonimos = lerJson('sinonimos.json').then((dados) => dados ?? {}, () => ({}));
  const lista = await lerJson('produtos.json');

  if (!definirProdutos(lista).length) {
    throw new Error('produtos.json: sem produtos');
  }

  return { produtos, sinonimos: await Promise.race([sinonimos, new Promise((resolve) => { setTimeout(resolve, 1000, {}); })]) };
}

export function definirProdutos(lista) {
  produtos = produtosVisiveis(lista);
  return produtos;
}

export function temNomeRepetido({ nome }) {
  return produtos.filter((produto) => produto.nome === nome).length > 1;
}

export function produtoPorId(id) {
  return produtos.find((produto) => produto.id === id) || null;
}

// Os do Início, pela ordem do painel. Também os usa scripts/juntar-site.mjs, para os cartões provisórios.
export function produtosEmDestaque() {
  const destaques = produtos.filter((produto) => produto.destaque);
  return destaques.length ? destaques.slice(0, MAXIMO_DESTAQUES) : produtos.slice(0, 3);
}

export function formatarKwanza(valor) {
  return `${Number(valor || 0).toLocaleString('de-DE')} Kz`;
}

export function formatarPrecoProduto(produto) {
  const preco = `${produto?.aPartirDe ? 'a partir de ' : ''}${formatarKwanza(produto?.preco || 0)}`;
  return produto?.unidade ? `${preco}/${produto.unidade}` : preco;
}
