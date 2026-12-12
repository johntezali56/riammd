'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const { bot } = require('../../lib/pluginLoader');

bot({
  command: ['wikipedia', 'wiki'],
  description: 'Search Wikipedia and return a short article summary',
  category: 'search',
}, async (sock, chatId, message, args, query) => {
  const title = String(query || '').trim();
  if (!title) return sock.sendMessage(chatId, { text: 'Usage: .wikipedia <topic>' });
  try {
    const slug = encodeURIComponent(title.replace(/\s+/g, '_'));
    const { data } = await axios.get('https://en.wikipedia.org/api/rest_v1/page/summary/' + slug, {
      timeout: 15000,
      headers: { 'User-Agent': 'Riam-MD/1.0 (WhatsApp bot)' },
    });
    if (!data?.extract) throw new Error('No matching article found.');
    const url = data.content_urls?.desktop?.page || 'https://en.wikipedia.org/wiki/' + slug;
    await sock.sendMessage(chatId, {
      text: '📚 *' + (data.title || title) + '*\n\n' + data.extract.slice(0, 3500) + '\n\n' + url,
    }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Wikipedia lookup failed: ' + (error.response?.status === 404 ? 'Article not found.' : error.message) });
  }
});

bot({
  command: ['websearch', 'searchweb'],
  description: 'Search the web using DuckDuckGo',
  category: 'search',
}, async (sock, chatId, message, args, query) => {
  const term = String(query || '').trim();
  if (!term) return sock.sendMessage(chatId, { text: 'Usage: .websearch <search terms>' });
  try {
    const { data: html } = await axios.get('https://html.duckduckgo.com/html/', {
      params: { q: term },
      timeout: 15000,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Riam-MD/1.0)' },
    });
    const $ = cheerio.load(html);
    const results = [];
    $('.result').each((index, element) => {
      if (results.length >= 5) return;
      const link = $(element).find('.result__a').first();
      const snippet = $(element).find('.result__snippet').first().text().trim();
      const title = link.text().trim();
      const href = link.attr('href');
      if (title && href && /^https?:\/\//i.test(href)) results.push({ title, href, snippet });
    });
    if (!results.length) throw new Error('No search results were returned.');
    const body = results.map((item, index) =>
      (index + 1) + '. *' + item.title + '*\n' + item.href +
      (item.snippet ? '\n' + item.snippet : '')
    ).join('\n\n');
    await sock.sendMessage(chatId, { text: '🔎 *Web results for:* ' + term + '\n\n' + body }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Web search failed: ' + error.message });
  }
});
