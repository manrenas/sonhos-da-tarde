import { iniciarCarousel } from "./modules/carousel.js";
import { iniciarFAQ } from "./modules/faq.js";
import { iniciarMenu } from "./modules/menu-mobile.js";
import { iniciarScrollSuave } from "./modules/scroll.js";
import { iniciarDarkMode } from "./modules/darkMode.js";
import { iniciarCart } from "./modules/cart.js";
import { iniciarProdutos } from "./modules/products.js";
import { iniciarLista } from "./modules/lista.js";
import { iniciarFlutuantes } from "./modules/flutuantes.js";
import { iniciarGaleria } from "./modules/gallery.js";
import { iniciarScrollTop } from "./modules/scrollTop.js";
import { criarPesquisa, iniciarPesquisa } from "./modules/search.js";
import { iniciarCatalogo } from "./modules/catalogo.js";
import { iniciarAviso } from "./modules/aviso.js";
import { carregarDados } from "./data/produtos.js";

const DEMORA = 8000;

// Tudo o que não precisa dos produtos funciona já.
iniciarCarousel();
iniciarFAQ();
iniciarMenu();
iniciarScrollSuave();
iniciarDarkMode();
iniciarCart();
iniciarGaleria();
iniciarScrollTop();
iniciarFlutuantes();

const aviso = iniciarAviso(carregar);
const lupa = iniciarPesquisa(carregar);
let tentativa = 0;
let aCaminho = false;
let pronto = false;

// Só "Tentar de novo" insiste com um pedido ainda a caminho: pode ter ficado encravado.
async function carregar(insistir = false) {
    if (pronto || (aCaminho && !insistir)) {
        return;
    }

    aCaminho = true;
    tentativa += 1;
    const esta = tentativa;
    const falhou = (estado) => {
        if (esta === tentativa && !pronto) {
            aviso?.(estado);
            lupa?.falhou(estado);
        }
    };
    const relogio = setTimeout(falhou, DEMORA, "demora");

    aviso?.("");
    lupa?.aCarregar();

    let dados;

    try {
        dados = await carregarDados();
    } catch (erro) {
        console.warn(erro);
        aCaminho = esta !== tentativa;
        falhou("erro");
        return;
    } finally {
        clearTimeout(relogio);
    }

    // Se houve várias tentativas, conta a primeira que chegar.
    if (pronto) {
        return;
    }

    pronto = true;
    aviso?.("");

    const pesquisar = criarPesquisa(dados.produtos, dados.sinonimos);
    iniciarProdutos();
    iniciarCatalogo(dados.produtos, pesquisar);
    iniciarLista();
    lupa?.usar(pesquisar);
}

window.sonhos.pronto();

// As páginas sem produtos só os pedem depois de estarem completas (a lupa pede-os mais cedo, se for usada).
if (aviso || document.readyState === "complete") {
    carregar();
} else {
    window.addEventListener("load", () => { if (!tentativa) carregar(); }, { once: true });
}
