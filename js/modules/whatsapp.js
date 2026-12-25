export const NUMERO_WHATSAPP = '244926907474';

export function linkWhatsApp(mensagem) {
    return `https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(mensagem)}`;
}
