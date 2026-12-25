import { deslize } from './scroll.js';

export function iniciarScrollTop() {
    const button = document.querySelector('[data-scroll-top]');

    if (!button) {
        return;
    }

    const toggleVisibility = () => {
        button.classList.toggle('visible', window.scrollY > 320);
    };

    button.addEventListener('click', () => {
        window.scrollTo({ behavior: deslize(), top: 0 });
    });

    window.addEventListener('scroll', toggleVisibility, { passive: true });
    toggleVisibility();
}
