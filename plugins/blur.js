// Image blur using pure-JavaScript Jimp.
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { Jimp } = require('../lib/jimp');
const { getLang } = require('../lib/lang');
async function blurCommand(sock, chatId, message, quotedMessage) {
    try {
        let buffer;
        if (quotedMessage?.imageMessage) {
            buffer = await downloadMediaMessage({ message: { imageMessage: quotedMessage.imageMessage } }, 'buffer', {}, { logger: sock.logger, reuploadRequest: sock.updateMediaMessage });
        } else if (message.message?.imageMessage) {
            buffer = await downloadMediaMessage(message, 'buffer', {}, { logger: sock.logger, reuploadRequest: sock.updateMediaMessage });
        } else return sock.sendMessage(chatId, { text: getLang(sock).blur_no_image });
        const image = await Jimp.read(buffer);
        const scale = Math.min(1, 800 / Math.max(image.bitmap.width, image.bitmap.height));
        if (scale < 1) image.resize({ w: Math.max(1, Math.round(image.bitmap.width * scale)), h: Math.max(1, Math.round(image.bitmap.height * scale)) });
        image.blur(8);
        await sock.sendMessage(chatId, { image: await image.getBuffer('image/jpeg', { quality: 78 }), caption: getLang(sock).blur_success });
    } catch (error) {
        console.error('[blur] Image processing failed:', error);
        await sock.sendMessage(chatId, { text: getLang(sock).blur_failed });
    }
}
const { bot } = require('../lib/pluginLoader');
bot({ command: ['blur'], description: 'Blur an image', category: 'photo' }, async (sock, chatId, message) => blurCommand(sock, chatId, message, message.message?.extendedTextMessage?.contextInfo?.quotedMessage));
