// Convert a quoted WhatsApp sticker to PNG using Jimp's WebP WASM decoder.
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { getWebpJimp } = require('../lib/jimp');
const { getLang } = require('../lib/lang');
const { bot } = require('../lib/pluginLoader');

async function simageCommand(sock, quotedMessage, chatId) {
    try {
        const sticker = quotedMessage?.stickerMessage;
        if (!sticker) return sock.sendMessage(chatId, { text: getLang(sock).simage_no_sticker });

        const stream = await downloadContentFromMessage(sticker, 'sticker');
        const chunks = [];
        let size = 0;
        for await (const chunk of stream) {
            size += chunk.length;
            if (size > 8 * 1024 * 1024) throw new Error('Sticker is larger than 8 MB.');
            chunks.push(chunk);
        }

        const Jimp = await getWebpJimp();
        const image = await Jimp.read(Buffer.concat(chunks));
        await sock.sendMessage(chatId, {
            image: await image.getBuffer('image/png'),
            caption: getLang(sock).simage_converted
        });
    } catch (error) {
        console.error('[simage] Sticker conversion failed:', error);
        await sock.sendMessage(chatId, { text: getLang(sock).simage_error });
    }
}

bot({ command: ['simage'], description: 'Convert sticker to image', category: 'photo' }, async (sock, chatId, message, args, query, ctx) => {
    const quoted = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (quoted?.stickerMessage) await simageCommand(sock, quoted, chatId);
    else await sock.sendMessage(chatId, { text: 'Please reply to a sticker with ' + (ctx?.effectivePrefix || '.') + 'simage.' });
});
