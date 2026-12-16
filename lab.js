/* ==========================================================================
   Interactive Computer Organization Visual Lab (100% Offline)
   1. Cache Address Mapping Bit-Slice Visualizer (Ch04)
   2. IEEE 754 Single-Precision & 8-bit Fixed-Point Live Inspector (Ch06)
   ========================================================================== */
(function (global) {
  'use strict';

  function log2Int(n) {
    return Math.round(Math.log2(n));
  }

  function renderCacheLabHtml() {
    return `
      <section class="apple-card lab-card" id="cacheLab" tabindex="-1" data-reveal>
        <div class="section-head" style="margin-bottom:8px;">
          <div>
            <div class="section-eyebrow">第 4 章 · 存储器交互实验</div>
            <h2 class="section-title" style="font-size:24px;">Cache 地址映射实时位段切分器</h2>
            <p class="section-sub">拖动参数或一键载入《典型例题解析 · 例3》，动态观察主存地址 Tag、组号/块号与块内地址的位宽演变。</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn--primary btn--sm" type="button" data-cache-preset="ex3-word">例3 按字寻址</button>
            <button class="btn btn--surface btn--sm" type="button" data-cache-preset="ex3-byte">例3 按字节寻址</button>
            <button class="btn btn--surface btn--sm" type="button" data-cache-preset="modern">4GB / 64KB 经典</button>
          </div>
        </div>

        <div class="lab-controls">
          <div class="lab-field">
            <label for="cacheMmExp">主存总容量</label>
            <select id="cacheMmExp">
              <option value="16">64K (2¹⁶)</option>
              <option value="18" selected>256K (2¹⁸)</option>
              <option value="20">1M (2²⁰)</option>
              <option value="24">16M (2²⁴)</option>
              <option value="32">4G (2³²)</option>
            </select>
          </div>
          <div class="lab-field">
            <label for="cacheSizeExp">Cache 容量</label>
            <select id="cacheSizeExp">
              <option value="10">1K (2¹⁰)</option>
              <option value="11" selected>2K (2¹¹)</option>
              <option value="13">8K (2¹³)</option>
              <option value="14">16K (2¹⁴)</option>
              <option value="16">64K (2¹⁶)</option>
            </select>
          </div>
          <div class="lab-field">
            <label for="cacheBlockExp">主存块大小</label>
            <select id="cacheBlockExp">
              <option value="2" selected>4 单位 (2²)</option>
              <option value="3">8 单位 (2³)</option>
              <option value="4">16 单位 (2⁴)</option>
              <option value="5">32 单位 (2⁵)</option>
              <option value="6">64 单位 (2⁶)</option>
            </select>
          </div>
          <div class="lab-field">
            <label for="cacheAssoc">映射方式</label>
            <select id="cacheAssoc">
              <option value="direct">直接映射（1 路）</option>
              <option value="2">2 路组相联</option>
              <option value="4" selected>4 路组相联</option>
              <option value="8">8 路组相联</option>
              <option value="full">全相联映射</option>
            </select>
          </div>
          <div class="lab-field">
            <label for="cacheUnit">编址单位</label>
            <select id="cacheUnit">
              <option value="字" selected>按字编址</option>
              <option value="B">按字节编址</option>
            </select>
          </div>
        </div>

        <div class="bit-bar" id="cacheBitBar" aria-label="主存地址位段分布">
          <div class="bit-seg bit-seg--tag" id="segTag">
            <span class="bit-seg__name">主存字块标记 Tag</span>
            <span class="bit-seg__bits" id="segTagBits">9 位</span>
          </div>
          <div class="bit-seg bit-seg--index" id="segIndex">
            <span class="bit-seg__name" id="segIndexName">组地址 Set Index</span>
            <span class="bit-seg__bits" id="segIndexBits">7 位</span>
          </div>
          <div class="bit-seg bit-seg--offset" id="segOffset">
            <span class="bit-seg__name">块内地址 Offset</span>
            <span class="bit-seg__bits" id="segOffsetBits">2 位</span>
          </div>
        </div>

        <div class="lab-readout" id="cacheReadout"></div>
        <div class="callout-box callout-box--formula" style="margin-top:16px;" id="cacheFormulaBox"></div>
        ${global.COAnim ? global.COAnim.renderCacheSimHtml() : ''}
      </section>
    `;
  }

  function renderIeeeLabHtml() {
    return `
      <section class="apple-card lab-card" id="ieeeLab" tabindex="-1" data-reveal>
        <div class="section-head" style="margin-bottom:8px;">
          <div>
            <div class="section-eyebrow">第 6 章 · 计算机的运算方法交互实验</div>
            <h2 class="section-title" style="font-size:24px;">IEEE 754 单精度浮点数 & 8 位定点编码器</h2>
            <p class="section-sub">输入十进制小数或直接点击任意二进制位翻转，实时验证符号位 S、移码阶码 E、隐含前导 1 尾数 M 与 16 进制机器码。</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn--tinted btn--sm" type="button" data-ieee-preset="-13.625">-13.625</button>
            <button class="btn btn--tinted btn--sm" type="button" data-ieee-preset="0.15625">0.15625</button>
            <button class="btn btn--tinted btn--sm" type="button" data-ieee-preset="-0.75">-0.75</button>
            <button class="btn btn--surface btn--sm" type="button" data-ieee-preset="100.25">100.25</button>
          </div>
        </div>

        <div class="lab-controls">
          <div class="lab-field">
            <label for="ieeeDecInput">十进制浮点值</label>
            <input id="ieeeDecInput" type="text" value="-13.625" />
          </div>
          <div class="lab-field">
            <label for="ieeeHexInput">32 位十六进制机器码</label>
            <input id="ieeeHexInput" type="text" value="C15A0000" />
          </div>
          <div class="lab-field">
            <label for="fixedIntInput">8 位有符号定点整数（-128 ~ +127）</label>
            <input id="fixedIntInput" type="number" min="-128" max="127" value="-45" />
          </div>
        </div>

        <div class="ieee-bits" id="ieeeBitsBoard"></div>
        <div class="lab-readout" id="ieeeReadout"></div>

        <div class="callout-box callout-box--steps" style="margin-top:16px;">
          <div class="callout-box__title">8 位定点整数：原码 / 反码 / 补码 / 移码 实时对照</div>
          <div class="lab-readout" style="margin-top:6px;" id="fixedReadout"></div>
        </div>
      </section>
    `;
  }

  function renderLabView() {
    const anim = global.COAnim;
    return `
      <div class="container lab-shell view-enter">
        <div class="section-head">
          <div>
            <div class="section-eyebrow">Interactive Principle Lab</div>
            <h1 class="section-title">复习课动态原理实验室</h1>
            <p class="section-sub">围绕《复习课》高频计算、简答与应用大题，提供可单步推演、可调参数、可对照例题的硬件原理动画与实时编码实验。</p>
          </div>
        </div>
        <nav class="lab-jump-bar" aria-label="实验项目快速跳转">
          <button type="button" class="chip" data-lab-jump="cpuCycleLab">第8-9章 CPU 指令周期</button>
          <button type="button" class="chip" data-lab-jump="pipelineLab">第8章 指令流水线</button>
          <button type="button" class="chip" data-lab-jump="cacheLab">第4章 Cache 映射与替换</button>
          <button type="button" class="chip" data-lab-jump="ioDmaLab">第5章 查询 / 中断 / DMA</button>
          <button type="button" class="chip" data-lab-jump="boothLab">第6章 Booth 乘法</button>
          <button type="button" class="chip" data-lab-jump="busArbLab">第3章 总线判优</button>
          <button type="button" class="chip" data-lab-jump="ieeeLab">第6章 IEEE 754 编码</button>
        </nav>
        <div class="lab-grid">
          ${anim ? anim.renderCpuCycleHtml() : ''}
          ${anim ? anim.renderPipelineHtml() : ''}
          ${renderCacheLabHtml()}
          ${anim ? anim.renderIoDmaHtml() : ''}
          ${anim ? anim.renderBoothHtml() : ''}
          ${anim ? anim.renderBusArbHtml() : ''}
          ${renderIeeeLabHtml()}
        </div>
      </div>
    `;
  }

  function mountCacheLab(root) {
    const mmEl = root.querySelector('#cacheMmExp');
    const cEl = root.querySelector('#cacheSizeExp');
    const bEl = root.querySelector('#cacheBlockExp');
    const aEl = root.querySelector('#cacheAssoc');
    const uEl = root.querySelector('#cacheUnit');
    if (!mmEl) return;

    function update() {
      let mmExp = Number(mmEl.value);
      let cExp = Number(cEl.value);
      let bExp = Number(bEl.value);
      if (cExp >= mmExp) { cExp = Math.max(bExp + 1, mmExp - 2); cEl.value = String(cExp); }
      if (bExp >= cExp) { bExp = cExp - 1; bEl.value = String(bExp); }

      const assoc = aEl.value;
      const unit = uEl.value;
      const cacheLinesExp = cExp - bExp;
      const cacheLines = Math.pow(2, cacheLinesExp);
      const offsetBits = bExp;

      let indexBits = 0;
      let indexLabel = '无索引字段';
      let setsCount = 1;
      let wayCount = 1;

      if (assoc === 'direct') {
        indexBits = cacheLinesExp;
        indexLabel = 'Cache 块号 Line';
        setsCount = cacheLines;
        wayCount = 1;
      } else if (assoc === 'full') {
        indexBits = 0;
        indexLabel = '全相联无组号';
        setsCount = 1;
        wayCount = cacheLines;
      } else {
        wayCount = Math.min(Number(assoc), cacheLines);
        const wayExp = log2Int(wayCount);
        indexBits = Math.max(0, cacheLinesExp - wayExp);
        setsCount = Math.pow(2, indexBits);
        indexLabel = `${wayCount}路组号 Set`;
      }

      const tagBits = Math.max(0, mmExp - indexBits - offsetBits);

      const segTag = root.querySelector('#segTag');
      const segIndex = root.querySelector('#segIndex');
      const segOffset = root.querySelector('#segOffset');

      segTag.style.flexGrow = String(Math.max(tagBits, 1));
      segIndex.style.flexGrow = String(indexBits);
      segIndex.style.display = indexBits > 0 ? 'flex' : 'none';
      segOffset.style.flexGrow = String(Math.max(offsetBits, 1));

      root.querySelector('#segTagBits').textContent = `${tagBits} 位`;
      root.querySelector('#segIndexName').textContent = indexLabel;
      root.querySelector('#segIndexBits').textContent = `${indexBits} 位`;
      root.querySelector('#segOffsetBits').textContent = `${offsetBits} 位`;

      const tagArrayBits = cacheLines * (tagBits + 1);
      root.querySelector('#cacheReadout').innerHTML = `
        <div class="lab-stat"><div class="lab-stat__k">主存总地址位宽</div><div class="lab-stat__v">${mmExp} bit</div></div>
        <div class="lab-stat"><div class="lab-stat__k">Cache 总块数</div><div class="lab-stat__v">${cacheLines.toLocaleString()} 块 (2^${cacheLinesExp})</div></div>
        <div class="lab-stat"><div class="lab-stat__k">组数 × 路数</div><div class="lab-stat__v">${setsCount.toLocaleString()} 组 × ${wayCount} 路</div></div>
        <div class="lab-stat"><div class="lab-stat__k">Tag + 有效位开销</div><div class="lab-stat__v">${tagArrayBits.toLocaleString()} bit (${(tagArrayBits / 8192).toFixed(2)} KB)</div></div>
      `;

      const md = global.COMarkdown;
      const formulaTex = assoc === 'full'
        ? `\\text{主存地址 } ${mmExp}\\text{ 位} = \\text{Tag}(${tagBits}) + \\text{Offset}(${offsetBits}),\\quad \\text{块内地址 } \\log_2(${Math.pow(2, bExp)}\\text{${unit}}) = ${offsetBits}\\text{ 位}`
        : `\\text{主存地址 } ${mmExp}\\text{ 位} = \\text{Tag}(${tagBits}) + \\text{Index}(${indexBits}) + \\text{Offset}(${offsetBits}),\\quad \\text{组数 } = \\frac{2^{${cExp}}/2^{${bExp}}}{${wayCount}} = 2^{${indexBits}}`;

      root.querySelector('#cacheFormulaBox').innerHTML = `
        <div class="callout-box__title">实时地址格式推导</div>
        <div class="formula-pill">${md.renderMath(formulaTex, false)}</div>
      `;
    }

    [mmEl, cEl, bEl, aEl, uEl].forEach((el) => el.addEventListener('change', update));
    const presetBtns = [...root.querySelectorAll('[data-cache-preset]')];
    presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.getAttribute('data-cache-preset');
        presetBtns.forEach((b) => {
          const on = b === btn;
          b.classList.toggle('btn--primary', on);
          b.classList.toggle('btn--surface', !on);
        });
        if (p === 'ex3-word') {
          mmEl.value = '18'; cEl.value = '11'; bEl.value = '2'; aEl.value = '4'; uEl.value = '字';
        } else if (p === 'ex3-byte') {
          mmEl.value = '20'; cEl.value = '13'; bEl.value = '4'; aEl.value = '4'; uEl.value = 'B';
        } else {
          mmEl.value = '32'; cEl.value = '16'; bEl.value = '6'; aEl.value = '8'; uEl.value = 'B';
        }
        update();
      });
    });

    update();
  }

  function mountIeeeLab(root) {
    const decEl = root.querySelector('#ieeeDecInput');
    const hexEl = root.querySelector('#ieeeHexInput');
    const fixedEl = root.querySelector('#fixedIntInput');
    const board = root.querySelector('#ieeeBitsBoard');
    const readout = root.querySelector('#ieeeReadout');
    const fixedOut = root.querySelector('#fixedReadout');
    if (!decEl || !board) return;

    const buf = new ArrayBuffer(4);
    const dv = new DataView(buf);
    let currentUint = 0xc15a0000;

    function floatToUint(val) {
      dv.setFloat32(0, val, false);
      return dv.getUint32(0, false);
    }
    function uintToFloat(u) {
      dv.setUint32(0, u >>> 0, false);
      return dv.getFloat32(0, false);
    }

    function renderBits(fromSource) {
      const u = currentUint >>> 0;
      const bin = u.toString(2).padStart(32, '0');
      const sBit = bin[0];
      const eBits = bin.slice(1, 9);
      const mBits = bin.slice(9);
      const eRaw = parseInt(eBits, 2);
      const val = uintToFloat(u);
      const hex = u.toString(16).toUpperCase().padStart(8, '0');

      if (fromSource !== 'dec') decEl.value = Object.is(val, -0) ? '-0' : String(val);
      if (fromSource !== 'hex') hexEl.value = hex;

      const makeCells = (bits, startIdx, cls) => bits.split('').map((b, i) => {
        const bitPos = 31 - (startIdx + i);
        return `<button type="button" class="bit-cell bit-cell--${cls} ${b === '1' ? 'is-one' : ''}" data-bit="${bitPos}" title="Bit ${bitPos}（点击翻转）">${b}</button>`;
      }).join('');

      board.innerHTML = `
        <div class="ieee-group ieee-group--s">
          <div class="ieee-group__label">符号 S (1位)</div>
          <div class="ieee-group__row">${makeCells(sBit, 0, 's')}</div>
        </div>
        <div class="ieee-group ieee-group--e">
          <div class="ieee-group__label">移码阶码 E (8位, 偏置127)</div>
          <div class="ieee-group__row">${makeCells(eBits, 1, 'e')}</div>
        </div>
        <div class="ieee-group ieee-group--m" style="flex:1;">
          <div class="ieee-group__label">尾数 M (23位, 规格化隐含前导 1)</div>
          <div class="ieee-group__row">${makeCells(mBits, 9, 'm')}</div>
        </div>
      `;

      let kind = '规格化数';
      let expDesc = `${eRaw} - 127 = ${eRaw - 127}`;
      if (eRaw === 0) {
        kind = parseInt(mBits, 2) === 0 ? (sBit === '1' ? '负零 (-0)' : '正零 (+0)') : '非规格化数';
        expDesc = '-126（无隐含前导 1）';
      } else if (eRaw === 255) {
        kind = parseInt(mBits, 2) === 0 ? (sBit === '1' ? '-∞' : '+∞') : 'NaN';
        expDesc = '特殊值 (E=255)';
      }

      readout.innerHTML = `
        <div class="lab-stat"><div class="lab-stat__k">数值类型</div><div class="lab-stat__v">${kind}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">真实阶码 e</div><div class="lab-stat__v">${expDesc}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">16 进制机器码</div><div class="lab-stat__v">0x${hex}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">精确十进制值</div><div class="lab-stat__v">${Object.is(val, -0) ? '-0' : val}</div></div>
      `;
    }

    function updateFixed() {
      let n = parseInt(fixedEl.value, 10);
      if (Number.isNaN(n)) n = 0;
      n = Math.max(-128, Math.min(127, n));
      const pad7 = (x) => Math.abs(x).toString(2).padStart(7, '0');
      const orig = n === -128 ? '不可表示（范围 -127~+127）' : (n < 0 ? '1' : '0') + pad7(n);
      const ones = n === -128
        ? '不可表示（范围 -127~+127）'
        : (n >= 0 ? '0' + pad7(n) : '1' + pad7(n).replace(/[01]/g, (c) => (c === '0' ? '1' : '0')));
      const twos = ((n + 256) & 0xff).toString(2).padStart(8, '0');
      const bias = ((n + 128) & 0xff).toString(2).padStart(8, '0');

      fixedOut.innerHTML = `
        <div class="lab-stat"><div class="lab-stat__k">原码 [x]原</div><div class="lab-stat__v">${orig}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">反码 [x]反</div><div class="lab-stat__v">${ones}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">补码 [x]补</div><div class="lab-stat__v">${twos}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">移码 [x]移（偏置128）</div><div class="lab-stat__v">${bias}</div></div>
      `;
    }

    board.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bit]');
      if (!btn) return;
      const bit = Number(btn.getAttribute('data-bit'));
      currentUint = (currentUint ^ (1 << bit)) >>> 0;
      renderBits('bits');
    });

    decEl.addEventListener('input', () => {
      const v = Number(decEl.value.trim());
      if (!Number.isNaN(v)) {
        currentUint = floatToUint(v);
        renderBits('dec');
      }
    });

    hexEl.addEventListener('input', () => {
      const clean = hexEl.value.trim().replace(/^0x/i, '');
      if (/^[0-9a-fA-F]{8}$/.test(clean)) {
        currentUint = parseInt(clean, 16) >>> 0;
        renderBits('hex');
      }
    });

    fixedEl.addEventListener('input', updateFixed);

    root.querySelectorAll('[data-ieee-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = Number(btn.getAttribute('data-ieee-preset'));
        currentUint = floatToUint(v);
        renderBits('preset');
      });
    });

    renderBits('init');
    updateFixed();
  }

  let activePlayers = [];

  function registerPlayer(player) {
    if (player && typeof player.destroy === 'function') activePlayers.push(player);
  }

  function unmount() {
    activePlayers.forEach((p) => { try { p.destroy(); } catch (_) {} });
    activePlayers = [];
  }

  global.COLab = {
    renderLabView,
    unmount,
    mount(root, presetOpt) {
      unmount();
      root.querySelectorAll('[data-lab-jump]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = root.querySelector('#' + btn.dataset.labJump);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            target.focus({ preventScroll: true });
          }
        });
      });
      mountCacheLab(root);
      mountIeeeLab(root);
      const anim = global.COAnim;
      if (anim) {
        const pFor = (id) => (presetOpt && presetOpt.labId === id ? presetOpt.preset : '');
        anim.mountCpuCycle(root, registerPlayer, pFor('cpuCycleLab'));
        anim.mountPipeline(root, registerPlayer, pFor('pipelineLab'));
        anim.mountCacheSim(root, registerPlayer);
        anim.mountIoDma(root, registerPlayer, pFor('ioDmaLab'));
        anim.mountBooth(root, registerPlayer);
        anim.mountBusArb(root, registerPlayer);
      }
    }
  };
})(window);
