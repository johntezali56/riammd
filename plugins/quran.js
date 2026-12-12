// Quran verse lookup
const axios = require('axios');
const { getLang } = require('../lib/lang');
const { bot } = require('../lib/pluginLoader');

async function quranCommand(sock, chatId, query) {
    const lang = getLang(sock);
    try {
        const input = String(query || '').trim();
        if (!input) {
            await sock.sendMessage(chatId, { text: lang.quran_usage || 'Usage: .quran <surah>:<ayah>' });
            return;
        }

        const match = input.match(/^(\d{1,3})\s*(?::|\s)\s*(\d{1,3})$/);
        if (!match) {
            await sock.sendMessage(chatId, { text: lang.quran_invalid || 'Use the format: .quran <surah>:<ayah>' });
            return;
        }

        const surah = Number(match[1]);
        const ayah = Number(match[2]);
        if (!Number.isInteger(surah) || surah < 1 || surah > 114 || !Number.isInteger(ayah) || ayah < 1) {
            await sock.sendMessage(chatId, { text: lang.quran_invalid || 'Enter a valid surah (1–114) and ayah number.' });
            return;
        }

        const { data } = await axios.get('https://quran-api.officialhectormanuel.workers.dev/', {
            params: { s: surah, a: ayah },
            timeout: 15000
        });

        if (!data?.status || !data.arabic || !data.english) {
            await sock.sendMessage(chatId, { text: lang.quran_not_found || 'That ayah could not be found.' });
            return;
        }

        await sock.sendMessage(chatId, {
            text: '🕌 *Surah ' + surah + ', Ayah ' + ayah + '*\n\n*Arabic:*\n' +
                data.arabic + '\n\n*English:*\n' + data.english
        });

        // Audio is optional; do not fail the verse lookup if the API omits it.
        if (typeof data.audio === 'string' && /^https?:\/\//i.test(data.audio)) {
            try {
                await sock.sendMessage(chatId, {
                    audio: { url: data.audio },
                    mimetype: 'audio/mp4',
                    ptt: true
                });
            } catch (audioError) {
                console.error('[quran] audio send failed:', audioError.message);
            }
        }
    } catch (err) {
        console.error('[quran] lookup failed:', err.message);
        await sock.sendMessage(chatId, {
            text: lang.quran_error || 'The Quran service is temporarily unavailable. Try again.'
        });
    }
}

bot({
    command: ['quran'],
    description: 'Get a Quran verse',
    category: 'religion'
}, async (sock, chatId, message, args, query) => {
    await quranCommand(sock, chatId, query);
});
