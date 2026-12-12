'use strict';

const axios = require('axios');
const { bot } = require('../../lib/pluginLoader');

bot({
  command: ['advice'],
  description: 'Get a random piece of advice',
  category: 'system',
}, async (sock, chatId, message) => {
  try {
    const { data } = await axios.get('https://api.adviceslip.com/advice', { timeout: 10000 });
    const advice = data && data.slip && data.slip.advice;
    if (!advice) throw new Error('Empty advice response');
    await sock.sendMessage(chatId, { text: '💡 ' + advice }, { quoted: message });
  } catch (error) {
    console.error('[advice] API error:', error.message);
    await sock.sendMessage(chatId, { text: 'Advice service is unavailable right now.' }, { quoted: message });
  }
});
