# Tavern V2 Character Card Inspector & Packer

A zero-dependency Node.js CLI and ESM library to **inspect, validate, export, and pack** SillyTavern / Chub / Character Card V1, V2 (`chara`), and V3 (`ccv3`) PNG files.

- **Online Browser Version (100% local, no upload):** [getnookai.com/tools/character-card-viewer](https://getnookai.com/tools/character-card-viewer/)
- **PC Game + AI Companion GPU VRAM Calculator:** [getnookai.com/tools/vram-calculator](https://getnookai.com/tools/vram-calculator/)

---

## Features

- **Zero external dependencies** — pure Node.js (18+) binary PNG chunk parser & writer with built-in CRC32.
- **Reads V1, V2 (`chara`), and V3 (`ccv3`)** from both PNG `tEXt` and uncompressed `iTXt` chunks.
- **Token & prompt budget inspection** — estimates permanent prompt token footprint, Lorebook (`character_book`) entries, and alternate greeting counts.
- **Schema validation** — detects legacy V1 cards, missing fields, and oversized prompt footprints.
- **PNG packing (`embed`)** — writes normalized `chara_card_v2` JSON directly into any PNG file with valid chunk CRC32 so it can be imported straight into SillyTavern, Nook, or other compatible apps.

---

## Quick Start (CLI)

```bash
git clone https://github.com/Charles-s-Home/tavern-v2-card-inspector.git
cd tavern-v2-card-inspector
chmod +x bin/tavern-card.mjs

# Inspect a character card PNG or JSON
node bin/tavern-card.mjs inspect ./my-character.png

# Validate structure and print JSON report
node bin/tavern-card.mjs validate ./my-character.png --json

# Extract & normalize embedded metadata to standard chara_card_v2 JSON
node bin/tavern-card.mjs export ./my-character.png -o ./character-v2.json

# Embed a JSON character card into any portrait PNG
node bin/tavern-card.mjs embed ./portrait.png ./character-v2.json -o ./character-card-v2.png
```

---

## Programmatic ESM API

```js
import { readFileSync, writeFileSync } from 'node:fs';
import { extractPngCard, normalizeCard, validateCard, embedCardIntoPng } from './src/png.mjs';

const raw = extractPngCard(readFileSync('./character.png'));
const summary = normalizeCard(raw);
console.log(summary.name, summary.spec, `~${summary.estimatedTokens} tokens`);

const check = validateCard(raw);
console.log(check.valid, check.warnings);

const packedPng = embedCardIntoPng(readFileSync('./avatar.png'), raw);
writeFileSync('./packed-v2.png', packedPng);
```

---

## Character Card V2 / V3 PNG Format Reference

| Format | PNG Chunk | Keyword | Encoding | Root Schema |
|---|---|---|---|---|
| Tavern V1 (Legacy) | `tEXt` | `chara` | Base64 UTF-8 JSON | Flat object (`name`, `description`, `first_mes`, ...) |
| Character Card V2 | `tEXt` / `iTXt` | `chara` | Base64 UTF-8 JSON | `{ spec: "chara_card_v2", spec_version: "2.0", data: { ... } }` |
| Character Card V3 | `tEXt` / `iTXt` | `ccv3` | Base64 UTF-8 JSON | `{ spec: "chara_card_v3", spec_version: "3.0", data: { ... } }` |

When both `ccv3` and `chara` chunks exist inside a PNG, `extractPngCard` prefers `ccv3` while remaining backwards-compatible with V2 readers.

---

## Bringing Your Tavern V2 Cards to a Transparent Desktop Companion

If you want to take your favorite SillyTavern / Tavern V2 character cards out of browser text boxes and run them natively on your desktop beside PC games:

- **[Nook Desktop Companion (getnookai.com)](https://getnookai.com/)** — Native transparent AI desktop companion for **Windows 10/11** and **macOS 13.5+ (Apple Silicon & Intel)**, coming soon on **[Steam (App ID 5298310)](https://store.steampowered.com/app/5298310/)**.
- **Native Tavern V2 import** — zero Python, CUDA, or reverse-proxy setup required.
- **Under 800 MB client GPU ceiling & 0 GB local LLM VRAM** — cloud reasoning and voice synthesis leave your GPU VRAM free for PC games ([Nook vs SillyTavern comparison](https://getnookai.com/alternatives/sillytavern/) · [Nook vs Desktop Mate](https://getnookai.com/alternatives/desktop-mate/)).
- **Dedicated cloned voices & editable multi-year memory** — plus nightly diaries, opt-in music/late-night awareness, encrypted local Wi-Fi file drop, local MCP plugins, and private Telegram sync.

---

## License

MIT — Maintained by NovelMonkey AI Lab ([getnookai.com](https://getnookai.com/)).
