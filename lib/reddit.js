const axios = require('axios');
const client = axios.create({
    timeout: 15000, maxRedirects: 5, maxContentLength: 2 * 1024 * 1024,
    headers: { 'User-Agent': 'Riam-md/1.0 (WhatsApp media helper)', Accept: 'application/json' }
});
function isValidRedditUrl(value) {
    try { return ['reddit.com', 'www.reddit.com', 'old.reddit.com', 'new.reddit.com', 'redd.it', 'www.redd.it'].includes(new URL(value).hostname.toLowerCase()); }
    catch { return false; }
}
function selectPost(payload) {
    const listing = Array.isArray(payload) ? payload[0]?.data?.children : payload?.data?.children;
    let post = listing?.[0]?.data;
    if (post?.crosspost_parent_list?.[0]) post = post.crosspost_parent_list[0];
    return post || null;
}
async function getRedditMedia(inputUrl) {
    if (!isValidRedditUrl(inputUrl)) return { status: false, error: 'Invalid Reddit URL' };
    try {
        const cleanUrl = inputUrl.split('?')[0].replace(/\/$/, '');
        const response = await client.get(cleanUrl + '.json', { params: { raw_json: 1 } });
        const post = selectPost(response.data);
        if (!post) return { status: false, error: 'Reddit post not found' };
        const video = post.secure_media?.reddit_video?.fallback_url || post.media?.reddit_video?.fallback_url || post.preview?.reddit_video_preview?.fallback_url;
        let image = post.url_overridden_by_dest || post.url || '';
        if (post.preview?.images?.[0]?.source?.url) image = post.preview.images[0].source.url.replace(/&amp;/g, '&');
        if (/\.(?:jpg|jpeg|png|gif|webp)(?:\?|$)/i.test(image) || post.post_hint === 'image') {
            return { status: true, title: post.title || 'Reddit image', url: image, mediaType: 'image' };
        }
        if (video) return { status: true, title: post.title || 'Reddit video', url: video.replace(/&amp;/g, '&'), mediaType: 'video' };
        if (image && /^https?:\/\//i.test(image) && !/reddit\.com\//i.test(image)) return { status: true, title: post.title || 'Reddit media', url: image, mediaType: 'image' };
        return { status: false, error: 'This Reddit post does not contain a supported image or video.' };
    } catch (error) {
        return { status: false, error: error.response?.status === 404 ? 'Reddit post not found' : 'Unable to retrieve this Reddit post' };
    }
}
module.exports = { getRedditMedia, isValidRedditUrl };
