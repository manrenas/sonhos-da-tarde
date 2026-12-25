import { iniciarCarousel } from "./modules/carousel.js";
import { iniciarFAQ } from "./modules/faq.js";
import { iniciarMenu } from "./modules/menu-mobile.js";
import { iniciarScrollSuave } from "./modules/scroll.js";
import { iniciarAnimacoes } from "./modules/animations.js";
import { iniciarDarkMode } from "./modules/darkMode.js";
import { iniciarCart } from "./modules/cart.js";
import { iniciarProdutos } from "./modules/products.js";
import { bloquearCheckout, iniciarCheckout } from "./modules/checkout.js";
import { iniciarGaleria } from "./modules/gallery.js";
import { iniciarScrollTop } from "./modules/scrollTop.js";
import { iniciarBlog } from "./modules/blog.js";
import { iniciarMapa } from "./modules/map.js";
import { criarPesquisa, iniciarPesquisa } from "./modules/search.js";
import { iniciarCatalogo } from "./modules/catalogo.js";
import { carregarDados } from "./data/produtos.js";

iniciarCarousel();
iniciarFAQ();
iniciarMenu();
iniciarScrollSuave();
iniciarDarkMode();
iniciarCart();
iniciarAnimacoes();
iniciarGaleria();
iniciarScrollTop();
iniciarBlog();
iniciarMapa();
bloquearCheckout(true);

try {
    const { produtos, sinonimos } = await carregarDados();
    const pesquisar = criarPesquisa(produtos, sinonimos);

    iniciarProdutos();
    iniciarCatalogo(produtos, pesquisar);
    iniciarPesquisa(pesquisar);
    iniciarCheckout();
    bloquearCheckout(false);
    iniciarAnimacoes(); // cards criados agora
} catch (erro) {
    console.error(erro);
    const aviso = "Não foi possível carregar os produtos. Atualize a página ou fale connosco pelo WhatsApp.";
    document.querySelectorAll("[data-catalogo-resultados], [data-featured-products]").forEach((alvo) => {
        alvo.textContent = aviso;
    });
    bloquearCheckout(true, aviso);
}
