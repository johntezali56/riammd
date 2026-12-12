'use strict';

const axios = require('axios');
const os = require('os');
const dns = require('dns').promises;
const { bot } = require('../../lib/pluginLoader');

bot({
  command: ['shorten', 'tinyurl', 'urlshort'],
  description: 'Shorten a URL using TinyURL',
  category: 'toolkit',
}, async (sock, chatId, message, args, query) => {
  const input = String(query || '').trim();
  if (!/^https?:\/\//i.test(input)) {
    return sock.sendMessage(chatId, { text: 'Usage: .shorten https://example.com' });
  }
  try {
    const response = await axios.get('https://tinyurl.com/api-create.php', {
      params: { url: input }, timeout: 15000, responseType: 'text',
    });
    const shortUrl = String(response.data || '').trim();
    if (!/^https?:\/\/tinyurl\.com\//i.test(shortUrl)) throw new Error('The shortening service returned an invalid response.');
    await sock.sendMessage(chatId, { text: '🔗 *Short URL*\n' + shortUrl }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Could not shorten that URL: ' + error.message });
  }
});

bot({
  command: ['npminfo', 'npmview', 'packageinfo'],
  description: 'Get package information from the npm registry',
  category: 'toolkit',
}, async (sock, chatId, message, args, query) => {
  const name = String(query || '').trim();
  if (!/^(?:@[a-z0-9._~-]+\/)?[a-z0-9._~-]+$/i.test(name)) {
    return sock.sendMessage(chatId, { text: 'Usage: .npminfo <package-name>' });
  }
  try {
    const { data } = await axios.get('https://registry.npmjs.org/' + encodeURIComponent(name).replace('%2F', '/'), {
      timeout: 12000, headers: { Accept: 'application/vnd.npm.install-v1+json' },
    });
    const version = data['dist-tags']?.latest || 'unknown';
    const latest = data.versions?.[version] || {};
    const text = [
      '📦 *' + (data.name || name) + '*',
      'Version: ' + version,
      'Description: ' + (latest.description || data.description || 'No description'),
      'License: ' + (latest.license || 'Not specified'),
      'Publisher: ' + (data.maintainers?.[0]?.name || 'Unknown'),
      'https://www.npmjs.com/package/' + encodeURIComponent(name).replace('%2F', '/'),
    ].join('\n');
    await sock.sendMessage(chatId, { text: text.slice(0, 3500) }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Package lookup failed: ' + (error.response?.status === 404 ? 'Package not found.' : error.message) });
  }
});

bot({
  command: ['memory', 'meminfo'],
  description: 'Show bot and host memory usage',
  category: 'toolkit',
}, async (sock, chatId, message) => {
  const usage = process.memoryUsage();
  const mb = value => (value / 1024 / 1024).toFixed(1) + ' MB';
  const text = [
    '╭─❏ 「 MEMORY STATUS 」',
    '│ Process RSS: ' + mb(usage.rss),
    '│ Heap Used: ' + mb(usage.heapUsed),
    '│ Heap Total: ' + mb(usage.heapTotal),
    '│ External: ' + mb(usage.external),
    '│ Host Free: ' + mb(os.freemem()),
    '│ Host Total: ' + mb(os.totalmem()),
    '╰──────────────────',
  ].join('\n');
  await sock.sendMessage(chatId, { text }, { quoted: message });
});

bot({
  command: ['checkhost', 'dnscheck'],
  description: 'Resolve a hostname and check HTTPS reachability',
  category: 'toolkit',
}, async (sock, chatId, message, args, query) => {
  const host = String(query || '').trim().replace(/^https?:\/\//i, '').split(/[/?#]/)[0];
  if (!host || host.length > 253 || !/^[a-z0-9.-]+$/i.test(host)) {
    return sock.sendMessage(chatId, { text: 'Usage: .checkhost example.com' });
  }
  try {
    const records = await dns.lookup(host, { all: true });
    let httpsStatus = 'Unavailable';
    try {
      const response = await axios.head('https://' + host, { timeout: 8000, maxRedirects: 3, validateStatus: () => true });
      httpsStatus = String(response.status);
    } catch (error) {
      httpsStatus = error.code || error.message;
    }
    await sock.sendMessage(chatId, {
      text: '🌐 *HOST CHECK*\nHost: ' + host +
        '\nDNS: ' + records.map(item => item.address).join(', ') +
        '\nHTTPS: ' + httpsStatus,
    }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ DNS lookup failed: ' + error.message });
  }
});

bot({
  command: ['tthashtag', 'hashtag'],
  description: 'Generate hashtags from a topic',
  category: 'toolkit',
}, async (sock, chatId, message, args, query) => {
  const words = String(query || '').toLowerCase().match(/[a-z0-9]+/g) || [];
  if (!words.length) return sock.sendMessage(chatId, { text: 'Usage: .tthashtag <topic>' });
  const base = words.join('');
  const tags = [...new Set([
    base, ...words, base + 'viral', base + 'trend', 'fyp', 'foryou', 'trending',
    'tiktok', 'viralvideo', 'explore',
  ])].slice(0, 15).map(word => '#' + word);
  await sock.sendMessage(chatId, { text: tags.join(' ') }, { quoted: message });
});

bot({
  command: ['cat'],
  description: 'Get a random cat fact',
  category: 'fun',
}, async (sock, chatId, message) => {
  try {
    const { data } = await axios.get('https://catfact.ninja/fact', { timeout: 10000 });
    if (!data?.fact) throw new Error('No fact returned.');
    await sock.sendMessage(chatId, { text: '🐈 *Cat fact*\n' + data.fact }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Cat fact service unavailable: ' + error.message });
  }
});
