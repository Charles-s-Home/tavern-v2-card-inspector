const PNG_SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function assertPng(bytes) {
  if (bytes.length < 8) throw new Error('Input is too small to be a PNG file');
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== PNG_SIG[i]) throw new Error('Invalid PNG signature');
  }
}

export function extractPngCard(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  assertPng(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const latin1 = new TextDecoder('latin1');
  const utf8 = new TextDecoder('utf-8');
  const found = {};
  let off = 8;

  while (off + 12 <= bytes.length) {
    const len = view.getUint32(off);
    const type = latin1.decode(bytes.subarray(off + 4, off + 8));
    const start = off + 8;
    const end = start + len;
    if (end + 4 > bytes.length) break;

    if (type === 'tEXt') {
      const slice = bytes.subarray(start, end);
      const nul = slice.indexOf(0);
      if (nul > 0) {
        const key = latin1.decode(slice.subarray(0, nul)).toLowerCase();
        if (key === 'chara' || key === 'ccv3') found[key] = latin1.decode(slice.subarray(nul + 1));
      }
    } else if (type === 'iTXt') {
      const slice = bytes.subarray(start, end);
      const nul = slice.indexOf(0);
      if (nul > 0) {
        const key = latin1.decode(slice.subarray(0, nul)).toLowerCase();
        if ((key === 'chara' || key === 'ccv3') && slice[nul + 1] === 0) {
          let p = nul + 3;
          while (p < slice.length && slice[p] !== 0) p++;
          p++;
          while (p < slice.length && slice[p] !== 0) p++;
          p++;
          if (p < slice.length) found[key] = utf8.decode(slice.subarray(p));
        }
      }
    }
    off = end + 4;
    if (type === 'IEND') break;
  }

  const encoded = found.ccv3 || found.chara;
  if (!encoded) throw new Error('No chara or ccv3 metadata chunk found in PNG');
  const decoded = Buffer.from(encoded.replace(/\s+/g, ''), 'base64').toString('utf-8');
  return JSON.parse(decoded);
}

export function embedCardIntoPng(pngInput, rawCard) {
  const bytes = pngInput instanceof Uint8Array ? pngInput : new Uint8Array(pngInput);
  assertPng(bytes);
  const cardV2 = toV2Card(rawCard);
  const b64 = Buffer.from(JSON.stringify(cardV2), 'utf-8').toString('base64');
  const keyBytes = Buffer.from('chara\0', 'latin1');
  const valBytes = Buffer.from(b64, 'latin1');
  const chunkData = Buffer.concat([keyBytes, valBytes]);
  const typeBytes = Buffer.from('tEXt', 'latin1');
  const crcBuf = Buffer.concat([typeBytes, chunkData]);
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(chunkData.length, 0);
  const crcOut = Buffer.alloc(4);
  crcOut.writeUInt32BE(crc32(crcBuf), 0);
  const newChunk = Buffer.concat([lenBuf, typeBytes, chunkData, crcOut]);

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const latin1 = new TextDecoder('latin1');
  const parts = [Buffer.from(PNG_SIG)];
  let inserted = false;
  let off = 8;

  while (off + 12 <= bytes.length) {
    const len = view.getUint32(off);
    const type = latin1.decode(bytes.subarray(off + 4, off + 8));
    const start = off + 8;
    const end = start + len;
    if (end + 4 > bytes.length) break;

    let skip = false;
    if (type === 'tEXt' || type === 'iTXt') {
      const slice = bytes.subarray(start, end);
      const nul = slice.indexOf(0);
      if (nul > 0) {
        const key = latin1.decode(slice.subarray(0, nul)).toLowerCase();
        if (key === 'chara' || key === 'ccv3') skip = true;
      }
    }
    if (type === 'IEND' && !inserted) {
      parts.push(newChunk);
      inserted = true;
    }
    if (!skip) parts.push(Buffer.from(bytes.subarray(off, end + 4)));
    off = end + 4;
    if (type === 'IEND') break;
  }

  if (!inserted) throw new Error('PNG is missing IEND chunk');
  return Buffer.concat(parts);
}

export function toV2Card(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Card must be a JSON object');
  const src = raw.data && typeof raw.data === 'object' ? raw.data : raw;
  const data = {
    name: String(src.name || ''),
    description: String(src.description || ''),
    personality: String(src.personality || ''),
    scenario: String(src.scenario || ''),
    first_mes: String(src.first_mes || ''),
    mes_example: String(src.mes_example || ''),
    creator_notes: String(src.creator_notes || ''),
    system_prompt: String(src.system_prompt || ''),
    post_history_instructions: String(src.post_history_instructions || ''),
    alternate_greetings: Array.isArray(src.alternate_greetings) ? src.alternate_greetings.map(String) : [],
    tags: Array.isArray(src.tags) ? src.tags.map(String) : [],
    creator: String(src.creator || ''),
    character_version: String(src.character_version || ''),
    extensions: src.extensions && typeof src.extensions === 'object' ? src.extensions : {},
  };
  if (src.character_book && typeof src.character_book === 'object') data.character_book = src.character_book;
  return { spec: 'chara_card_v2', spec_version: '2.0', data };
}

export function normalizeCard(raw) {
  const spec = raw?.spec || (raw?.data ? 'chara_card_v2' : 'chara_card_v1');
  const d = raw?.data && typeof raw.data === 'object' ? raw.data : raw;
  if (!d || typeof d !== 'object' || (!d.name && !d.description && !d.first_mes)) {
    throw new Error('Input does not match Tavern V1/V2/V3 character card schema');
  }
  const lorebookEntries = Array.isArray(d.character_book?.entries)
    ? d.character_book.entries.length
    : (d.character_book?.entries && typeof d.character_book.entries === 'object' ? Object.keys(d.character_book.entries).length : 0);
  const promptChars = [d.name, d.description, d.personality, d.scenario, d.first_mes, d.mes_example, d.system_prompt]
    .map((v) => String(v || ''))
    .join('\n').length;
  return {
    spec,
    specVersion: String(raw?.spec_version || (spec === 'chara_card_v3' ? '3.0' : spec === 'chara_card_v2' ? '2.0' : '1.0')),
    name: String(d.name || 'Unnamed Character'),
    creator: String(d.creator || ''),
    tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
    description: String(d.description || ''),
    personality: String(d.personality || ''),
    scenario: String(d.scenario || ''),
    firstMes: String(d.first_mes || ''),
    mesExample: String(d.mes_example || ''),
    systemPrompt: String(d.system_prompt || ''),
    alternateGreetings: Array.isArray(d.alternate_greetings) ? d.alternate_greetings.length : 0,
    lorebookEntries,
    promptChars,
    estimatedTokens: Math.max(1, Math.ceil(promptChars / 4)),
  };
}

export function validateCard(raw) {
  const issues = [];
  const warnings = [];
  let card;
  try {
    card = normalizeCard(raw);
  } catch (err) {
    return { valid: false, issues: [err.message], warnings: [], summary: null };
  }
  if (!card.name.trim()) issues.push('Missing required field: name');
  if (!card.description.trim() && !card.personality.trim()) warnings.push('Both description and personality are empty');
  if (!card.firstMes.trim()) warnings.push('Missing first_mes (opening greeting)');
  if (card.spec === 'chara_card_v1') warnings.push('Legacy V1 card format detected; export to chara_card_v2 for better app compatibility');
  if (card.estimatedTokens > 3000) warnings.push(`High permanent prompt footprint (~${card.estimatedTokens} tokens) may crowd short context windows`);
  return { valid: issues.length === 0, issues, warnings, summary: card };
}
