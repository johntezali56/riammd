// Migrated from commands/clear.js

async function clearCommand(sock, chatId, message) {
    try {
        // Clear the chat and include the .clear command itself in the clear request.
        const lastMessages = message?.key ? [{
            key: message.key,
            messageTimestamp: Number(message.messageTimestamp) || Math.floor(Date.now() / 1000),
        }] : [];

        if (typeof sock.chatModify !== 'function') {
            throw new Error('This WhatsApp connection does not support chat clearing.');
        }

        await sock.chatModify({ clear: true, lastMessages }, chatId);

        await sock.sendMessage(chatId, {
            text: '╭─❏ 「 CHAT CLEARED 」\n' +
                '│ This chat was cleared from the linked bot account.\n' +
                '╰───────────────\n' +
                '> 𝐑𝐢𝐚𝐦𝐌𝐃',
        });
    } catch (error) {
        console.error('Error clearing messages:', error);
        await sock.sendMessage(chatId, {
            text: '❌ Unable to clear this chat. ' + (error?.message || ''),
        });
    }
}

const { bot } = require('../lib/pluginLoader');

bot({
    command: ['clear', 'clr', 'clearchat'],
    description: 'Clear the current chat from the linked WhatsApp account',
    category: 'owner',
}, async (sock, chatId, message) => {
    await clearCommand(sock, chatId, message);
});
