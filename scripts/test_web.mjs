import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const ROOT = fs.existsSync(path.join(repo, 'web/index.html')) ? path.join(repo, 'web') : repo;
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
for (const ref of [
  'assets/favicon.svg',
  'assets/katex/katex.min.css',
  'assets/katex/katex.min.js',
  'styles.css',
  'data/bundle.js',
  'markdown.js',
  'animations.js',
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

for (const jsFile of ['assets/katex/katex.min.js', 'data/bundle.js', 'markdown.js', 'animations.js']) {
  const code = fs.readFileSync(path.join(ROOT, jsFile), 'utf8');
  vm.runInContext(code, sandbox, { filename: jsFile });
}

const data = sandbox.CO_REVIEW_DATA;
const md = sandbox.COMarkdown;
assert(data && data.knowledge && data.questions && data.reviewSets, 'CO_REVIEW_DATA incomplete');
assert.equal(data.knowledge.chapters.length, 10, 'Expected 10 chapters');
assert.equal(data.stats.totalKeyPoints, 73, 'Expected 73 keyPoints');
assert.equal(data.questions.questions.length, 326, 'Expected 326 questions');
assert(data.questions.questions.every(q => !['判断题', '填空题'].includes(q.type)), 'Non-exam question types should be removed');
const byId = new Map();
const stems = new Map();
const owners = new Map();
for (const chapter of data.knowledge.chapters) {
  for (const kp of chapter.keyPoints) {
    assert(!owners.has(kp.id), 'Duplicate knowledge point ' + kp.id);
    owners.set(kp.id, chapter.id);
  }
}
assert.equal(owners.size, data.stats.totalKeyPoints);
const covered = new Set();
for (const q of data.questions.questions) {
  assert(!byId.has(q.id), 'Duplicate question ' + q.id);
  byId.set(q.id, q);
  const stem = q.stem.normalize('NFKC').replace(/\s+/g, '');
  assert(!stems.has(stem), 'Repeated stem ' + q.id + ' and ' + stems.get(stem));
  stems.set(stem, q.id);
  assert.equal(q.keyPointIds.length, 1, 'Expected one practice subsection for ' + q.id);
  covered.add(q.keyPointIds[0]);
  const promptImages = q.promptImageCount ?? q.images.length;
  assert(Number.isInteger(promptImages) && promptImages >= 0 && promptImages <= q.images.length, q.id + ' invalid prompt images');
  const links = [...q.keyPointIds, ...(q.relatedKeyPointIds || [])];
  assert.equal(new Set(links).size, links.length, 'Duplicate knowledge link ' + q.id);
  for (const id of links) assert.equal(owners.get(id), q.chapterId, 'Wrong chapter for ' + q.id);
  if (q.reviewSet && q.reviewSet !== 'homework') assert.match(q.source, /第\d+[、–\d]*页/, q.id + ' missing page');
}
assert.equal(covered.size, owners.size, 'Practice missing for one or more subsections');
for (const [id, kp] of Object.entries({
  'q-ch01-005': 'ch01-kp06', // CPU speedup
  'q-ch03-002': 'ch03-kp04', // arbitration
  'q-ch04-010': 'ch04-kp08', // address mapping
  'q-ch05-021': 'ch05-kp02', // I/O interface
  'q-ch06-047': 'ch06-kp08', // signed division
})) assert.equal(byId.get(id)?.keyPointIds[0], kp, 'Wrong practice subsection for ' + id);

const questions = [...byId.values()];
// The checked source index also records the intended subsection for each
// exercise. Repeated references from overlapping lecture files share an ID.
const report = fs.readFileSync(path.join(repo, 'data/question_coverage.md'), 'utf8');
const indexed = new Set();
for (const [, page, id, ch, point] of report.matchAll(/^\| (第[^|]+页[^|]*) \| (q-ch\d+-\d+) \| (\d+) \/ (\d+) \|/gm)) {
  const q = byId.get(id);
  assert(q?.source.includes(page.split(' ')[0]), 'Stale source page for ' + id);
  assert.equal(q.keyPointIds[0], 'ch' + ch.padStart(2, '0') + '-kp' + point.padStart(2, '0'), 'Check subsection for ' + id);
  indexed.add(id);
}
assert.deepEqual(indexed, new Set(questions.filter(q => q.reviewSet && q.reviewSet !== 'homework').map(q => q.id)), 'Incomplete source index');
const sets = new Map(data.reviewSets.sets.map(s => [s.id, [...s.questionIds]]));
for (const [id, ids] of sets) {
  assert.equal(new Set(ids).size, ids.length, 'Repeated entry in ' + id);
  assert(ids.every(qid => byId.has(qid)), 'Missing entry in ' + id);
}
const homework = sets.get('homework').map(id => byId.get(id));
assert.equal(homework.length, 128);
assert.equal(questions.filter(q => q.homework).length, 128);
assert.equal(homework.filter(q => q.reviewSet === 'homework').length, 98);
assert.equal(homework.filter(q => q.homework.type === '单选题').length, 75);
const homeworkReport = fs.readFileSync(path.join(repo, 'data/homework_coverage.md'), 'utf8');
const assignmentNames = ['第一次作业', '第四章作业', '第五六章作业', '第六七章作业', '第八九十章作业'];
const homeworkStems = new Set();
let offset = 0;
for (const [index, count] of [25, 25, 25, 26, 27].entries()) {
  let score = 0;
  for (let n = 1; n <= count; n++) {
    const q = homework[offset++];
    const h = q.homework;
    assert.deepEqual([h.assignment, h.name, h.number], [index + 1, assignmentNames[index], n], q.id);
    assert(q.source.includes(h.name + ' · 第' + n + '题'), 'Missing homework source ' + q.id);
    const point = q.keyPointIds[0].match(/\d+/g).map(Number).join(' / ');
    const action = q.reviewSet === 'homework' ? '新增' : '复用';
    assert(homeworkReport.includes('| ' + [h.name, n, q.id, point, action].join(' | ') + ' |'), 'Check homework report ' + q.id);
    score += h.score;
    const stem = (h.stem ?? q.stem).normalize('NFKC').replace(/\s+/g, '');
    assert(stem && !homeworkStems.has(stem), 'Duplicate homework stem ' + q.id);
    homeworkStems.add(stem);
    if (h.type === '单选题') {
      assert.equal(q.type, '单选题');
      assert.equal((h.options ?? q.options).length, 4);
      assert.match(q.answer, /^[ABCD]$/);
      assert.equal(h.answer ?? q.answer, q.answer);
    } else {
      assert(['简答题', '论述题', '计算题'].includes(h.type));
      assert((h.answer ?? q.answer).trim());
    }
  }
  assert.equal(score, 100, assignmentNames[index]);
}

for (const [id, count] of [['classic-examples', 14], ['final-review', 28]]) {
  const expected = questions.filter(q => q.reviewSet === id).map(q => q.id);
  assert.equal(expected.length, count, 'Missing source question in ' + id);
  assert.deepEqual(new Set(sets.get(id)), new Set(expected), 'Incorrect set ' + id);
}
sets.get('classic-examples').forEach((id, i) => assert(byId.get(id).tags.includes('例' + (i + 1)), id));
for (const [chapter, numbers] of [
  [4, [1, 2, 3, 4, 5]], [5, [1]], [6, Array.from({length: 28}, (_, i) => i + 1).filter(n => n !== 16 && n !== 17)],
  [8, [2]], [9, [1, 2, 3]], [10, [1, 2, 4, 5, 6]],
]) {
  for (const n of numbers) {
    const tag = '例' + chapter + '.' + n;
    assert.equal(questions.filter(q => q.tags.includes(tag)).length, 1, 'Expected exactly one ' + tag);
  }
}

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
  const h = q.homework;
  if (h?.stem) checkRendered(md.renderMarkdown(h.stem), q.id + '.homework.stem');
  if (h?.answer) checkRendered(md.renderMarkdown(h.answer), q.id + '.homework.answer');
  for (const o of h?.options || []) checkRendered(md.renderInline(o), q.id + '.homework.option');
  for (const im of q.images || []) imgSet.add(im);
}

for (const rel of imgSet) {
  const full = path.join(ROOT, 'assets', rel);
  assert(fs.existsSync(full), `Missing web image: ${full}`);
}

const dv = new DataView(new ArrayBuffer(4));
dv.setFloat32(0, -13.625, false);
assert.equal(dv.getUint32(0, false).toString(16).toUpperCase().padStart(8, '0'), 'C15A0000');

// Verify all 6 interactive animation pure simulation engines
const eng = sandbox.COAnim?.engines;
assert(eng, 'COAnim.engines missing');

// 1. CPU instruction cycle engine
const cpuAddInd = eng.buildCpuCycleSteps({ instr: 'ADD_IND', interruptMode: 'none' });
assert.equal(cpuAddInd.steps.length, 14, 'ADD @X should have 6 FE + 4 IND + 4 EX = 14 steps');
assert.equal(cpuAddInd.steps.at(-1).regs.ACC, '+35');
const cpuWithInt = eng.buildCpuCycleSteps({ instr: 'ADD_IND', interruptMode: 'stack' });
assert.equal(cpuWithInt.steps.length, 20, 'ADD @X + stack interrupt should have 20 steps');
assert.equal(cpuWithInt.steps.at(-1).regs.EINT, '0');
assert.equal(cpuWithInt.steps.at(-1).regs.PC, '800H');

// 2. Pipeline engine (course 6-stage order FI/DI/CO/FO/EI/WO & hazard mitigations)
const pipe6 = eng.buildPipelineSteps({ scenario: 'ideal', stagesMode: '6' });
assert.equal(pipe6.stages.map(s => s.id).join(','), 'FI,DI,CO,FO,EI,WO');
assert.equal(pipe6.totalCycles, 11, '6 stages x 6 instrs = 11 cycles');
const pipeRawStall = eng.buildPipelineSteps({ scenario: 'data', mitigation: 'stall' });
const pipeRawSolve = eng.buildPipelineSteps({ scenario: 'data', mitigation: 'solve' });
assert(pipeRawStall.totalCycles > pipeRawSolve.totalCycles, 'Forwarding must shorten RAW cycles');
assert.equal(pipeRawSolve.metrics.bubbles, 0, 'Forwarding must eliminate bubbles');
const pipeCtrlStall = eng.buildPipelineSteps({ scenario: 'control', mitigation: 'stall' });
const pipeCtrlSolve = eng.buildPipelineSteps({ scenario: 'control', mitigation: 'solve' });
assert(pipeCtrlStall.metrics.flushes > 0 && pipeCtrlSolve.metrics.flushes === 0);

// 3. Cache replacement engine (textbook LRU vs LFU vs FIFO + edge cases)
const seq = 'a,b,c,d,b,b,c,c,d,d,a,e';
const cacheLru = eng.buildCacheSimSteps({ mapping: 'full', policy: 'LRU', sequenceText: seq });
const cacheLfu = eng.buildCacheSimSteps({ mapping: 'full', policy: 'LFU', sequenceText: seq });
const cacheFifo = eng.buildCacheSimSteps({ mapping: 'full', policy: 'FIFO', sequenceText: seq });
assert.equal(cacheLru.steps.at(-1).evicted.label, 'b', 'LRU must evict b');
assert.equal(cacheLfu.steps.at(-1).evicted.label, 'a', 'LFU must evict a');
assert.equal(cacheFifo.steps.at(-1).evicted.label, 'a', 'FIFO must evict a');
const cacheThrash = eng.buildCacheSimSteps({ mapping: 'direct', policy: 'LRU', sequenceText: '0,4,0,4,0,4,0,4' });
const cache2Way = eng.buildCacheSimSteps({ mapping: '2way', policy: 'LRU', sequenceText: '0,4,0,4,0,4,0,4' });
assert.equal(cacheThrash.summary.hits, 0);
assert.equal(cache2Way.summary.hits, 6);
const cacheEdge = eng.buildCacheSimSteps({ mapping: '2way', policy: 'LRU', sequenceText: ' , A , B ,  , ' + Array(30).fill('9').join(' ') });
assert.equal(cacheEdge.steps.length, 24, 'Sequence should clamp at 24 tokens without NaN');
assert(cacheEdge.steps.every(s => Number.isInteger(s.setIdx) && s.setIdx >= 0 && s.setIdx < 2));

// 4. I/O & DMA engine
assert.equal(eng.buildIoDmaSteps({ mode: 'polling' }).steps.length, 6);
assert.equal(eng.buildIoDmaSteps({ mode: 'interrupt' }).steps.length, 7);
const dmaSim = eng.buildIoDmaSteps({ mode: 'dma' });
assert.equal(dmaSim.steps.length, 12, 'DMA has preprocess + 10 transfer steps + postprocess');
assert.equal(dmaSim.steps[10].regs.WC, '0');

// 5. Booth two's complement multiplication engine (Example 6.23 & edge inputs)
const ex623 = eng.buildBoothSteps({ xSign: 1, xMag: '0011', ySign: -1, yMag: '1011' });
assert.equal(ex623.finalComp, '1.11011111', 'Example 6.23 must equal 1.11011111');
assert.equal(ex623.verified, true);
assert.equal(ex623.ledger.length, 5);
assert.equal(ex623.steps.at(-1).shifted, false, 'Last Booth step must not shift');
for (const [xs, xm, ys, ym] of [[-1, '1101', 1, '1011'], [-1, '1011', -1, '1101'], [1, '0000', -1, '1010'], [-1, 'abc1', 1, '11']]) {
  const res = eng.buildBoothSteps({ xSign: xs, xMag: xm, ySign: ys, yMag: ym });
  assert.equal(res.verified, true, `Booth failed verification for ${xm} x ${ym}`);
}

// 6. Bus arbitration engine (daisy fault blockage, counter cyclic, independent, empty)
const busDaisy = eng.buildBusArbSteps({ mode: 'daisy', requests: [false, true, false, true], faultAt1: false });
assert.equal(busDaisy.winner, 1);
const busFault = eng.buildBusArbSteps({ mode: 'daisy', requests: [false, false, false, true], faultAt1: true });
assert.equal(busFault.winner, -1);
assert.equal(busFault.blockedByFault, true);
const busFaultD0 = eng.buildBusArbSteps({ mode: 'daisy', requests: [true, false, false, true], faultAt1: true });
assert.equal(busFaultD0.winner, 0, 'D0 is upstream of fault at D1 so D0 still wins');
const busCyclic = eng.buildBusArbSteps({ mode: 'counter', requests: [false, true, false, true], counterMode: 'cyclic', lastWinner: 1 });
assert.equal(busCyclic.winner, 3, 'Cyclic counter after D1 should pick D3');
const busInd = eng.buildBusArbSteps({ mode: 'independent', requests: [false, true, true, false] });
assert.equal(busInd.winner, 1);
assert.equal(busInd.steps.length, 2);
const busEmpty = eng.buildBusArbSteps({ mode: 'daisy', requests: [false, false, false, false] });
assert.equal(busEmpty.winner, -1);

console.log(JSON.stringify({
  ok: true,
  chapters: data.knowledge.chapters.length,
  keyPoints: data.stats.totalKeyPoints,
  questions: data.questions.questions.length,
  reviewSets: data.reviewSets.sets.length,
  indexedQuestions: indexed.size,
  homeworkQuestions: homework.length,
  renderedBlocks,
  verifiedImages: imgSet.size,
  verifiedAnimEngines: 6,
}, null, 2));
