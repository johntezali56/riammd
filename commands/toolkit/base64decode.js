'use strict';

const { bot } = require('../../lib/pluginLoader');

bot({
  command: ['base64decode'],
  description: 'Decode Base64 text',
  category: 'toolkit',
}, async (sock, chatId, message, args = []) => {
  const input = args.join('').trim();
  if (!input) {
    await sock.sendMessage(chatId, { text: 'Usage: .base64decode <base64>' }, { quoted: message });
    return;
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(input) || input.length % 4 === 1) {
    await sock.sendMessage(chatId, { text: 'Invalid Base64 input.' }, { quoted: message });
    return;
  }
  const decoded = Buffer.from(input, 'base64').toString('utf8');
  if (!decoded) {
    await sock.sendMessage(chatId, { text: 'The decoded result is empty or not valid UTF-8 text.' }, { quoted: message });
    return;
  }
  await sock.sendMessage(chatId, { text: decoded }, { quoted: message });
});
