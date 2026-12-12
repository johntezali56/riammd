// Catholic hymn lookup and search
const axios = require('axios');
const { getLang } = require('../lib/lang');
const { bot } = require('../lib/pluginLoader');

const BASE = 'https://catholichymn.officialhectormanuel.workers.dev';
const REQUEST_OPTIONS = { timeout: 15000 };

async function sendHymn(sock, chatId, hymn, lang) {
    if (!hymn || !hymn.title || !hymn.lyrics) {
        await sock.sendMessage(chatId, { text: lang.hymn_not_found || 'Hymn details were not returned.' });
        return;
    }
    const number = hymn.number ? '#' + hymn.number : '';
    await sock.sendMessage(chatId, {
        text: '✝️ *Hymn ' + number + '*\n📖 *' + hymn.title + '*\n\n' + hymn.lyrics
    });
}

async function hymnCommand(sock, chatId, args) {
    const lang = getLang(sock);
    try {
        const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
        if (!input) {
            await sock.sendMessage(chatId, { text: lang.hymn_usage || 'Usage: .hymn <number or title>' });
            return;
        }

        if (/^\d+$/.test(input)) {
            const number = Number(input);
            if (!Number.isSafeInteger(number) || number < 1 || number > 508) {
                await sock.sendMessage(chatId, { text: lang.hymn_range || 'Choose a hymn number from 1 to 508.' });
                return;
            }
            const { data } = await axios.get(BASE + '/hymns/' + number, REQUEST_OPTIONS);
            await sendHymn(sock, chatId, data?.data, lang);
            return;
        }

        const { data } = await axios.get(BASE + '/hymns/search', {
            ...REQUEST_OPTIONS,
            params: { q: input }
        });
        const results = Array.isArray(data?.data) ? data.data : [];
        if (!results.length) {
            await sock.sendMessage(chatId, { text: lang.hymn_no_results || 'No matching hymns found.' });
            return;
        }

        if (results.length === 1) {
            const number = Number(results[0]?.number);
            if (!Number.isInteger(number)) {
                await sendHymn(sock, chatId, results[0], lang);
                return;
            }
            const detail = await axios.get(BASE + '/hymns/' + number, REQUEST_OPTIONS);
            await sendHymn(sock, chatId, detail.data?.data, lang);
            return;
        }

        const list = results.slice(0, 15).map(h =>
            '• *#' + (h.number ?? '?') + '* — ' + (h.title || 'Untitled')
        ).join('\n');
        const total = Number(data?.total) || results.length;
        const footer = total > 15
            ? '\n\n_Showing 15 of ' + total + '. Use .hymn <number> for the full hymn._'
            : '';
        await sock.sendMessage(chatId, {
            text: '✝️ *Hymn Search: "' + input + '"*\n\n' + list + footer
        });
    } catch (err) {
        console.error('[hymn] lookup failed:', err.message);
        await sock.sendMessage(chatId, {
            text: lang.hymn_error || 'The hymn service is temporarily unavailable. Try again.'
        });
    }
}

bot({
    command: ['hymn'],
    description: 'Search or read a Catholic hymn',
    category: 'religion'
}, async (sock, chatId, message, args) => {
    await hymnCommand(sock, chatId, args);
});
