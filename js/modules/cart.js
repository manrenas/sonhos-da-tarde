export const CART_STORAGE_KEY = 'sonhos-cart';
export const CART_UPDATED_EVENT = 'sonhos-cart-updated';

// Ler e contar é com js/inicio.js, que também o faz antes de a página ser desenhada.
export const readCart = () => window.sonhos.lerLista();

const avisar = () => window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT));

// Devolve false se o navegador não deixar guardar.
export function writeCart(items) {
    try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
        return false;
    }

    avisar();
    return true;
}

export function addCartItem(productId, quantity = 1) {
    const cart = readCart();
    const increment = Math.max(1, Math.floor(Number(quantity) || 1));
    const existing = cart.find((item) => item.id === productId);

    if (existing) {
        existing.quantity += increment;
    } else {
        cart.push({ id: productId, quantity: increment });
    }

    return writeCart(cart);
}

export function setCartItemQuantity(productId, quantity) {
    const nextQuantity = Math.floor(Number(quantity) || 0);
    const cart = readCart();

    if (nextQuantity <= 0) {
        return writeCart(cart.filter((item) => item.id !== productId));
    }

    const existing = cart.find((item) => item.id === productId);

    if (existing) {
        existing.quantity = nextQuantity;
    } else {
        cart.push({ id: productId, quantity: nextQuantity });
    }

    return writeCart(cart);
}

export function removeCartItem(productId) {
    return writeCart(readCart().filter((item) => item.id !== productId));
}

export function clearCart() {
    return writeCart([]);
}

export function iniciarCart() {
    window.sonhos.contar();
    window.addEventListener(CART_UPDATED_EVENT, window.sonhos.contar);

    // A lista mudou noutro separador.
    window.addEventListener('storage', ({ key }) => {
        if (key === CART_STORAGE_KEY || key === null) {
            avisar();
        }
    });

    // Ao voltar atrás, o navegador mostra a página como estava: a lista pode ter mudado.
    window.addEventListener('pageshow', ({ persisted }) => {
        if (persisted) {
            avisar();
        }
    });
}
