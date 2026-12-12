'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const util = require('util');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { bot, getPlugins } = require('../../lib/pluginLoader');
const { hasOwnerPrivileges } = require('../plugin_manage');

const execFileAsync = promisify(execFile);
const ROOT = path.join(__dirname, '../..');
const ENV_FILE = path.join(ROOT, '.env');
const ALLOWED_ENV = new Set([
  'BOT_NAME', 'BOT_OWNER', 'PACK_NAME', 'PACK_AUTHOR',
  'PREFIX', 'TIMEZONE', 'COMMAND_MODE',
  'AUTO_STATUS_REACT', 'AUTO_STATUS_REPLY', 'AUTO_STATUS_MSG',
  'AUTOREAD', 'AUTOTYPE', 'AUTORECORD', 'AUTORECORDTYPE',
]);

function isOwner(sock, message, ctx) {
  return hasOwnerPrivileges(
    String(ctx?.senderId || ''),
    message,
    sock.user?.id || null,
    ctx?.sessionNumber || sock._sessionNumber || null
  );
}

function getCode(message, query) {
  const quoted = message?.message?.extendedTextMessage?.contextInfo?.quotedMessage || {};
  const code = quoted.conversation ||
    quoted.extendedTextMessage?.text ||
    quoted.imageMessage?.caption ||
    quoted.videoMessage?.caption ||
    quoted.documentMessage?.caption;
  return String(code || query || '').trim();
}

async function ownerGate(sock, chatId, message, ctx) {
  if (isOwner(sock, message, ctx)) return true;
  await sock.sendMessage(chatId, { text: '⛔ This developer command is restricted to the bot owner.' });
  return false;
}

bot({
  command: ['run-js', 'runjs', 'eval'],
  description: 'Run a JavaScript snippet in a restricted owner-only context',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await ownerGate(sock, chatId, message, ctx))) return;
  const code = getCode(message, query);
  if (!code) {
    return sock.sendMessage(chatId, { text: 'Reply to JavaScript code or use .run-js <code>.' });
  }

  const output = [];
  const capture = (...values) => output.push(values.map(value =>
    typeof value === 'string' ? value : util.inspect(value, { depth: 3, maxArrayLength: 30 })
  ).join(' '));

  try {
    const sandbox = {
      console: { log: capture, info: capture, warn: capture, error: capture },
      print: capture,
      Math, JSON, Date, Number, String, Boolean, Array, Object,
      RegExp, Map, Set, BigInt, Intl,
    };
    const context = vm.createContext(sandbox, {
      codeGeneration: { strings: false, wasm: false },
    });
    const result = vm.runInContext(code, context, {
      timeout: 1200,
      displayErrors: true,
    });
    if (result !== undefined) output.push(util.inspect(result, { depth: 3, maxArrayLength: 30 }));
    const response = output.join('\n').slice(0, 12000) || '(No output)';
    await sock.sendMessage(chatId, { text: '🧪 *JavaScript result*\n\n' + response });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ JavaScript error: ' + String(error.message || error).slice(0, 3000) });
  }
});

bot({
  command: ['run-py', 'python'],
  description: 'Run Python code (owner only; requires python3 on the host)',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await ownerGate(sock, chatId, message, ctx))) return;
  const code = getCode(message, query);
  if (!code) {
    return sock.sendMessage(chatId, { text: 'Reply to Python code or use .run-py <code>.' });
  }

  try {
    const result = await execFileAsync('python3', ['-c', code], {
      cwd: ROOT,
      timeout: 10000,
      maxBuffer: 128 * 1024,
      windowsHide: true,
    });
    const output = (result.stdout || result.stderr || '(No output)').slice(0, 12000);
    await sock.sendMessage(chatId, { text: '🐍 *Python result*\n\n' + output });
  } catch (error) {
    const detail = error.stderr || error.stdout || error.message || String(error);
    await sock.sendMessage(chatId, { text: '❌ Python execution failed: ' + String(detail).slice(0, 4000) });
  }
});

