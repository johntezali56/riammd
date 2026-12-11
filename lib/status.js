const { downloadMediaMessage } = require('@whiskeysockets/baileys');
async function downloadQuotedMedia(sock, message, quoted) {
    const wrapped = {
        key: { remoteJid: message.key?.remoteJid, id: message.key?.id, participant: message.message?.extendedTextMessage?.contextInfo?.participant },
        message: quoted
    };
    return downloadMediaMessage(wrapped, 'buffer', {}, { logger: sock.logger, reuploadRequest: sock.updateMediaMessage });
}
async function postStatus(sock, chatId, message, text = '') {
    const quoted = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    let content;
    if (quoted?.imageMessage) {
        content = { image: await downloadQuotedMedia(sock, message, quoted), caption: text };
    } else if (quoted?.videoMessage) {
        content = { video: await downloadQuotedMedia(sock, message, quoted), caption: text, mimetype: 'video/mp4' };
    } else if (text) {
        content = { text };
    } else {
        throw new Error('Reply to an image or video, or provide status text.');
    }
    await sock.sendMessage('status@broadcast', content, { broadcast: true });
    return '✅ Status posted successfully.';
}
module.exports = { postStatus };
