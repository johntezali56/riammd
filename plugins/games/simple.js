'use strict';

const { bot } = require('../../lib/pluginLoader');

bot({
  command: ['coinflip', 'flipcoin'],
  description: 'Flip a coin',
  category: 'games',
}, async (sock, chatId, message, args, query) => {
  const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
  const guess = String(query || '').trim().toLowerCase();
  const validGuess = ['heads', 'tails'].includes(guess);
  const suffix = validGuess ? '\nYour guess: ' + guess + '\nResult: ' + (guess === result.toLowerCase() ? 'Correct!' : 'Not this time.') : '';
  await sock.sendMessage(chatId, { text: '🪙 *Coin flip:* ' + result + suffix }, { quoted: message });
});

bot({
  command: ['dice', 'roll'],
  description: 'Roll one or more dice',
  category: 'games',
}, async (sock, chatId, message, args, query) => {
  const parts = String(query || '').trim().split(/\s+/).filter(Boolean);
  const count = parts[0] ? Number(parts[0]) : 1;
  const sides = parts[1] ? Number(parts[1]) : 6;
  if (!Number.isInteger(count) || count < 1 || count > 5 || !Number.isInteger(sides) || sides < 2 || sides > 100) {
    return sock.sendMessage(chatId, { text: 'Usage: .dice [number-of-dice 1-5] [sides 2-100]\nExample: .dice 2 20' });
  }
  const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
  await sock.sendMessage(chatId, {
    text: '🎲 *Dice roll*\nSides: ' + sides + '\nResults: ' + rolls.join(', ') + '\nTotal: ' + rolls.reduce((a, b) => a + b, 0),
  }, { quoted: message });
});

bot({
  command: ['games'],
  description: 'List available Riam-MD games',
  category: 'games',
}, async (sock, chatId, message) => {
  await sock.sendMessage(chatId, {
    text: '🎮 *RIAM-MD GAMES*\n\n' +
      '• .coinflip [heads/tails]\n' +
      '• .dice [count] [sides]\n' +
      '• .ttt — Tic-tac-toe\n' +
      '• .guess — Number guessing\n' +
      '• .hangman — Word guessing\n' +
      '• .trivia — Trivia questions\n' +
      '• .8ball — Ask the magic 8-ball',
  }, { quoted: message });
});