bot({
  command: ['getfunc'],
  description: 'Find and export the source file containing a named function',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await ownerGate(sock, chatId, message, ctx))) return;
  const name = String(query || '').trim();
  if (!/^[A-Za-z_$][\w$]{0,79}$/.test(name)) {
    return sock.sendMessage(chatId, { text: 'Usage: .getfunc <functionName>' });
  }

  const files = [...new Set(getPlugins().map(item => item.file).filter(Boolean))];
  const patterns = [
    new RegExp('function\\s+' + name.replace(/[$]/g, '\\$&') + '\\s*\\('),
    new RegExp('(?:const|let|var)\\s+' + name.replace(/[$]/g, '\\$&') + '\\s*='),
    new RegExp(name.replace(/[$]/g, '\\$&') + '\\s*[:=]\\s*(?:async\\s*)?function'),
  ];

  for (const file of files) {
    try {
      const source = fs.readFileSync(file, 'utf8');
      if (!patterns.some(pattern => pattern.test(source))) continue;
      await sock.sendMessage(chatId, {
        document: Buffer.from(source, 'utf8'),
        fileName: path.basename(file),
        mimetype: 'application/javascript',
        caption: '🔎 Function match: ' + name + '\nFile: ' + path.relative(ROOT, file),
      });
      return;
    } catch (_) {}
  }

  await sock.sendMessage(chatId, { text: '❌ No loaded plugin contains a function named ' + name + '.' });
});

bot({
  command: ['setenv'],
  description: 'Set an approved non-secret environment option for the next restart',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await ownerGate(sock, chatId, message, ctx))) return;
  const match = String(query || '').match(/^([A-Z][A-Z0-9_]*)\s+([\s\S]+)$/);
  if (!match) {
    return sock.sendMessage(chatId, {
      text: 'Usage: .setenv <KEY> <value>\nAllowed: ' + [...ALLOWED_ENV].join(', '),
    });
  }

  const key = match[1];
  const value = match[2].trim();
  if (!ALLOWED_ENV.has(key)) {
    return sock.sendMessage(chatId, { text: '❌ That environment key is not permitted.' });
  }
  if (!value || /[\r\n]/.test(value)) {
    return sock.sendMessage(chatId, { text: '❌ Provide a single-line value.' });
  }
  if (key === 'COMMAND_MODE' && !['public', 'private'].includes(value.toLowerCase())) {
    return sock.sendMessage(chatId, { text: '❌ COMMAND_MODE must be public or private.' });
  }

  try {
    const lines = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/) : [];
    const index = lines.findIndex(line => line.trim().startsWith(key + '='));
    const entry = key + '=' + JSON.stringify(value);
    if (index >= 0) lines[index] = entry;
    else lines.push(entry);
    fs.writeFileSync(ENV_FILE, lines.filter((line, i) => i < lines.length - 1 || line !== '').join('\n') + '\n', 'utf8');
    await sock.sendMessage(chatId, {
      text: '✅ *Environment updated*\n' + key + ' = ' + value + '\n\nRestart Riam-MD for the change to take effect.',
    });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Could not update .env: ' + error.message });
  }
});


bot({
  command: ['encrypt'],
  description: 'Obfuscate JavaScript source (owner only)',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await ownerGate(sock, chatId, message, ctx))) return;
  const code = getCode(message, query);
  if (!code) return sock.sendMessage(chatId, { text: 'Reply to JavaScript source or use .encrypt <code>.' });
  if (code.length > 20000) return sock.sendMessage(chatId, { text: '❌ Source is too large. Maximum: 20,000 characters.' });

  try {
    const { obfuscate } = require('js-confuser');
    const result = await obfuscate(code, { target: 'node', preset: 'high' });
    const output = typeof result === 'string' ? result : result?.code;
    if (!output) throw new Error('The obfuscator returned no source.');
    await sock.sendMessage(chatId, {
      document: Buffer.from(output, 'utf8'),
      fileName: 'riam-obfuscated.js',
      mimetype: 'application/javascript',
      caption: '🔐 JavaScript obfuscation complete.',
    });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Encryption failed: ' + String(error.message || error).slice(0, 2500) });
  }
});

