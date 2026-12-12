'use strict';

const { bot } = require('../../lib/pluginLoader');

bot({
  command: ['base64'],
  description: 'Encode text as Base64',
  category: 'toolkit',
}, async (sock, chatId, message, args = []) => {
  const input = args.join(' ').trim();
  if (!input) {
    await sock.sendMessage(chatId, { text: 'Usage: .base64 <text>' }, { quoted: message });
    return;
  }
  const encoded = Buffer.from(input, 'utf8').toString('base64');
  await sock.sendMessage(chatId, { text: encoded }, { quoted: message });
});
