// Logo a seguir à lista: guarda o lugar dos produtos escolhidos até js/main.js os mostrar.
(function () {
    var linha = '<div class="lista-item provisorio" aria-hidden="true"><div><strong>Bolo de Chocolate</strong><p>25.000 Kz</p></div>'
        + '<div class="lista-item-acoes"><span>25.000 Kz</span><div class="quantity-control"><i></i></div><span>Remover</span></div></div>';
    var itens = sonhos.lerLista();
    var resumo = document.querySelector('#lista-resumo');

    document.querySelector('#lista-itens').innerHTML = itens.map(function () { return linha; }).join('');
    resumo.hidden = !itens.length;
    resumo.classList.add('a-carregar');
    document.querySelector('#lista-vazia').hidden = itens.length > 0;
})();
