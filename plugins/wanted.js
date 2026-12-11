// Wanted poster generator using pure-JavaScript Jimp.
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { Jimp, loadFont, fonts, measureText } = require('../lib/jimp');
const { getLang } = require('../lib/lang');
const axios = require('axios');
async function fetchImageBuffer(url) {
    const response = await axios.get(url, {
        responseType: 'arraybuffer', timeout: 12000, maxContentLength: 8 * 1024 * 1024,
        headers: { 'User-Agent': 'Mozilla/5.0 Riam-md' }
    });
    return Buffer.from(response.data);
}
async function makeWantedPoster(photoBuffer) {
    const W = 580, H = 820, faceSize = 370;
    const faceX = Math.round((W - faceSize) / 2), faceY = 155;
    const poster = new Jimp({ width: W, height: H, color: 0xffd69aff });
    const face = await Jimp.read(photoBuffer);
    face.cover({ w: faceSize, h: faceSize });
    poster.blit({ src: face, x: faceX, y: faceY });
    const dark = 0x3d1f00ff;
    for (let x = 7; x < W - 7; x++) for (let t = 0; t < 8; t++) {
        poster.setPixelColor(dark, x, t); poster.setPixelColor(dark, x, H - 1 - t);
    }
    for (let y = 7; y < H - 7; y++) for (let t = 0; t < 8; t++) {
        poster.setPixelColor(dark, t, y); poster.setPixelColor(dark, W - 1 - t, y);
    }
    const heading = await loadFont(fonts.SANS_64_BLACK);
    const sub = await loadFont(fonts.SANS_32_BLACK);
    const small = await loadFont(fonts.SANS_16_BLACK);
    const centered = (font, text, y) => poster.print({ font, x: Math.max(4, (W - measureText(font, text)) / 2), y, text });
    centered(heading, 'WANTED', 35);
    centered(sub, 'DEAD OR ALIVE', 112);
    centered(sub, 'REWARD', 555);
    centered(heading, '$1,000,000', 605);
    centered(small, 'FOR INFORMATION LEADING TO CAPTURE', 765);
    centered(small, 'CONTACT YOUR LOCAL AUTHORITY', 790);
    return poster.getBuffer('image/jpeg', { quality: 82 });
}
async function wantedCommand(sock, chatId, message) {
    const ctx = message.message?.extendedTextMessage?.contextInfo;
    const mentioned = ctx?.mentionedJid?.[0], quoted = ctx?.quotedMessage, participant = ctx?.participant;
    let photo = null, target = null;
    if (quoted) {
        if (quoted.imageMessage || quoted.videoMessage) {
            try { photo = await downloadMediaMessage({ message: quoted }, 'buffer', {}, { logger: sock.logger, reuploadRequest: sock.updateMediaMessage }); }
            catch (error) { console.warn('[wanted] Quoted media download failed:', error.message); }
        }
        if (!photo && participant) target = participant;
    }
    if (!photo && !target && mentioned) target = mentioned;
    if (!photo && target) {
        try { photo = await fetchImageBuffer(await sock.profilePictureUrl(target, 'image')); }
        catch { return sock.sendMessage(chatId, { text: getLang(sock).wanted_no_pic }); }
    }
    if (!photo) return sock.sendMessage(chatId, { text: getLang(sock).wanted_usage });
    try {
        await sock.sendMessage(chatId, { react: { text: '🤠', key: message.key } });
        const poster = await makeWantedPoster(photo);
        const caption = target ? '🤠 *WANTED*\n@' + target.split('@')[0] : '🤠 *WANTED*';
        await sock.sendMessage(chatId, { image: poster, caption, mentions: target ? [target] : [] });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });
    } catch (error) {
        console.error('[wanted] Poster generation failed:', error);
        await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } });
        await sock.sendMessage(chatId, { text: getLang(sock).wanted_error });
    }
}
const { bot } = require('../lib/pluginLoader');
bot({ command: ['wanted'], description: 'Create a wanted poster', category: 'photo' }, async (sock, chatId, message) => wantedCommand(sock, chatId, message));
