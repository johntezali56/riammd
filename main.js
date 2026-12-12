'use strict';

const settings = require('./settings');
const {
    pluginMap,
    loadPlugins,
    dispatchEvent,
} = require('./lib/pluginLoader');

const pluginLoader = require('./lib/pluginLoader');

let pluginsLoaded = false;

function ensurePluginsLoaded() {
    if (pluginsLoaded) return;

    loadPlugins();
    pluginsLoaded = true;
}

function unwrapMessageContent(content) {
    let current = content || {};

    for (let depth = 0; depth < 8; depth += 1) {
        const nested =
            current.ephemeralMessage?.message ||
            current.viewOnceMessage?.message ||
            current.viewOnceMessageV2?.message ||
            current.viewOnceMessageV2Extension?.message ||
            current.documentWithCaptionMessage?.message;

        if (!nested) break;
        current = nested;
    }

    return current;
}

function getMessageText(message) {
    const content = unwrapMessageContent(message?.message);

    return (
        content.conversation ||
        content.extendedTextMessage?.text ||
        content.imageMessage?.caption ||
        content.videoMessage?.caption ||
        content.documentMessage?.caption ||
        content.buttonsResponseMessage?.selectedButtonId ||
        content.listResponseMessage?.singleSelectReply?.selectedRowId ||
        content.templateButtonReplyMessage?.selectedId ||
        ''
    ).trim();
}

function getSenderId(message, chatId) {
    const key = message?.key || {};

    if (chatId.endsWith('@g.us')) {
        return (
            key.participantAlt ||
            key.participant ||
            key.remoteJidAlt ||
            key.remoteJid ||
            ''
        );
    }

    return key.remoteJidAlt || key.remoteJid || '';
}

function getMentionedJids(message) {
    const content = unwrapMessageContent(message?.message);

    return (
        content.extendedTextMessage?.contextInfo?.mentionedJid ||
        content.imageMessage?.contextInfo?.mentionedJid ||
        content.videoMessage?.contextInfo?.mentionedJid ||
        []
    );
}

function isOwner(senderId, message, socket) {
    if (message?.key?.fromMe) return true;

    try {
        const { hasOwnerPrivileges } = require('./plugins/sudo');

        return hasOwnerPrivileges(
            senderId,
            message,
            socket?.user?.id,
            socket?._sessionNumber
        );
    } catch (error) {
        console.error('[core] Could not verify owner privileges:', error.message);
        return false;
    }
}

function parseCommand(userMessage, prefix) {
    if (!prefix || !userMessage.startsWith(prefix)) return null;

    const commandLine = userMessage.slice(prefix.length).trim();
    if (!commandLine) return null;

    const [command, ...args] = commandLine.split(/\s+/);

    return {
        command: command.toLowerCase(),
        args,
        query: args.join(' '),
    };
}

function createMessageContext(socket, message, chatId, userMessage) {
    const senderId = getSenderId(message, chatId);
    const isGroup = chatId.endsWith('@g.us');

    return {
        sock: socket,
        chatId,
        message,
        userMessage,
        senderId,
        isGroup,
        isPrivate: !isGroup,
        isBot: message?.key?.isBot === true,
        isOwner: isOwner(senderId, message, socket),
        sessionNumber: socket?._sessionNumber ?? null,
        mentionedJids: getMentionedJids(message),
        effectivePrefix: settings.prefix || '.',
    };
}

async function startAutoPresence(socket, chatId, sessionNumber) {
    try {
        const { loadConfig } = require('./lib/config');
        const config = loadConfig(sessionNumber);
        const presence = String(config.AUTORECORD || '').toLowerCase() === 'true' ||
            String(config.AUTORECORDTYPE || '').toLowerCase() === 'true'
            ? 'recording'
            : String(config.AUTOTYPE || '').toLowerCase() === 'true'
                ? 'composing'
                : null;
        if (!presence) return null;
        if (typeof socket.sendPresenceUpdate !== 'function') {
            console.error('[presence] sendPresenceUpdate is unavailable on this Baileys socket.');
            return null;
        }
        const targetJid = chatId;
        try {
            await socket.sendPresenceUpdate(presence, targetJid);
            console.log('[presence] Sent ' + presence + ' to ' + targetJid);
        } catch (error) {
            console.error('[presence] Failed to send ' + presence + ' to ' + targetJid + ':', error.message);
            return null;
        }
        return async () => {
            try {
                await socket.sendPresenceUpdate('paused', targetJid);
                console.log('[presence] Paused presence for ' + targetJid);
            } catch (error) {
                console.error('[presence] Could not stop auto presence:', error.message);
            }
        };
    } catch (error) {
        console.error('[presence] Could not start auto presence:', error.message);
        return null;
    }
}

