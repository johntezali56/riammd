const axios = require("axios");
const path = require("path");
const { downloadMediaMessage } = require("@whiskeysockets/baileys");
const { bot } = require("../lib/pluginLoader");

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "mistralai/mistral-small-3.2-24b-instruct:free";
const MAX_MEDIA_BYTES = 12 * 1024 * 1024;
const DEFAULT_FOOTER = "> ◈ ━━ *RIAM AI* ━━ ◈";

function getApiKey() {
    return process.env.OPENROUTER_API_KEY ||
        global.APIKeys?.openrouter ||
        "";
}

function unwrapMessage(message) {
    let current = message?.message || {};
    for (let i = 0; i < 8; i++) {
        const nested = current.ephemeralMessage?.message ||
            current.viewOnceMessage?.message ||
            current.viewOnceMessageV2?.message ||
            current.documentWithCaptionMessage?.message;
        if (!nested) break;
        current = nested;
    }
    return current;
}

function getQuotedMessage(message) {
    const content = unwrapMessage(message);
    const context = content.extendedTextMessage?.contextInfo ||
        content.imageMessage?.contextInfo ||
        content.videoMessage?.contextInfo ||
        content.documentMessage?.contextInfo;
    if (!context?.quotedMessage) return null;
    return {
        key: {
            remoteJid: message.key.remoteJid,
            id: context.stanzaId,
            participant: context.participant,
            fromMe: false
        },
        message: context.quotedMessage
    };
}

function getMediaType(message) {
    const content = unwrapMessage(message);
    if (content.imageMessage) return { type: "image_url", mime: content.imageMessage.mimetype || "image/jpeg" };
    if (content.videoMessage) return { type: "video_url", mime: content.videoMessage.mimetype || "video/mp4" };
    return null;
}

function getGroqKey() {
    return process.env.GROQ_API_KEY ||
        (global.APIKeys?.groq && global.APIKeys.groq !== "888" ? global.APIKeys.groq : "");
}

async function processWithGroq(messages) {
    const apiKey = getGroqKey();
    if (!apiKey) throw new Error("Groq API key missing. Set GROQ_API_KEY in the hosting environment or global.APIKeys.groq.");

    const response = await axios.post("https://api.groq.com/openai/v1/chat/completions", {
        model: "llama-3.1-8b-instant",
        messages,
        max_tokens: 4096,
        temperature: 0.7
    }, {
        headers: {
            Authorization: "Bearer " + apiKey,
            "Content-Type": "application/json"
        },
        timeout: 60000,
        maxBodyLength: 16 * 1024 * 1024
    });

    const answer = response.data?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
        throw new Error("Groq returned an empty response.");
    }
    return answer.trim();
}

async function processWithAI(messages) {
    try {
        return await processWithMistral(messages);
    } catch (mistralError) {
        console.error("[riamai] OpenRouter/Mistral failed; trying Groq:", mistralError.message);
        try {
            return await processWithGroq(messages);
        } catch (groqError) {
            console.error("[riamai] Groq fallback failed:", groqError.response?.data || groqError.message);
            throw new Error("Both AI providers failed. Mistral: " + mistralError.message + " | Groq: " + groqError.message);
        }
    }
}

async function processWithMistral(messages) {
    const apiKey = getApiKey();
    if (!apiKey) throw new Error("OpenRouter API key missing. Set OPENROUTER_API_KEY in the hosting environment.");

    try {
        const response = await axios.post(OPENROUTER_URL, {
            model: MODEL,
            messages,
            max_tokens: 4096,
            temperature: 0.7
        }, {
            headers: {
                Authorization: "Bearer " + apiKey,
                "Content-Type": "application/json",
                "HTTP-Referer": "https://github.com/johntezali56/riammd",
                "X-Title": "Riam-MD"
            },
            timeout: 60000,
            maxBodyLength: 16 * 1024 * 1024
        });

        const answer = response.data?.choices?.[0]?.message?.content;
        if (typeof answer !== "string" || !answer.trim()) {
            throw new Error("OpenRouter returned an empty response.");
        }
        return answer.trim();
    } catch (error) {
        const detail = error.response?.data?.error?.message ||
            error.response?.data?.message ||
            error.message;
        console.error("[riamai] OpenRouter error:", error.response?.data || error.message);
        throw new Error(detail || "Mistral AI request failed.");
    }
}

function extractJson(text) {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenced?.[1]) {
        try { return JSON.parse(fenced[1]); } catch (_) {}
    }
    const first = text.indexOf("{");
    const last = text.lastIndexOf("}");
    if (first >= 0 && last > first) {
        try { return JSON.parse(text.slice(first, last + 1)); } catch (_) {}
    }
    return null;
}

function normalizeButtons(buttons) {
    if (!Array.isArray(buttons)) return [];
    return buttons.slice(0, 3).filter(button =>
        button && ["cta_url", "cta_copy", "quick_reply"].includes(button.name)
    ).map(button => ({
        ...button,
        buttonParamsJson: typeof button.buttonParamsJson === "string"
            ? button.buttonParamsJson
            : JSON.stringify(button.buttonParamsJson || {})
    }));
}

