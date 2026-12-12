'use strict';

const QRCode = require('qrcode');
const { bot } = require('../../lib/pluginLoader');

bot({
  command: ['qr'],
  description: 'Generate a QR code from text or a link',
  category: 'toolkit',
}, async (sock, chatId, message, args = []) => {
  const input = args.join(' ').trim();
  if (!input) {
    await sock.sendMessage(chatId, { text: 'Usage: .qr <text or URL>' }, { quoted: message });
    return;
  }
  if (input.length > 2000) {
    await sock.sendMessage(chatId, { text: 'QR content is too long. Maximum: 2000 characters.' }, { quoted: message });
    return;
  }
  try {
    const image = await QRCode.toBuffer(input, { type: 'png', errorCorrectionLevel: 'M', margin: 2, width: 640 });
    await sock.sendMessage(chatId, { image, caption: 'QR code generated.' }, { quoted: message });
  } catch (error) {
    console.error('[qr] Generation failed:', error.message);
    await sock.sendMessage(chatId, { text: 'Could not generate the QR code.' }, { quoted: message });
  }
});