async function dispatchMessageEvents(socket, message, context) {
    // Do not block messages sent from the linked owner device here.
    // executeCommand() already identifies fromMe messages as owner commands.
    if (context.isGroup) {
        await dispatchEvent('message.group', context);

        if (context.userMessage) {
            await dispatchEvent('message.group_text', context);
        }

        return;
    }

    await dispatchEvent('message.dm', context);
}

async function executeCommand(socket, message, context) {
    const parsed = parseCommand(
        context.userMessage,
        context.effectivePrefix
    );

    if (!parsed) return;

    const registeredCommand = pluginMap.get(parsed.command);
    if (!registeredCommand) return;

    const { loadConfig } = require('./lib/config');
    const botConfig = loadConfig(context.sessionNumber);
    const currentMode = String(
        process.env.COMMAND_MODE || botConfig.BOT_MODE || settings.commandMode || 'public'
    ).toLowerCase();

    if (currentMode === 'private' && !context.isOwner) {
        return;
    }

    const { handler, meta } = registeredCommand;
    const commandContext = {
        ...context,
        c: parsed.command,
        command: parsed.command,
        args: parsed.args,
        query: parsed.query,
        commandMeta: meta,
    };

    try {
        await handler(
            socket,
            context.chatId,
            message,
            parsed.args,
            parsed.query,
            commandContext
        );
    } catch (error) {
        console.error(
            `[command: ${parsed.command}] execution failed:`,
            error
        );

        await socket.sendMessage(context.chatId, {
            text: 'An error occurred while running that command.',
        });
    }
}

async function handleMessages(socket, update) {
    ensurePluginsLoaded();

    const messages = Array.isArray(update?.messages)
        ? update.messages
        : [];

    for (const message of messages) {
        if (!message?.message || !message?.key?.remoteJid) continue;

        const chatId = message.key.remoteJid;
        if (chatId === 'status@broadcast') {
            await dispatchEvent('status', { sock: socket, status: { messages: [message], key: message.key } });
            continue;
        }
        const userMessage = getMessageText(message);
        const parsedCommand = parseCommand(userMessage, settings.prefix || '.');
        console.log(
            `[core] Message accepted: fromMe=${Boolean(message.key.fromMe)} chat=${chatId} command=${parsedCommand?.command || 'none'}`
        );
        const context = createMessageContext(
            socket,
            message,
            chatId,
            userMessage
        );

        const stopPresence = await startAutoPresence(socket, chatId, context.sessionNumber);
        try {
            await dispatchMessageEvents(socket, message, context);
            await executeCommand(socket, message, context);
        } catch (error) {
            console.error('[messages] Failed to process message:', error);
        } finally {
            if (stopPresence) {
                // Keep the selected presence visible long enough for WhatsApp
                // clients to render it consistently (typing OR recording).
                await new Promise(resolve => setTimeout(resolve, 7000));
                await stopPresence();
            }
        }
    }
}

async function handleGroupParticipantUpdate(socket, update) {
    ensurePluginsLoaded();

    await dispatchEvent('group_update', {
        sock: socket,
        id: update?.id,
        participants: update?.participants || [],
        action: update?.action,
        author: update?.author,
        sessionNumber: socket?._sessionNumber ?? null,
    });
}

ensurePluginsLoaded();

module.exports = handleMessages;
module.exports.handleMessages = handleMessages;
module.exports.handleGroupParticipantUpdate = handleGroupParticipantUpdate;
module.exports.getMessageText = getMessageText;
module.exports.parseCommand = parseCommand;
module.exports.pluginLoader = pluginLoader;