function normalizeCarousel(data) {
    let carousel = data?.carousel || null;
    if (!carousel && data?.interactive) {
        const legacy = data.interactive;
        const oldButtons = legacy.buttons || {};
        const buttons = [];
        for (const item of oldButtons.url || []) buttons.push({
            name: "cta_url",
            buttonParamsJson: JSON.stringify({ display_text: item[0], url: item[1] })
        });
        for (const item of oldButtons.copy || []) buttons.push({
            name: "cta_copy",
            buttonParamsJson: JSON.stringify({ display_text: item[0], copy_code: item[1] })
        });
        for (const item of oldButtons.reply || []) buttons.push({
            name: "quick_reply",
            buttonParamsJson: JSON.stringify({ display_text: item[0], id: item[1] })
        });
        carousel = {
            text: legacy.text || "",
            cards: [{
                title: legacy.text || "",
                body: legacy.footer || "",
                image: legacy.image ? { url: legacy.image } : undefined,
                buttons
            }]
        };
    }

    if (!carousel || !Array.isArray(carousel.cards) || !carousel.cards.length) return null;
    return {
        text: String(carousel.text || ""),
        cards: carousel.cards.slice(0, 10).map(card => ({
            ...card,
            buttons: normalizeButtons(card.buttons),
            footer: card.footer || DEFAULT_FOOTER
        }))
    };
}

async function sendAIResult(sock, chatId, message, result) {
    const parsed = extractJson(result);
    const carousel = normalizeCarousel(parsed);
    if (!carousel) {
        return sock.sendMessage(chatId, {
            text: result + "\n" + DEFAULT_FOOTER
        }, { quoted: message });
    }

    // Send the native WhatsApp cards payload supported by the configured Baileys fork.
    return sock.sendMessage(chatId, {
        text: carousel.text,
        title: "",
        footer: "",
        cards: carousel.cards
    }, { quoted: message });
}

async function riamAICommand(sock, chatId, message, args, query) {
    const prompt = String(query || "").trim();
    const quoted = getQuotedMessage(message);
    const media = quoted ? getMediaType(quoted) : null;

    if (!prompt && !media) {
        return sock.sendMessage(chatId, {
            text: "╭─『 🤖 *RIAM AI* 』\n" +
                "├ Usage: .riamai <question>\n" +
                "├ Or reply to an image/video with .riamai <question>\n" +
                "├ Example: .riamai Explain this image\n" +
                "│\n" +
                "├ Supports: text and image/video attachments\n" +
                "├ Model: Mistral Small 3.2 (OpenRouter)\n" +
                "╰───────────◈"
        }, { quoted: message });
    }

    const apiKey = getApiKey();
    if (!apiKey) {
        return sock.sendMessage(chatId, {
            text: "❌ OpenRouter key is not configured. Add OPENROUTER_API_KEY to the server environment, then restart Riam-MD."
        }, { quoted: message });
    }

    let stopPresence = false;
    try {
        await sock.sendMessage(chatId, { react: { text: "🌑", key: message.key } });
        if (typeof sock.sendPresenceUpdate === "function") {
            await sock.sendPresenceUpdate("composing", chatId);
            stopPresence = true;
        }

        const userPrompt = prompt || "Describe the attached media in detail.";
        const instructions =
            "You are Riam AI, an assistant integrated into WhatsApp. Reply primarily in Italian, " +
            "unless the user writes in another language. Be concise and direct. Use WhatsApp formatting " +
            "for ordinary text. For answers involving lists, links, choices or actions, return ONLY valid " +
            "JSON in this shape: {\"carousel\":{\"text\":\"optional heading\",\"cards\":[{\"title\":\"Card title\",\"body\":\"Card description\",\"image\":{\"url\":\"https://... optional\"},\"buttons\":[{\"name\":\"cta_url\",\"buttonParamsJson\":\"{\\\"display_text\\\":\\\"Open\\\",\\\"url\\\":\\\"https://example.com\\\"}\"}]}]}}. " +
            "Button names: cta_url, cta_copy, quick_reply. buttonParamsJson must be a JSON string. " +
            "Do not invent links. For normal conversational answers, return plain text. " +
            "User request: " + userPrompt;

        let content = instructions;
        if (media) {
            const buffer = await downloadMediaMessage(
                quoted,
                "buffer",
                {},
                { logger: require("pino")({ level: "silent" }), reuploadRequest: sock.updateMediaMessage }
            );
            if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error("Could not download the quoted media.");
            if (buffer.length > MAX_MEDIA_BYTES) throw new Error("Media is larger than the 12 MB limit for this command.");
            const dataUrl = "data:" + media.mime + ";base64," + buffer.toString("base64");
            content = [
                { type: "text", text: instructions },
                { type: media.type, [media.type]: { url: dataUrl } }
            ];
        }

        const result = await processWithAI([{ role: "user", content }]);
        await sendAIResult(sock, chatId, message, result);
        await sock.sendMessage(chatId, { react: { text: "🤖", key: message.key } });
    } catch (error) {
        console.error("[riamai] Handler failed:", error);
        await sock.sendMessage(chatId, { react: { text: "❌", key: message.key } }).catch(() => {});
        await sock.sendMessage(chatId, {
            text: "╭─『 ❌ *RIAM AI ERROR* 』\n" +
                "├ " + String(error.message || "Request failed").slice(0, 700) + "\n" +
                "╰──────────────────◈"
        }, { quoted: message });
    } finally {
        if (stopPresence) {
            await sock.sendPresenceUpdate("paused", chatId).catch(() => {});
        }
    }
}

bot({
    command: ["riamai"],
    description: "Chat with Riam AI using Mistral via OpenRouter; supports quoted media",
    category: "ai"
}, riamAICommand);
