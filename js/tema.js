// Carregado no <head>, sem "defer": aplica o tema antes de a página ser desenhada.
(function () {
    var guardado = null;

    try {
        guardado = localStorage.getItem('sonhos-theme');
    } catch (erro) {
        // Sem acesso ao armazenamento, segue-se a preferência do sistema.
    }

    var escuro = guardado
        ? guardado === 'dark'
        : window.matchMedia('(prefers-color-scheme: dark)').matches;

    document.documentElement.classList.toggle('dark-mode', escuro);
})();
