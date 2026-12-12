const { bot } = require('../lib/pluginLoader');

bot({
  command: ['autotype', 'autotyping', 'autorecord', 'autorecording', 'autorecordtype'],
  description: 'Toggle automatic typing or recording presence',
  category: 'owner',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!message?.key?.fromMe) {
    await sock.sendMessage(chatId, { text: '❌ Owner only!' });
    return;
  }
  const { isButtonModeOn, sendButtonMessage } = require('../lib/buttonHelper');
  const { loadConfig, saveConfig } = require('../lib/config');
  const { getLang } = require('../lib/lang');
  const command = ctx.c.toLowerCase();
  const onOff = args[0]?.toLowerCase();
  const configKey = command.startsWith('autorecord')
    ? (command === 'autorecordtype' ? 'AUTORECORDTYPE' : 'AUTORECORD')
    : 'AUTOTYPE';

  if (!onOff || !['on', 'off'].includes(onOff)) {
    const usage = 'Usage: ' + ctx.effectivePrefix + command + ' on|off';
    if (isButtonModeOn()) {
      await sendButtonMessage(sock, chatId, {
        text: '⚙️ *' + command + '*\n\n' + getLang(sock).btn_select_option,
        footer: 'Riam-md 👑',
        buttons: [
          { id: ctx.effectivePrefix + command + ' on', text: getLang(sock).btn_turn_on },
          { id: ctx.effectivePrefix + command + ' off', text: getLang(sock).btn_turn_off },
        ],
      }, message);
    } else {
      await sock.sendMessage(chatId, { text: usage });
    }
    return;
  }
  const config = loadConfig(ctx.sessionNumber);
  config[configKey] = onOff === 'on' ? 'true' : 'false';
  saveConfig(config, ctx.sessionNumber);
  await sock.sendMessage(chatId, { text: '✅ ' + command + ' is now *' + onOff.toUpperCase() + '*' });
});
