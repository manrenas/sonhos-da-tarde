// Em telemóvel e tablet, os botões flutuantes escondem-se quando ficariam por cima de outro botão ou link.
export function iniciarFlutuantes() {
    const flutuantes = [...document.querySelectorAll('.whatsapp, .scroll-top-btn')];
    const ecraPequeno = window.matchMedia('(max-width: 820px)');
    const FOLGA = 6;
    let pedido = 0;

    if (!flutuantes.length) {
        return;
    }

    const verificar = () => {
        pedido = 0;
        const alvos = ecraPequeno.matches
            ? [...document.querySelectorAll('main :is(a, button, input), .footer a')].map((alvo) => alvo.getBoundingClientRect())
            : [];

        flutuantes.forEach((botao) => {
            // offset*: posição fixa no ecrã, sem contar com as animações.
            const topo = botao.offsetTop - FOLGA;
            const fundo = botao.offsetTop + botao.offsetHeight + FOLGA;
            const esquerda = botao.offsetLeft - FOLGA;
            const direita = botao.offsetLeft + botao.offsetWidth + FOLGA;

            botao.classList.toggle('recolhido', alvos.some((alvo) => alvo.width > 0
                && alvo.top < fundo && alvo.bottom > topo && alvo.left < direita && alvo.right > esquerda));
        });
    };

    const agendar = () => {
        pedido ||= requestAnimationFrame(verificar);
    };

    verificar();
    document.querySelector('.whatsapp')?.classList.add('pronto');

    window.addEventListener('scroll', agendar, { passive: true });
    window.addEventListener('resize', agendar);
    new ResizeObserver(agendar).observe(document.body);
}
