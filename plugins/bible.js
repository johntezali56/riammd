// Bible verse lookup
const axios = require('axios');
const { getLang } = require('../lib/lang');
const { bot } = require('../lib/pluginLoader');

async function bibleCommand(sock, chatId, query) {
    const lang = getLang(sock);
    try {
        const search = String(query || '').trim();
        if (!search) {
            await sock.sendMessage(chatId, { text: lang.bible_usage || 'Usage: .bible <book and verse>' });
            return;
        }

        const url = 'https://hector-bible-api.officialhectormanuel.workers.dev/';
        const { data } = await axios.get(url, {
            params: { q: search },
            timeout: 15000
        });

        if (!data?.status || !data.reference || !data.text) {
            await sock.sendMessage(chatId, { text: lang.bible_not_found || 'No Bible verse found for that reference.' });
            return;
        }

        const translation = data.translation ? ' (' + data.translation + ')' : '';
        await sock.sendMessage(chatId, {
            text: '📖 *' + data.reference + '*' + translation + '\n\n' + String(data.text).trim()
        });
    } catch (err) {
        console.error('[bible] lookup failed:', err.message);
        await sock.sendMessage(chatId, {
            text: getLang(sock).bible_error || 'The Bible service is temporarily unavailable. Try again.'
        });
    }
}

bot({
    command: ['bible'],
    description: 'Get a Bible verse',
    category: 'religion'
}, async (sock, chatId, message, args, query) => {
    await bibleCommand(sock, chatId, query);
});