bot({
  command: ['run-c', 'run-c++', 'run-java'],
  description: 'Compile and run C, C++, or Java code (owner only)',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await ownerGate(sock, chatId, message, ctx))) return;
  const code = getCode(message, query);
  if (!code) return sock.sendMessage(chatId, { text: 'Reply to source code or use .run-c / .run-c++ / .run-java <code>.' });
  if (code.length > 16000) return sock.sendMessage(chatId, { text: '❌ Source is too large. Maximum: 16,000 characters.' });

  const os = require('os');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'riam-compile-'));
  const command = String(ctx.command || ctx.c || '').toLowerCase();
  const isCpp = command === 'run-c++';
  const isJava = command === 'run-java';
  const sourcePath = path.join(tempDir, isJava ? 'Main.java' : (isCpp ? 'main.cpp' : 'main.c'));
  const outputPath = path.join(tempDir, process.platform === 'win32' ? 'main.exe' : 'main');

  try {
    fs.writeFileSync(sourcePath, code, 'utf8');
    if (isJava) {
      await execFileAsync('javac', ['Main.java'], { cwd: tempDir, timeout: 15000, maxBuffer: 128 * 1024 });
      const result = await execFileAsync('java', ['-cp', tempDir, 'Main'], { cwd: tempDir, timeout: 8000, maxBuffer: 128 * 1024 });
      await sock.sendMessage(chatId, { text: '☕ *Java output*\n\n' + (result.stdout || result.stderr || '(No output)').slice(0, 10000) });
    } else {
      const compiler = isCpp ? 'g++' : 'gcc';
      await execFileAsync(compiler, [sourcePath, '-O0', '-o', outputPath], { cwd: tempDir, timeout: 15000, maxBuffer: 128 * 1024 });
      const result = await execFileAsync(outputPath, [], { cwd: tempDir, timeout: 8000, maxBuffer: 128 * 1024 });
      await sock.sendMessage(chatId, { text: (isCpp ? '⚙️ *C++ output*' : '⚙️ *C output*') + '\n\n' + (result.stdout || result.stderr || '(No output)').slice(0, 10000) });
    }
  } catch (error) {
    const detail = error.stderr || error.stdout || error.message || String(error);
    await sock.sendMessage(chatId, { text: '❌ Compile/run failed: ' + String(detail).slice(0, 3500) });
  } finally {
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (_) {}
  }
});

bot({
  command: ['shell'],
  description: 'Run an approved server diagnostic (owner only)',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await ownerGate(sock, chatId, message, ctx))) return;
  const diagnostics = {
    pwd: ['pwd', []],
    disk: ['df', ['-h']],
    memory: ['free', ['-m']],
    uptime: ['uptime', []],
    node: ['node', ['--version']],
    npm: ['npm', ['--version']],
    system: ['uname', ['-a']],
    files: ['ls', ['-lah']],
  };
  const key = String(query || '').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(diagnostics, key)) {
    return sock.sendMessage(chatId, {
      text: 'Usage: .shell <diagnostic>\n\nAvailable: ' + Object.keys(diagnostics).join(', ') +
        '\n\nArbitrary shell commands are disabled.',
    });
  }
  try {
    const [file, commandArgs] = diagnostics[key];
    const result = await execFileAsync(file, commandArgs, {
      cwd: ROOT, timeout: 8000, maxBuffer: 64 * 1024, windowsHide: true,
    });
    await sock.sendMessage(chatId, { text: '🖥️ *' + key.toUpperCase() + '*\n\n' + (result.stdout || result.stderr || '(No output)').slice(0, 9000) });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Diagnostic failed: ' + String(error.message || error).slice(0, 2000) });
  }
});
