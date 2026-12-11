const axios = require('axios');
const client = axios.create({
    timeout: 20000, maxRedirects: 5, maxContentLength: 3 * 1024 * 1024,
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36', Accept: 'text/html,application/xhtml+xml' }
});
function isValidPinterestUrl(value) {
    try { return ['pinterest.com', 'www.pinterest.com', 'pin.it', 'www.pin.it'].includes(new URL(value).hostname.toLowerCase()); }
    catch { return false; }
}
function decodeHtml(value = '') {
    return value.replace(/&amp;/g, '&').replace(/&quot;/g, '"')
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
}
function meta(html, property) {
    const escaped = property.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');
    const a = new RegExp('<meta[^>]+(?:property|name)=["\\']' + escaped + '["\\'][^>]+content=["\\']([^"\\']+)["\\']', 'i');
    const b = new RegExp('<meta[^>]+content=["\\']([^"\\']+)["\\'][^>]+(?:property|name)=["\\']' + escaped + '["\\']', 'i');
    const match = html.match(a) || html.match(b);
    return match ? decodeHtml(match[1]) : '';
}
async function getPinterestVideo(inputUrl) {
    if (!isValidPinterestUrl(inputUrl)) return { status: false, error: 'Invalid Pinterest URL' };
    try {
        const response = await client.get(inputUrl);
        const html = String(response.data || '');
        const title = meta(html, 'og:title') || 'Pinterest media';
        const thumbnail = meta(html, 'og:image');
        const video = meta(html, 'og:video') || meta(html, 'og:video:url') || meta(html, 'twitter:player:stream');
        const image = meta(html, 'og:image:secure_url') || thumbnail;
        const downloadUrl = video || image;
        if (!downloadUrl || !/^https?:\/\//i.test(downloadUrl)) return { status: false, error: 'Pinterest did not expose a downloadable media URL for this pin.' };
        return { status: true, title, thumbnail: thumbnail || image, downloadUrl, quality: video ? 'Original video' : 'Image' };
    } catch (error) {
        return { status: false, error: error.response?.status === 404 ? 'Pinterest pin not found' : 'Unable to retrieve this Pinterest pin' };
    }
}
module.exports = { getPinterestVideo, isValidPinterestUrl };
