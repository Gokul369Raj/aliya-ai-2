const { createHash } = require('node:crypto');
const { constants } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { parse } = require('@babel/parser');
const { redact } = require('./security-checks');

const MAX_FILE_BYTES = 400_000;
const MAX_CACHED_FILES = 128;
const MAX_RANGES_PER_FILE = 2048;
const MAX_EXCERPT_CHARS = 1650;
const rangesCache = new Map();
const commonWords = new Set('a an and can code does file for how in is it of on the this to what where which with'.split(' '));

function redactContext(value) {
  return redact(value).replace(/\b(?:fm_[a-f0-9]{32,}|AQ\.[A-Za-z0-9_-]{25,})\b/g, '[REDACTED TOKEN]');
}

async function readEvidenceFile(root, filePath) {
  if (!root || typeof filePath !== 'string' || path.isAbsolute(filePath) || /[\\\x00-\x1f\x7f]/.test(filePath)) return null;
  const parts = filePath.split('/');
  if (parts.some((part) => !part || /^\.{1,2}$|^\.git$|^\.env(?:\.|$)|^\.(?:npmrc|netrc|pypirc)$|\.(?:pem|key|p12|pfx)$/i.test(part))) return null;
  try {
    const realRoot = await fs.realpath(root);
    const target = path.join(realRoot, ...parts);
    if (await fs.realpath(target) !== target) return null;
    const file = await fs.open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stats = await file.stat();
      if (!stats.isFile() || stats.size > MAX_FILE_BYTES) return null;
      const bytes = Buffer.allocUnsafe(stats.size + 1);
      const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
      if (bytesRead !== stats.size) return null;
      const content = bytes.toString('utf8', 0, bytesRead);
      return /\0|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(content) ? null : content;
    } finally {
      await file.close();
    }
  } catch {
    return null;
  }
}

function sourceRanges(filePath, content) {
  const mode = path.extname(filePath).toLowerCase();
  const ranges = [];
  if (!/^\.(?:[cm]?[jt]s|[jt]sx)$/.test(mode)) return ranges;
  try {
    const plugins = /tsx?$/.test(mode) || /[cm]ts$/.test(mode) ? ['typescript'] : [];
    if (!plugins.length || mode === '.tsx') plugins.push('jsx');
    const sourceType = mode === '.cjs' || mode === '.cts' ? 'commonjs' : 'unambiguous';
    const { program } = parse(content, { sourceType, plugins, attachComment: false });
    for (const statement of program.body) {
      if (ranges.length >= MAX_RANGES_PER_FILE) break;
      const declaration = statement.declaration || statement;
      const symbols = declaration.declarations?.map(({ id }) => id.name).filter(Boolean) || [];
      if (declaration.id?.name) symbols.push(declaration.id.name);
      if (!symbols.length && statement.loc.start.line === statement.loc.end.line) continue;
      ranges.push({ start: statement.loc.start.line, end: statement.loc.end.line, symbols, kind: 'ast' });
      if (!Array.isArray(declaration.body?.body) || !declaration.type.includes('Class')) continue;
      for (const member of declaration.body.body) {
        if (ranges.length >= MAX_RANGES_PER_FILE) break;
        const name = member.key?.name || member.key?.value;
        if (typeof name === 'string') ranges.push({ start: member.loc.start.line, end: member.loc.end.line, symbols: [name], kind: 'ast' });
      }
    }
  } catch {
    // Unsupported syntax still gets query-matched line windows.
  }
  return ranges;
}

function words(text) {
  return text.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z0-9]+/g) || [];
}

function bestExcerpt({ repoId, filePath, content, question, maxChars = MAX_EXCERPT_CHARS, allowIntro = false }) {
  const hash = createHash('sha256').update(content).digest('hex');
  const key = JSON.stringify([repoId, filePath, hash]);
  let ranges = rangesCache.get(key);
  if (!ranges) {
    ranges = sourceRanges(filePath, content);
    rangesCache.set(key, ranges);
    if (rangesCache.size > MAX_CACHED_FILES) rangesCache.delete(rangesCache.keys().next().value);
  }

  const lines = content.split(/\r\n|[\n\r\u2028\u2029]/);
  const terms = [...new Set(words(question))].filter((term) => term.length > 1 && !commonWords.has(term)).slice(0, 48);
  const identifiers = new Set(question.toLowerCase().match(/[a-z_$][\w$]*/g) || []);
  const matches = lines.map((line) => {
    const lineWords = new Set(words(line));
    return terms.reduce((count, term) => count + Number(lineWords.has(term)), 0);
  });
  const candidates = [...ranges];
  const covered = new Uint8Array(lines.length);
  for (const { start, end } of ranges) {
    if (end - start < 36) covered.fill(1, start - 1, end);
  }
  for (let index = 0; index < matches.length; index += 1) {
    if (!matches[index] || covered[index]) continue;
    candidates.push({ start: Math.max(1, index - 3), end: Math.min(lines.length, index + 10), symbols: [], kind: 'window' });
  }
  if (allowIntro) candidates.push({ start: 1, end: Math.min(lines.length, 12), symbols: [], kind: 'window' });

  let best;
  for (const range of candidates) {
    const nearby = matches.slice(range.start - 1, range.end);
    const peak = nearby.reduce((max, score) => Math.max(max, score), 0);
    const exactSymbol = range.symbols.some((symbol) => identifiers.has(symbol.toLowerCase()));
    if (!peak && !exactSymbol && !allowIntro) continue;
    const score = 4 * peak + 10 * Number(exactSymbol) + Number(range.kind === 'ast')
      - Math.min(2, nearby.length / 50);
    if (!best || score > best.score) best = { ...range, score };
  }
  if (!best) return null;

  let start = best.start;
  const length = lines.slice(start - 1, best.end).join('\n').length;
  if (length > maxChars && !best.symbols.some((symbol) => identifiers.has(symbol.toLowerCase()))) {
    let peakIndex = start - 1;
    for (let index = start; index < best.end; index += 1) {
      if (matches[index] > matches[peakIndex]) peakIndex = index;
    }
    start = Math.max(start, peakIndex - 2);
  }
  const excerpt = [];
  let remaining = maxChars;
  for (let index = start - 1; index < best.end; index += 1) {
    const line = redactContext(lines[index]);
    if (line.length + 1 > remaining) break;
    excerpt.push(line);
    remaining -= line.length + 1;
  }
  if (!excerpt.some((line) => line.trim())) return null;
  return { filePath, startLine: start, endLine: start + excerpt.length - 1, symbols: best.symbols,
    partial: start !== best.start || start + excerpt.length - 1 < best.end, contentHash: hash, text: excerpt.join('\n') };
}

module.exports = { readEvidenceFile, bestExcerpt, redactContext };
