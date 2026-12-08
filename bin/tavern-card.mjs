#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { embedCardIntoPng, extractPngCard, normalizeCard, toV2Card, validateCard } from '../src/png.mjs';

const args = process.argv.slice(2);
const cmd = args[0];

function usage() {
  process.stdout.write([
    'tavern-card — Zero-dependency SillyTavern / Character Card V2 & V3 PNG inspector & packer',
    '',
    'Usage:',
    '  tavern-card inspect <card.png|card.json> [--json]',
    '  tavern-card validate <card.png|card.json> [--json]',
    '  tavern-card export <card.png|card.json> [-o out.json]',
    '  tavern-card embed <image.png> <card.json> -o <out.png>',
    '',
    'Browser version (100% local, zero install):',
    '  https://getnookai.com/tools/character-card-viewer/',
    '',
  ].join('\n'));
}

function readCardFile(filePath) {
  const raw = readFileSync(filePath);
  if (extname(filePath).toLowerCase() === '.json') return JSON.parse(raw.toString('utf-8'));
  return extractPngCard(raw);
}

function flagValue(list, shortFlag, longFlag) {
  for (let i = 0; i < list.length; i++) {
    if (list[i] === shortFlag || list[i] === longFlag) return list[i + 1] || '';
  }
  return '';
}

try {
  if (!cmd || cmd === '-h' || cmd === '--help') {
    usage();
    process.exit(0);
  }
  const asJson = args.includes('--json');

  if (cmd === 'inspect') {
    const file = args[1];
    if (!file) throw new Error('Missing input file path');
    const info = normalizeCard(readCardFile(file));
    if (asJson) {
      process.stdout.write(`${JSON.stringify(info, null, 2)}\n`);
    } else {
      const lines = [
        `Name:               ${info.name}`,
        `Spec:               ${info.spec} (v${info.specVersion})`,
        `Creator:            ${info.creator || '(none)'}`,
        `Tags:               ${info.tags.length ? info.tags.join(', ') : '(none)'}`,
        `Estimated Tokens:   ~${info.estimatedTokens} (${info.promptChars} chars)`,
        `Lorebook Entries:   ${info.lorebookEntries}`,
        `Alt Greetings:      ${info.alternateGreetings}`,
        '',
        'First Message:',
        info.firstMes ? info.firstMes.slice(0, 280) : '(empty)',
      ];
      process.stdout.write(`${lines.join('\n')}\n`);
    }
  } else if (cmd === 'validate') {
    const file = args[1];
    if (!file) throw new Error('Missing input file path');
    const result = validateCard(readCardFile(file));
    if (asJson) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
      process.stdout.write(`Valid: ${result.valid ? 'YES' : 'NO'}\n`);
      if (result.summary) {
        process.stdout.write(`Card:  ${result.summary.name} (${result.summary.spec}, ~${result.summary.estimatedTokens} tokens)\n`);
      }
      for (const e of result.issues) process.stdout.write(`ERROR: ${e}\n`);
      for (const w of result.warnings) process.stdout.write(`WARN:  ${w}\n`);
    }
    if (!result.valid) process.exit(1);
  } else if (cmd === 'export') {
    const file = args[1];
    if (!file) throw new Error('Missing input file path');
    const outPath = flagValue(args, '-o', '--output');
    const text = `${JSON.stringify(toV2Card(readCardFile(file)), null, 2)}\n`;
    if (outPath) {
      writeFileSync(outPath, text, 'utf-8');
      process.stdout.write(`Exported chara_card_v2 JSON to ${outPath}\n`);
    } else {
      process.stdout.write(text);
    }
  } else if (cmd === 'embed') {
    const pngPath = args[1];
    const jsonPath = args[2];
    const outPath = flagValue(args, '-o', '--output');
    if (!pngPath || !jsonPath || !outPath) throw new Error('Usage: tavern-card embed <image.png> <card.json> -o <out.png>');
    const pngBuf = readFileSync(pngPath);
    const cardObj = JSON.parse(readFileSync(jsonPath, 'utf-8'));
    const outBuf = embedCardIntoPng(pngBuf, cardObj);
    writeFileSync(outPath, outBuf);
    process.stdout.write(`Embedded chara_card_v2 metadata into ${outPath} (${outBuf.length} bytes)\n`);
  } else {
    throw new Error(`Unknown command: ${cmd}`);
  }
} catch (err) {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exit(1);
}
