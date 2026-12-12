const RAPID_KEY = "c9d9e589b3mshc7eecec96ccc03ep126bb1jsnbd4082441abd";
const NF_HOST = "netflix54.p.rapidapi.com";
const { bot } = require("../lib/pluginLoader");

async function fetchNF(endpoint) {
    try {
        const response = await fetch("https://" + NF_HOST + "/" + endpoint, {
            headers: {
                "x-rapidapi-key": RAPID_KEY,
                "x-rapidapi-host": NF_HOST
            },
            signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) {
            const body = await response.text().catch(() => "");
            throw new Error("RapidAPI HTTP " + response.status + (body ? ": " + body.slice(0, 180) : ""));
        }
        return await response.json();
    } catch (error) {
        console.error("[netflix] API request failed:", error.message);
        return null;
    }
}

function getTypeEmoji(type) {
    if (type === "show") return "📺";
    return "🎬";
}

function getTipoLabel(type) {
    if (type === "show") return "Serie TV";
    if (type === "movie") return "Film";
    return type || "N/D";
}

function getText(message) {
    return message.message?.conversation ||
        message.message?.extendedTextMessage?.text ||
        message.message?.imageMessage?.caption ||
        message.message?.videoMessage?.caption || "";
}

function getTitles(data) {
    return Array.isArray(data?.titles) ? data.titles : [];
}

async function netflixCommand(sock, chatId, message, args, query) {
    const input = String(query || args?.join(" ") || "").trim();
    const parts = input.split(/\s+/);
    const cmd = (parts.shift() || "").toLowerCase();
    const titolo = parts.join(" ");

    if (!cmd) {
        return sock.sendMessage(chatId, {
            text: "🎬 *COMANDI NETFLIX 888*\n\n" +
                "• .netflix cerca [titolo]\n  Cerca film o serie\n\n" +
                "• .netflix info [titolo]\n  Trama, cast, rating\n\n" +
                "• .netflix episodi [titolo]\n  Lista episodi serie"
        }, { quoted: message });
    }

    if (!["cerca", "info", "episodi"].includes(cmd)) {
        return sock.sendMessage(chatId, {
            text: "🎬 *COMANDI NETFLIX 888*\n• .netflix cerca [titolo]\n• .netflix info [titolo]\n• .netflix episodi [titolo]"
        }, { quoted: message });
    }

    if (!titolo) {
        const usage = cmd === "cerca" ? ".netflix cerca Stranger Things" :
            cmd === "info" ? ".netflix info Breaking Bad" :
            ".netflix episodi Squid Game";
        return sock.sendMessage(chatId, {
            text: "❌ Specifica un titolo!\nEs: *" + usage + "*"
        }, { quoted: message });
    }

    const progress = cmd === "cerca" ? "🔍 Cerco *" + titolo + "* su Netflix..." :
        cmd === "info" ? "🔍 Cerco info su *" + titolo + "*..." :
        "🔍 Cerco episodi di *" + titolo + "*...";
    await sock.sendMessage(chatId, { text: progress }, { quoted: message });

    const search = await fetchNF("search/?query=" + encodeURIComponent(titolo) + "&offset=0&limit=" + (cmd === "cerca" ? "10" : "3") + "&lang=en");
    const titles = getTitles(search);
    if (!titles.length) {
        return sock.sendMessage(chatId, {
            text: search ? "❌ Nessun risultato trovato." : "❌ Netflix API request failed. Check the RapidAPI key, subscription and endpoint."
        }, { quoted: message });
    }

    if (cmd === "cerca") {
        let testo = "🔍 *Risultati per:* " + titolo + "\n━━━━━━━━━━━━━━━━━━━━━━";
        for (const item of titles.slice(0, 8)) {
            const id = item.summary?.id;
            const tipo = item.summary?.type;
            const nome = item.jawSummary?.title || item.title || "N/D";
            const generi = item.jawSummary?.genres?.map(g => g.name).join(", ") || "N/D";
            const rating = item.jawSummary?.maturity?.rating?.value || "";
            testo += "\n" + getTypeEmoji(tipo) + " *" + nome + "*\n" +
                getTipoLabel(tipo) + " | " + rating + "\n🎭 " + generi +
                "\n🆔 " + (id || "N/D") + "\n━━━━━━━━━━━━━━━━━━━━━━";
        }
        return sock.sendMessage(chatId, { text: testo }, { quoted: message });
    }

    const item = titles[0];
    const jaw = item.jawSummary || {};
    const id = item.summary?.id;
    const nome = jaw.title || item.title || titolo;
    const tipo = item.summary?.type;

    if (cmd === "info") {
        const trama = jaw.contextualSynopsis?.text || "N/D";
        const generi = jaw.genres?.map(g => g.name).join(", ") || "N/D";
        const cast = jaw.cast?.slice(0, 6).map(c => c.name).join(", ") || "N/D";
        const creators = jaw.creators?.map(c => c.name).join(", ") || "";
        const directors = jaw.directors?.map(d => d.name).join(", ") || "";
        const rating = jaw.maturity?.rating?.value || "N/D";
        const ratingDesc = jaw.maturity?.rating?.specificRatingReason || "";
        const tags = jaw.tags?.map(t => t.name).join(", ") || "";
        const isOriginal = item.summary?.isOriginal ? "🔴 Netflix Original" : "";

        let testo = "\n🎬 *INFO NETFLIX 888*\n" + getTypeEmoji(tipo) + " *" + nome + "* " + isOriginal +
            "\n" + getTipoLabel(tipo) + " | 🔞 " + rating +
            "\n\n📝 *Trama*\n" + trama.slice(0, 300) + (trama.length > 300 ? "..." : "") +
            "\n\n🎭 *Generi:* " + generi + "\n" +
            (tags ? "🏷 *Tags:* " + tags + "\n" : "") +
            (creators ? "🎬 *Creatore:* " + creators + "\n" : "") +
            (directors ? "🎬 *Regia:* " + directors + "\n" : "") +
            "👥 *Cast:* " + cast + "\n\n⚠️ " + ratingDesc +
            "\n🆔 ID: " + (id || "N/D") + "\n━━━━━━━━━━━━━━━━━━━━━━";
        return sock.sendMessage(chatId, { text: testo }, { quoted: message });
    }

    if (tipo !== "show") {
        return sock.sendMessage(chatId, {
            text: "❌ *" + nome + "* è un film, non ha episodi."
        }, { quoted: message });
    }

    if (!id) {
        return sock.sendMessage(chatId, { text: "❌ ID serie non disponibile." }, { quoted: message });
    }

    const data = await fetchNF("season/episodes/?ids=" + encodeURIComponent(id) + "&offset=0&limit=30&lang=en");
    const episodes = Array.isArray(data) ? data[0]?.episodes : data?.episodes;
    if (!episodes?.length) {
        return sock.sendMessage(chatId, {
            text: data ? "❌ Episodi non disponibili per questa serie." : "❌ Netflix API request failed while loading episodes."
        }, { quoted: message });
    }

    let testo = "📺 *" + nome + " — Episodi*\n━━━━━━━━━━━━━━━━━━━━━━";
    let currentStagione = "";
    for (const ep of episodes) {
        const stagione = ep.season ? "Stagione " + ep.season : "";
        const numEp = ep.episode || "?";
        const titoloEp = ep.title || "N/D";
        const durata = ep.runtime ? ep.runtime + "min" : "";
        if (stagione && stagione !== currentStagione) {
            currentStagione = stagione;
            testo += "\n📂 *" + stagione + "*";
        }
        testo += "\n• *" + numEp + ".* " + titoloEp + (durata ? " (" + durata + ")" : "");
    }
    return sock.sendMessage(chatId, { text: testo }, { quoted: message });
}

bot({
    command: ["netflix"],
    description: "Search Netflix titles, view details and list episodes",
    category: "search"
}, netflixCommand);
