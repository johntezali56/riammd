'use strict';

const axios = require('axios');
const { bot } = require('../../lib/pluginLoader');

bot({
  command: ['catfact'],
  description: 'Get a random cat fact',
  category: 'system',
}, async (sock, chatId, message) => {
  try {
    const { data } = await axios.get('https://catfact.ninja/fact', { timeout: 10000 });
    if (!data || typeof data.fact !== 'string') throw new Error('Invalid cat fact response');
    await sock.sendMessage(chatId, { text: '🐈 Cat fact:\n' + data.fact }, { quoted: message });
  } catch (error) {
    console.error('[catfact] API error:', error.message);
    await sock.sendMessage(chatId, { text: 'Could not retrieve a cat fact right now.' }, { quoted: message });
  }
});
