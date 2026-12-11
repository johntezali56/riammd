const axios = require('axios');
const COBALT_API = process.env.COBALT_API_URL || 'https://api.cobalt.tools/';
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

function youtubeId(url) {
    const match = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([a-zA-Z0-9_-]{11})/);
    return match ? match[1] : null;
}
async function getVideoInfo(url) {
    const id = youtubeId(url);
    if (!id) return { title: 'YouTube video', thumbnail: '' };
    try {
        const response = await axios.get('https://www.youtube.com/oembed', {
            params: { url: 'https://www.youtube.com/watch?v=' + id, format: 'json' },
            timeout: 10000, maxContentLength: 256 * 1024
        });
        return { title: response.data?.title || 'YouTube video', thumbnail: response.data?.thumbnail_url || 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' };
    } catch {
        return { title: 'YouTube video', thumbnail: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' };
    }
}
async function requestCobalt(url, mode) {
    const response = await axios.post(COBALT_API, {
        url, downloadMode: mode,
        audioFormat: mode === 'audio' ? 'mp3' : undefined,
        videoQuality: '360', filenameStyle: 'basic'
    }, {
        timeout: 30000, maxContentLength: 1024 * 1024,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Riam-md/1.0' },
        validateStatus: status => status >= 200 && status < 500
    });
    const data = response.data || {};
    if (response.status >= 400 || data.status === 'error') throw new Error(data.error?.code || data.text || 'Media provider rejected the request');
    const directUrl = data.url || data.tunnel || data.downloadUrl;
    if (!directUrl || !/^https?:\/\//i.test(directUrl)) throw new Error('Media provider returned no downloadable URL');
    return { url: directUrl, filename: data.filename || '' };
}
async function downloadBuffer(url, maxBytes = MAX_AUDIO_BYTES) {
    const response = await axios.get(url, {
        responseType: 'arraybuffer', timeout: 90000,
        maxContentLength: maxBytes, maxBodyLength: maxBytes,
        headers: { 'User-Agent': 'Mozilla/5.0 Riam-md' }
    });
    const buffer = Buffer.from(response.data);
    if (!buffer.length || buffer.length > maxBytes) throw new Error('Downloaded media exceeds the allowed size');
    return buffer;
}
async function getAudio(url) {
    const [info, media] = await Promise.all([getVideoInfo(url), requestCobalt(url, 'audio')]);
    const buffer = await downloadBuffer(media.url);
    return { buffer, title: media.filename.replace(/\.[^.]+$/, '') || info.title, thumbnail: info.thumbnail };
}
async function getVideo(url, quality = '360p') {
    const [info, media] = await Promise.all([getVideoInfo(url), requestCobalt(url, 'video')]);
    return { fileUrl: media.url, title: media.filename.replace(/\.[^.]+$/, '') || info.title, thumbnail: info.thumbnail, quality };
}
module.exports = { getAudio, getVideo };
