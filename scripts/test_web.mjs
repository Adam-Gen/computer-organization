import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
for (const ref of [
  'assets/favicon.svg',
  'assets/katex/katex.min.css',
  'assets/katex/katex.min.js',
  'styles.css',
  'data/bundle.js',
  'markdown.js',
  'lab.js',
  'app.js',
]) {
  assert(html.includes(ref), `index.html missing reference: ${ref}`);
  assert(fs.existsSync(path.join(ROOT, ref)), `Missing asset on disk: ${ref}`);
}

const sandbox = { window: {}, console };
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
vm.createContext(sandbox);

for (const jsFile of ['assets/katex/katex.min.js', 'data/bundle.js', 'markdown.js']) {
  const code = fs.readFileSync(path.join(ROOT, jsFile), 'utf8');
  vm.runInContext(code, sandbox, { filename: jsFile });
}

const data = sandbox.CO_REVIEW_DATA;
const md = sandbox.COMarkdown;
assert(data && data.knowledge && data.questions && data.reviewSets, 'CO_REVIEW_DATA incomplete');
assert.equal(data.knowledge.chapters.length, 10, 'Expected 10 chapters');
assert.equal(data.stats.totalKeyPoints, 76, 'Expected 76 keyPoints');
assert.equal(data.questions.questions.length, 157, 'Expected 157 questions');

for (const [key, filename] of [
  ['knowledge', 'knowledge.json'],
  ['questions', 'questions.json'],
  ['reviewSets', 'review_sets.json'],
]) {
  const disk = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', filename), 'utf8'));
  assert.equal(JSON.stringify(data[key]), JSON.stringify(disk), `bundle.js mismatch with data/${filename}`);
}

let renderedBlocks = 0;
const imgSet = new Set();
const checkRendered = (out, ctx) => {
  assert(typeof out === 'string', `Non-string output at ${ctx}`);
  assert(!out.includes('\u0000T'), `Leaked inline stash token at ${ctx}`);
  assert(!out.includes('katex-error'), `KaTeX render error at ${ctx}`);
  renderedBlocks++;
};

for (const ch of data.knowledge.chapters) {
  for (const kp of ch.keyPoints) {
    checkRendered(md.renderMarkdown(kp.contentMarkdown), `${kp.id}.contentMarkdown`);
    for (const f of kp.formulas || []) checkRendered(md.renderInline(f), `${kp.id}.formula`);
    for (const s of kp.algorithmSteps || []) checkRendered(md.renderInline(s), `${kp.id}.step`);
    for (const p of kp.pitfalls || []) checkRendered(md.renderInline(p), `${kp.id}.pitfall`);
    for (const e of kp.examples || []) checkRendered(md.renderInline(e), `${kp.id}.example`);
    for (const im of kp.images || []) imgSet.add(im);
  }
}

for (const q of data.questions.questions) {
  checkRendered(md.renderMarkdown(q.stem), `${q.id}.stem`);
  for (const o of q.options || []) checkRendered(md.renderInline(o), `${q.id}.option`);
  checkRendered(md.renderMarkdown(q.answer), `${q.id}.answer`);
  checkRendered(md.renderMarkdown(q.analysis), `${q.id}.analysis`);
  for (const im of q.images || []) imgSet.add(im);
}

for (const rel of imgSet) {
  const full = path.join(ROOT, 'assets', rel);
  assert(fs.existsSync(full), `Missing web image: ${full}`);
}

const dv = new DataView(new ArrayBuffer(4));
dv.setFloat32(0, -13.625, false);
assert.equal(dv.getUint32(0, false).toString(16).toUpperCase().padStart(8, '0'), 'C15A0000');

console.log(JSON.stringify({
  ok: true,
  chapters: data.knowledge.chapters.length,
  keyPoints: data.stats.totalKeyPoints,
  questions: data.questions.questions.length,
  reviewSets: data.reviewSets.sets.length,
  renderedBlocks,
  verifiedImages: imgSet.size,
}, null, 2));
