'use strict';

const crypto = require('node:crypto');
const { bot } = require('../../lib/pluginLoader');

bot({
  command: ['password'],
  description: 'Generate a secure random password',
  category: 'toolkit',
}, async (sock, chatId, message, args = []) => {
  const requested = Number.parseInt(args[0], 10);
  const length = Number.isFinite(requested) ? requested : 16;
  if (length < 8 || length > 64) {
    await sock.sendMessage(chatId, { text: 'Choose a password length from 8 to 64. Usage: .password 20' }, { quoted: message });
    return;
  }
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*()-_=+';
  const limit = Math.floor(256 / alphabet.length) * alphabet.length;
  let password = '';
  while (password.length < length) {
    for (const byte of crypto.randomBytes(length * 2)) {
      if (byte < limit) password += alphabet[byte % alphabet.length];
      if (password.length === length) break;
    }
  }
  await sock.sendMessage(chatId, { text: 'Generated password:\n' + password }, { quoted: message });
});
