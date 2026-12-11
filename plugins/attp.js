// Text-to-sticker using Jimp and a WebP WASM codec; no native binaries.
const { loadFont, measureText, fonts, getWebpJimp } = require('../lib/jimp');
const { getLang } = require('../lib/lang');
async function attpCommand(sock, chatId, message) {
    const body = message.message?.conversation || message.message?.extendedTextMessage?.text || '';
    const text = body.split(' ').slice(1).join(' ').trim();
    if (!text) return sock.sendMessage(chatId, { text: getLang(sock).attp_no_text });
    try {
        const Jimp = await getWebpJimp();
        const width = 512, height = 512;
        const font = await loadFont(fonts.SANS_64_BLACK);
        const image = new Jimp({ width, height, color: 0xffffffff });
        const lines = [];
        let line = '';
        for (const word of text.split(/\s+/)) {
            const candidate = line ? line + ' ' + word : word;
            if (measureText(font, candidate) > 460 && line) { lines.push(line); line = word; }
            else line = candidate;
        }
        if (line) lines.push(line);
        const visible = lines.slice(0, 5);
        const lineHeight = font.common.lineHeight || 72;
        const startY = Math.max(12, (height - visible.length * lineHeight) / 2);
        visible.forEach((value, index) => image.print({
            font, x: Math.max(8, (width - measureText(font, value)) / 2),
            y: startY + index * lineHeight, text: value
        }));
        const sticker = await image.getBuffer('image/webp', { quality: 82, method: 2, lowMemory: 1 });
        await sock.sendMessage(chatId, { sticker, mimetype: 'image/webp', packname: 'Riam-md', author: 'Riam-md' });
    } catch (error) {
        console.error('[attp] Sticker generation failed:', error);
        await sock.sendMessage(chatId, { text: getLang(sock).attp_failed });
    }
}
const { bot } = require('../lib/pluginLoader');
bot({ command: ['attp'], description: 'Text sticker', category: 'photo' }, async (sock, chatId, message) => attpCommand(sock, chatId, message));
