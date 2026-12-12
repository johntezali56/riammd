'use strict';

const axios = require('axios');
const { bot } = require('../../lib/pluginLoader');

bot({
  command: ['country'],
  description: 'Look up basic information about a country',
  category: 'system',
}, async (sock, chatId, message, args = []) => {
  const name = args.join(' ').trim();
  if (!name) {
    await sock.sendMessage(chatId, { text: 'Usage: .country <country name>' }, { quoted: message });
    return;
  }
  try {
    const { data } = await axios.get('https://restcountries.com/v3.1/name/' + encodeURIComponent(name), {
      params: { fields: 'name,capital,region,subregion,population,cca2,currencies,languages,flags' },
      timeout: 12000,
    });
    const country = Array.isArray(data) ? data[0] : null;
    if (!country) throw new Error('Country not found');
    const currencies = Object.values(country.currencies || {}).map(item => item.name).filter(Boolean).join(', ') || 'Unknown';
    const languages = Object.values(country.languages || {}).join(', ') || 'Unknown';
    const capital = Array.isArray(country.capital) ? country.capital.join(', ') : 'Unknown';
    const text = [
      '🌍 ' + (country.name && country.name.common || name),
      'Capital: ' + capital,
      'Region: ' + (country.region || 'Unknown'),
      'Subregion: ' + (country.subregion || 'Unknown'),
      'Population: ' + Number(country.population || 0).toLocaleString('en-US'),
      'Currency: ' + currencies,
      'Languages: ' + languages,
      'Code: ' + (country.cca2 || 'Unknown'),
    ].join('\n');
    await sock.sendMessage(chatId, { text }, { quoted: message });
  } catch (error) {
    console.error('[country] Lookup failed:', error.message);
    await sock.sendMessage(chatId, { text: 'Country not found or the lookup service is unavailable.' }, { quoted: message });
  }
});
