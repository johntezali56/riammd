const jimp = require('jimp');
const { createJimp } = require('@jimp/core');

let webpJimpPromise;
async function getWebpJimp() {
    if (!webpJimpPromise) {
        webpJimpPromise = import('@jimp/wasm-webp').then(({ default: webp }) =>
            createJimp({ formats: [...jimp.defaultFormats, webp], plugins: jimp.defaultPlugins })
        );
    }
    return webpJimpPromise;
}
module.exports = {
    Jimp: jimp.Jimp,
    loadFont: jimp.loadFont,
    measureText: jimp.measureText,
    fonts: require('jimp/fonts'),
    getWebpJimp
};
