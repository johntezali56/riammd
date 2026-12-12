'use strict';

const { bot } = require('../../lib/pluginLoader');

function calculate(source) {
  const tokens = source.match(/\d+(?:\.\d+)?|[()+\-*/%^]/g) || [];
  if (tokens.join('') !== source.replace(/\s+/g, '')) throw new Error('Invalid characters');
  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];

  function primary() {
    if (peek() === '+') { take(); return primary(); }
    if (peek() === '-') { take(); return -primary(); }
    if (peek() === '(') {
      take();
      const value = expression();
      if (take() !== ')') throw new Error('Missing closing parenthesis');
      return value;
    }
    const token = take();
    if (!token || !/^\d+(?:\.\d+)?$/.test(token)) throw new Error('Expected a number');
    return Number(token);
  }
  function power() {
    const left = primary();
    if (peek() === '^') { take(); return Math.pow(left, power()); }
    return left;
  }
  function term() {
    let value = power();
    while (['*', '/', '%'].includes(peek())) {
      const operator = take();
      const right = power();
      if ((operator === '/' || operator === '%') && right === 0) throw new Error('Division by zero');
      if (operator === '*') value *= right;
      if (operator === '/') value /= right;
      if (operator === '%') value %= right;
    }
    return value;
  }
  function expression() {
    let value = term();
    while (peek() === '+' || peek() === '-') {
      const operator = take();
      const right = term();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  }

  if (!tokens.length) throw new Error('Empty expression');
  const result = expression();
  if (position !== tokens.length || !Number.isFinite(result)) throw new Error('Invalid expression');
  return result;
}

bot({
  command: ['calc'],
  description: 'Evaluate a basic mathematical expression',
  category: 'toolkit',
}, async (sock, chatId, message, args = []) => {
  const expression = args.join(' ').trim();
  if (!expression) {
    await sock.sendMessage(chatId, { text: 'Usage: .calc <expression>\nExample: .calc (12 + 8) * 3' }, { quoted: message });
    return;
  }
  if (expression.length > 120) {
    await sock.sendMessage(chatId, { text: 'Expression is too long.' }, { quoted: message });
    return;
  }
  try {
    const result = calculate(expression);
    await sock.sendMessage(chatId, { text: 'Result: ' + Number(result.toPrecision(12)).toString() }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: 'Invalid calculation. Use numbers, +, -, *, /, %, ^ and parentheses.' }, { quoted: message });
  }
});
