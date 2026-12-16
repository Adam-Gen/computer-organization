/* ==========================================================================
   Computer Organization Interactive Principle Animations (100% Offline)
   Aligned with 复习课.pptx & 典型例题解析.pptx:
     1. CPU Instruction Cycle & Micro-Operation Datapath (Ch01/08/09)
     2. Instruction Pipeline Space-Time & Hazards (Ch08)
     3. Cache Hit/Miss & LRU/FIFO/LFU Replacement (Ch04, embedded in #cacheLab)
     4. I/O Transfer Flows: Polling / Interrupt / DMA (Ch05/08)
     5. Booth Two's-Complement Multiplication (Ch06)
     6. Centralized Bus Arbitration: Daisy / Counter / Independent (Ch03)
   ========================================================================== */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isReducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function centerActiveTrace(listEl) {
    if (!listEl) return;
    const cur = listEl.querySelector('.is-current');
    if (!cur) return;
    const targetTop = cur.offsetTop - (listEl.clientHeight - cur.offsetHeight) / 2;
    listEl.scrollTop = Math.max(0, targetTop);
  }

  /* ========================================================================
     SHARED UNIFIED PLAYBACK CONTROLLER
     ======================================================================== */
  function renderPlayerBarHtml(prefix, ariaLabel) {
    return `
      <div class="anim-toolbar" data-player-bar="${prefix}" role="region" aria-label="${esc(ariaLabel)}播放控制">
        <div class="anim-toolbar__btns">
          <button type="button" class="btn btn--primary btn--sm" data-act="toggle" aria-pressed="false">▶ 播放</button>
          <button type="button" class="btn btn--surface btn--sm" data-act="prev" aria-label="上一步">‹ 上一步</button>
          <button type="button" class="btn btn--surface btn--sm" data-act="next" aria-label="下一步">下一步 ›</button>
          <button type="button" class="btn btn--ghost btn--sm" data-act="reset">重置</button>
        </div>
        <div class="anim-toolbar__scrub">
          <input type="range" class="anim-scrubber" data-act="scrub" min="0" max="1" value="0" aria-label="步骤进度条" />
          <span class="anim-step-badge" data-role="counter">1 / 1</span>
        </div>
        <div class="anim-toolbar__speed" role="group" aria-label="播放速度">
          <button type="button" class="chip" data-speed="0.6">0.6×</button>
          <button type="button" class="chip is-active" data-speed="1">1×</button>
          <button type="button" class="chip" data-speed="1.6">1.6×</button>
        </div>
      </div>
    `;
  }

  function createPlayer(opts) {
    const host = opts.host;
    const bar = opts.bar || host.querySelector('[data-player-bar]');
    const baseMs = opts.baseMs || 1250;
    let total = Math.max(1, opts.totalSteps || 1);
    let idx = 0;
    let speed = 1;
    let timer = null;
    let destroyed = false;

    const toggleBtn = bar?.querySelector('[data-act="toggle"]');
    const prevBtn = bar?.querySelector('[data-act="prev"]');
    const nextBtn = bar?.querySelector('[data-act="next"]');
    const resetBtn = bar?.querySelector('[data-act="reset"]');
    const scrubber = bar?.querySelector('[data-act="scrub"]');
    const counter = bar?.querySelector('[data-role="counter"]');
    const speedBtns = bar ? [...bar.querySelectorAll('[data-speed]')] : [];

    function syncBar() {
      if (!bar) return;
      if (toggleBtn) {
        toggleBtn.textContent = timer ? '❚❚ 暂停' : (idx >= total - 1 ? '↻ 重播' : '▶ 播放');
        toggleBtn.setAttribute('aria-pressed', timer ? 'true' : 'false');
      }
      if (prevBtn) prevBtn.disabled = idx <= 0;
      if (nextBtn) nextBtn.disabled = idx >= total - 1;
      if (scrubber) {
        scrubber.max = String(Math.max(0, total - 1));
        scrubber.value = String(idx);
      }
      if (counter) counter.textContent = `${idx + 1} / ${total}`;
      speedBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.speed) === speed));
    }

    function render() {
      if (destroyed) return;
      syncBar();
      opts.onRender(idx, { playing: !!timer, total });
    }

    function pause() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      syncBar();
    }

    function schedule() {
      if (timer) clearInterval(timer);
      const interval = Math.max(260, Math.round(baseMs / speed));
      timer = setInterval(() => {
        if (destroyed) { pause(); return; }
        if (idx >= total - 1) {
          pause();
          return;
        }
        idx += 1;
        render();
      }, interval);
      syncBar();
    }

    function play() {
      if (destroyed) return;
      if (idx >= total - 1) idx = 0;
      render();
      schedule();
    }

    function toggle() {
      if (timer) pause();
      else play();
    }

    function goTo(targetIdx, stopPlaying = true) {
      if (stopPlaying) pause();
      idx = Math.max(0, Math.min(total - 1, targetIdx));
      render();
    }

    function next() { goTo(idx + 1, true); }
    function prev() { goTo(idx - 1, true); }
    function reset() { goTo(0, true); }

    function setTotal(newTotal, startIdx = 0) {
      pause();
      total = Math.max(1, newTotal);
      idx = Math.max(0, Math.min(total - 1, startIdx));
      render();
    }

    if (toggleBtn) toggleBtn.addEventListener('click', toggle);
    if (prevBtn) prevBtn.addEventListener('click', prev);
    if (nextBtn) nextBtn.addEventListener('click', next);
    if (resetBtn) resetBtn.addEventListener('click', reset);
    if (scrubber) scrubber.addEventListener('input', () => goTo(Number(scrubber.value), true));
    speedBtns.forEach((b) => {
      b.addEventListener('click', () => {
        speed = Number(b.dataset.speed) || 1;
        if (timer) schedule();
        else syncBar();
      });
    });

    const onKeyDown = (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' && e.target.type !== 'range') return;
      if (tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      else if (e.key === ' ' && tag !== 'BUTTON') { e.preventDefault(); toggle(); }
    };
    if (host) host.addEventListener('keydown', onKeyDown);

    const onVisibility = () => {
      if (document.hidden) pause();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    let observer = null;
    if (host && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting && timer) pause();
        });
      }, { threshold: 0 });
      observer.observe(host);
    }

    render();

    return {
      goTo,
      next,
      prev,
      play,
      pause,
      toggle,
      reset,
      setTotal,
      getState() { return { idx, total, playing: !!timer, speed }; },
      destroy() {
        destroyed = true;
        pause();
        if (observer) { observer.disconnect(); observer = null; }
        if (host) host.removeEventListener('keydown', onKeyDown);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onVisibility);
        }
      }
    };
  }

  /* ========================================================================
     PURE ENGINE 1: CPU INSTRUCTION CYCLE & MICRO-OPERATIONS (Ch01/08/09)
     ======================================================================== */
  function buildCpuCycleSteps(opts = {}) {
    const instr = opts.instr || 'ADD_X'; // 'ADD_X' | 'ADD_IND' | 'STA_X' | 'JMP_X'
    const interruptMode = opts.interruptMode || 'none'; // 'none' | 'stack' | 'zero'

    const meta = {
      ADD_X:   { asm: 'ADD 200H',  op: 'ADD', ad: '200H', indirect: false, mem200: '+15',  mem300: '---', desc: '直接访存加法：(M(200H)) + (ACC) → ACC' },
      ADD_IND: { asm: 'ADD @200H', op: 'ADD@', ad: '200H', indirect: true,  mem200: '300H', mem300: '+15', desc: '间接寻址加法：先取 M(200H)=300H 作有效地址，再取 M(300H)=+15 相加' },
      STA_X:   { asm: 'STA 200H',  op: 'STA', ad: '200H', indirect: false, mem200: '00H',  mem300: '---', desc: '存数指令：(ACC) → M(200H)' },
      JMP_X:   { asm: 'JMP 240H',  op: 'JMP', ad: '240H', indirect: false, mem200: '+15',  mem300: '---', desc: '无条件转移：Ad(IR)=240H 直接送 PC' }
    }[instr] || { asm: 'ADD 200H', op: 'ADD', ad: '200H', indirect: false, mem200: '+15', mem300: '---', desc: '' };

    const regs = {
      PC: '100H',
      MAR: '---',
      MDR: '---',
      IR: '---',
      OP: '---',
      Ad: '---',
      CU: '待命',
      ALU: '---',
      ACC: '+20',
      SP: 'FFFH',
      EINT: '1'
    };
    const mem = {
      '000H': '---',
      '100H': meta.asm,
      '200H': meta.mem200,
      '300H': meta.mem300,
      'FFEH': '---'
    };

    const steps = [];
    function push(cycle, microOp, from, to, bus, note, mutate) {
      if (mutate) mutate();
      steps.push({
        stepNo: steps.length + 1,
        cycle,
        microOp,
        from,
        to,
        bus, // 'addr' | 'data' | 'ctrl' | 'alu'
        note,
        regs: { ...regs },
        mem: { ...mem }
      });
    }

    // 1. 取指周期 FE (固定 6 步)
    push('FE', 'PC → MAR', 'PC', 'MAR', 'addr', '将现行指令地址 100H 经地址通路送入 MAR。', () => {
      regs.MAR = regs.PC;
    });
    push('FE', '1 → R', 'CU', 'MM', 'ctrl', '控制单元 CU 发出主存读命令 R=1。', () => {
      regs.CU = '发读命令 (1→R)';
    });
    push('FE', 'M(MAR) → MDR', 'MM', 'MDR', 'data', '主存按地址 100H 读出指令字送入 MDR。', () => {
      regs.MDR = mem['100H'];
    });
    push('FE', 'MDR → IR', 'MDR', 'IR', 'data', '指令字送入指令寄存器 IR，拆出操作码 OP 与地址段 Ad。', () => {
      regs.IR = regs.MDR;
      regs.OP = meta.op;
      regs.Ad = meta.ad;
    });
    push('FE', 'OP(IR) → CU', 'IR', 'CU', 'ctrl', '操作码送控制单元 CU 译码，决定是否进入间址周期。', () => {
      regs.CU = `译码 ${meta.op}`;
    });
    push('FE', '(PC) + 1 → PC', 'PC', 'PC', 'addr', '程序计数器 PC 加 1 指向下一条指令地址 101H。', () => {
      regs.PC = '101H';
    });

    // 2. 间址周期 IND (仅间接寻址, 4 步)
    if (meta.indirect) {
      push('IND', 'Ad(IR) → MAR', 'IR', 'MAR', 'addr', '形式地址 200H 送 MAR，准备从主存读取有效地址。', () => {
        regs.MAR = regs.Ad;
      });
      push('IND', '1 → R', 'CU', 'MM', 'ctrl', 'CU 发出读命令，读取 M(200H) 存放的间接地址。', () => {
        regs.CU = '间址读 (1→R)';
      });
      push('IND', 'M(MAR) → MDR', 'MM', 'MDR', 'data', '主存 M(200H) 读出有效地址 300H 送入 MDR。', () => {
        regs.MDR = mem['200H'];
      });
      push('IND', 'MDR → Ad(IR)', 'MDR', 'IR', 'data', '有效地址 300H 改写 IR 的地址字段 Ad(IR)，注意不改 PC。', () => {
        regs.Ad = regs.MDR;
        regs.IR = `ADD ${regs.Ad}`;
      });
    }

    // 3. 执行周期 EX
    if (instr === 'ADD_X' || instr === 'ADD_IND') {
      const ea = regs.Ad;
      push('EX', 'Ad(IR) → MAR', 'IR', 'MAR', 'addr', `将有效地址 ${ea} 送入 MAR，准备取操作数。`, () => {
        regs.MAR = ea;
      });
      push('EX', '1 → R', 'CU', 'MM', 'ctrl', `CU 发出读命令，读取操作数 M(${ea})。`, () => {
        regs.CU = '取数读 (1→R)';
      });
      push('EX', 'M(MAR) → MDR', 'MM', 'MDR', 'data', `主存读出操作数 ${mem[ea]} 送入 MDR。`, () => {
        regs.MDR = mem[ea];
      });
      push('EX', '(ACC) + (MDR) → ACC', 'MDR', 'ACC', 'alu', 'ALU 计算 (+20) + (+15) = +35，结果写回累加器 ACC。', () => {
        regs.ALU = '20 + 15 = 35';
        regs.ACC = '+35';
        regs.CU = '执行加法完成';
      });
    } else if (instr === 'STA_X') {
      push('EX', 'Ad(IR) → MAR', 'IR', 'MAR', 'addr', '目标存储地址 200H 送入 MAR。', () => {
        regs.MAR = regs.Ad;
      });
      push('EX', '1 → W', 'CU', 'MM', 'ctrl', 'CU 发出主存写命令 W=1。', () => {
        regs.CU = '发写命令 (1→W)';
      });
      push('EX', 'ACC → MDR', 'ACC', 'MDR', 'data', '将累加器 ACC 中的数据 +20 送入 MDR 准备写入。', () => {
        regs.MDR = regs.ACC;
      });
      push('EX', 'MDR → M(MAR)', 'MDR', 'MM', 'data', 'MDR 数据写入主存单元 M(200H)，存数指令执行完成。', () => {
        mem['200H'] = regs.MDR;
        regs.CU = '写主存完成';
      });
    } else if (instr === 'JMP_X') {
      push('EX', 'Ad(IR) → PC', 'IR', 'PC', 'addr', '转移目标地址 240H 直接送 PC，下一条指令将从 240H 取指。', () => {
        regs.PC = regs.Ad;
        regs.CU = '转移地址装入 PC';
      });
    }

    // 4. 中断周期 INT (中断隐指令 6 步)
    if (interruptMode === 'stack' || interruptMode === 'zero') {
      const isStack = interruptMode === 'stack';
      const bpAddr = isStack ? 'FFEH' : '000H';
      push('INT', isStack ? '(SP) - 1 → MAR' : '0 → MAR', isStack ? 'SP' : 'CU', 'MAR', 'addr',
        isStack ? '检测到中断请求！中断隐指令将栈指针减 1 得 FFEH 送 MAR（天然支持嵌套）。'
                : '检测到中断请求！中断隐指令送 0 号地址至 MAR 准备保存断点。', () => {
          if (isStack) regs.SP = 'FFEH';
          regs.MAR = bpAddr;
          regs.CU = '中断隐指令启动';
        });
      push('INT', '1 → W', 'CU', 'MM', 'ctrl', 'CU 发出写命令，准备把断点 PC 写入主存。', () => {
        regs.CU = '保护断点 (1→W)';
      });
      push('INT', 'PC → MDR', 'PC', 'MDR', 'data', `将现行断点地址 PC=${regs.PC} 送入 MDR。`, () => {
        regs.MDR = regs.PC;
      });
      push('INT', 'MDR → M(MAR)', 'MDR', 'MM', 'data', `断点 ${regs.MDR} 写入主存 M(${bpAddr}) 完成保护。`, () => {
        mem[bpAddr] = regs.MDR;
      });
      push('INT', '向量地址 → PC', 'CU', 'PC', 'addr', '硬件将中断向量入口地址 800H 送入 PC，转向中断服务程序。', () => {
        regs.PC = '800H';
      });
      push('INT', '0 → EINT', 'CU', 'EINT', 'ctrl', '硬件关中断 (EINT=0)，防止同级中断打断。中断周期之后将进入下一条指令的取指周期 FE！', () => {
        regs.EINT = '0';
        regs.CU = '关中断 · 待取服务指令';
      });
    }

    const cycles = ['FE'];
    if (meta.indirect) cycles.push('IND');
    cycles.push('EX');
    if (interruptMode !== 'none') cycles.push('INT');

    return { instr, interruptMode, meta, cycles, steps };
  }

  /* ========================================================================
     PURE ENGINE 2: INSTRUCTION PIPELINE SPACE-TIME & HAZARDS (Ch08)
     Uses exact slide order FI / DI / CO / FO / EI / WO for 6-stage mode!
     ======================================================================== */
  function buildPipelineSteps(opts = {}) {
    const scenario = opts.scenario || 'ideal'; // 'ideal' | 'structural' | 'data' | 'control'
    const stagesMode = opts.stagesMode === '5' ? '5' : '6';
    const mitigation = opts.mitigation || 'stall'; // 'stall' | 'solve'

    const STAGES_6 = [
      { id: 'FI', name: '取指' },
      { id: 'DI', name: '译码' },
      { id: 'CO', name: '算址' },
      { id: 'FO', name: '取数' },
      { id: 'EI', name: '执行' },
      { id: 'WO', name: '写数' }
    ];
    const STAGES_5 = [
      { id: 'IF', name: '取指' },
      { id: 'ID', name: '译码' },
      { id: 'EX', name: '执行' },
      { id: 'MEM', name: '访存' },
      { id: 'WB', name: '写回' }
    ];

    let stages = STAGES_6;
    let instructions = [];
    let cells = []; // { row, col (1-based), stage, kind: 'stage'|'bubble'|'conflict'|'flush' }
    let forwardArcs = []; // { fromRow, fromCol, toRow, toCol, label }
    let effectiveInstrs = 0;
    let totalCycles = 0;
    let headline = '';
    let noteByCycle = {};

    if (scenario === 'ideal') {
      stages = stagesMode === '5' ? STAGES_5 : STAGES_6;
      const m = stages.length;
      const n = 6;
      effectiveInstrs = n;
      instructions = Array.from({ length: n }, (_, i) => `指令 I${i + 1}`);
      for (let i = 0; i < n; i++) {
        for (let s = 0; s < m; s++) {
          cells.push({ row: i, col: i + s + 1, stage: stages[s].id, kind: 'stage' });
        }
      }
      totalCycles = m + n - 1;
      headline = `${m} 级理想流水（${stages.map((s) => s.id).join(' → ')}）与串行执行对比`;
      for (let t = 1; t <= totalCycles; t++) {
        if (t < m) noteByCycle[t] = `T${t} 建立阶段：流水线正在装填，当前有 ${t} 条指令重叠执行。`;
        else if (t <= n) noteByCycle[t] = `T${t} 满载稳态：全部 ${m} 个功能段满负荷工作，每拍完成 1 条指令。`;
        else noteByCycle[t] = `T${t} 排空阶段：后续无新指令进入，剩余指令依次收尾完成。`;
      }
    } else if (scenario === 'structural') {
      // Exact cpu-slide-021.png 6-stage FI/DI/CO/FO/EI/WO memory conflict!
      stages = STAGES_6;
      instructions = ['I1: LOAD R1, M1', 'I2: LOAD R2, M2', 'I3: LOAD R3, M3', 'I4: ADD  R4, R5'];
      effectiveInstrs = 4;
      const placeSeq = (row, startCol, bubblesBefore = 0) => {
        for (let b = 0; b < bubblesBefore; b++) {
          cells.push({ row, col: startCol + b, stage: '气泡', kind: 'bubble' });
        }
        stages.forEach((st, sIdx) => {
          cells.push({ row, col: startCol + bubblesBefore + sIdx, stage: st.id, kind: 'stage' });
        });
      };
      placeSeq(0, 1, 0);
      placeSeq(1, 2, 0);
      placeSeq(2, 3, 0);
      if (mitigation === 'stall') {
        // Unified memory: T4 has I1(FO), T5 has I2(FO), T6 has I1(WO)+I3(FO) -> I4 stalls 3 cycles until T7
        placeSeq(3, 4, 3);
        // Mark memory-pressure reference on T4/T6
        cells.forEach((c) => {
          if (c.row === 0 && c.col === 4) c.highlight = 'conflict-src';
          if (c.row === 0 && c.col === 6) c.highlight = 'conflict-src';
        });
        totalCycles = 12;
        headline = '结构相关：单主存下 FI 与 FO/WO 争用存储器 → 后推插入气泡停顿';
        noteByCycle = {
          4: 'T4 发生结构冲突（课件第 21 页）：I1 进入 FO 取操作数占主存，I4 无法同时 FI 取指，被迫插入气泡！',
          5: 'T5 继续停顿：I2 进入 FO 占主存，I4 再停 1 拍气泡。',
          6: 'T6 继续停顿：I1(WO) 与 I3(FO) 占用数据访存，I4 第 3 拍气泡让步。',
          7: 'T7 冲突解除：I4 终于进入 FI 取指，总耗时从 9 拍拖长到 12 拍。'
        };
      } else {
        // Harvard split I-Mem & D-Mem: FI and FO do not collide!
        placeSeq(3, 4, 0);
        totalCycles = 9;
        headline = '缓解方案：哈佛结构（指令存储器与数据存储器分开）消除取指/取数冲突';
        noteByCycle = {
          4: 'T4 无冲突：指令存与数据存独立，I1 读数据存 FO 与 I4 读指令存 FI 并行执行！',
          6: 'T6 高效重叠：I1 完成 WO、I4 进入 CO，零气泡满速推进。',
          9: 'T9 全部结束：4 条指令仅耗时 9 拍，比停顿方案节省 3 个时钟周期。'
        };
      }
    } else if (scenario === 'data') {
      // Exact ch08-kp04 RAW example: SUB R1,R2,R3 followed by ADD R4,R5,R1
      stages = STAGES_5;
      instructions = ['I1: SUB R1, R2, R3', 'I2: ADD R4, R5, R1', 'I3: AND R6, R1, R7', 'I4: OR  R8, R9, R10'];
      effectiveInstrs = 4;
      const place5 = (row, seq) => seq.forEach(([col, stage, kind]) => cells.push({ row, col, stage, kind }));
      place5(0, [[1,'IF','stage'],[2,'ID','stage'],[3,'EX','stage'],[4,'MEM','stage'],[5,'WB','stage']]);
      if (mitigation === 'stall') {
        // Wait for I1 WB at T5 before I2 EX at T6 -> 2 bubbles after ID
        place5(1, [[2,'IF','stage'],[3,'ID','stage'],[4,'气泡','bubble'],[5,'气泡','bubble'],[6,'EX','stage'],[7,'MEM','stage'],[8,'WB','stage']]);
        place5(2, [[3,'IF','stage'],[4,'气泡','bubble'],[5,'气泡','bubble'],[6,'ID','stage'],[7,'EX','stage'],[8,'MEM','stage'],[9,'WB','stage']]);
        place5(3, [[6,'IF','stage'],[7,'ID','stage'],[8,'EX','stage'],[9,'MEM','stage'],[10,'WB','stage']]);
        totalCycles = 10;
        headline = '数据相关（写后读 RAW）：无旁路时后推 2 拍等待 I1 写回 R1';
        noteByCycle = {
          3: 'T3 I1 在 EX 算出 R1 新值，但尚未写回寄存器堆；I2 译码发现需要读取 R1（RAW 相关）。',
          4: 'T4 插入第 1 拍气泡：I2 无法读取旧 R1，被迫暂停等待 I1 写回。',
          5: 'T5 插入第 2 拍气泡：I1 在本拍 WB 将 R1 写回寄存器堆。',
          6: 'T6 I2 终于读到最新 R1 进入 EX，总时间拉长至 10 拍。'
        };
      } else {
        place5(1, [[2,'IF','stage'],[3,'ID','stage'],[4,'EX','stage'],[5,'MEM','stage'],[6,'WB','stage']]);
        place5(2, [[3,'IF','stage'],[4,'ID','stage'],[5,'EX','stage'],[6,'MEM','stage'],[7,'WB','stage']]);
        place5(3, [[4,'IF','stage'],[5,'ID','stage'],[6,'EX','stage'],[7,'MEM','stage'],[8,'WB','stage']]);
        forwardArcs = [
          { fromRow: 0, fromCol: 3, toRow: 1, toCol: 4, label: '旁路转发 R1 (EX→EX)' },
          { fromRow: 0, fromCol: 4, toRow: 2, toCol: 5, label: '旁路转发 R1 (MEM→EX)' }
        ];
        totalCycles = 8;
        headline = '缓解方案：旁路技术（转发）直接将 SUB 结果送入 ALU，零停顿';
        noteByCycle = {
          3: 'T3 I1 在 EX 结束产生 R1 新值，无需等 WB，立即经旁路通路向前转发！',
          4: 'T4 旁路生效：I2 的 EX 直接接收来自 I1(EX) 转发的 R1，气泡完全消除！',
          5: 'T5 再次转发：I3 的 EX 接收来自 I1(MEM) 流水段寄存器的 R1，4 条指令仅需 8 拍。'
        };
      }
    } else {
      // Control hazard: exact ch08-kp04 CPX #N + BNE M
      stages = STAGES_5;
      const place5 = (row, seq) => seq.forEach(([col, stage, kind]) => cells.push({ row, col, stage, kind }));
      if (mitigation === 'stall') {
        instructions = ['I1: CPX #N', 'I2: BNE M (转移成立)', 'I3: 顺序预取(作废)', 'I4: 顺序预取(作废)', 'I5: M: LDA R5, X'];
        effectiveInstrs = 3;
        place5(0, [[1,'IF','stage'],[2,'ID','stage'],[3,'EX','stage'],[4,'MEM','stage'],[5,'WB','stage']]);
        place5(1, [[2,'IF','stage'],[3,'ID','stage'],[4,'EX','stage'],[5,'MEM','stage'],[6,'WB','stage']]);
        place5(2, [[3,'IF','flush'],[4,'ID','flush']]);
        place5(3, [[4,'IF','flush']]);
        place5(4, [[5,'IF','stage'],[6,'ID','stage'],[7,'EX','stage'],[8,'MEM','stage'],[9,'WB','stage']]);
        totalCycles = 9;
        headline = '控制相关（转移损失）：BNE 在 T4 确认转移，顺序预取的 I3、I4 全部作废';
        noteByCycle = {
          3: 'T3 BNE 尚在译码，流水线按默认顺序错误预取了 I3。',
          4: 'T4 BNE 在 EX 判定转移成立！已进入流水线的 I3、I4 被冲洗作废，产生 2 拍转移损失。',
          5: 'T5 重新从目标地址 M 取指 I5，有效 3 条指令共耗 9 拍。'
        };
      } else {
        instructions = ['I1: CPX #N', 'I2: BNE M (预测转移)', 'I5: M: LDA R5, X'];
        effectiveInstrs = 3;
        place5(0, [[1,'IF','stage'],[2,'ID','stage'],[3,'EX','stage'],[4,'MEM','stage'],[5,'WB','stage']]);
        place5(1, [[2,'IF','stage'],[3,'ID','stage'],[4,'EX','stage'],[5,'MEM','stage'],[6,'WB','stage']]);
        place5(2, [[3,'IF','stage'],[4,'ID','stage'],[5,'EX','stage'],[6,'MEM','stage'],[7,'WB','stage']]);
        totalCycles = 7;
        headline = '缓解方案：猜测法（分支预测命中）直接沿目标 M 预取，消除转移损失';
        noteByCycle = {
          3: 'T3 分支预测器猜中转移成立，T3 直接从目标地址 M 预取 I5！',
          4: 'T4 BNE 在 EX 验证预测命中，无需冲洗流水线。',
          7: 'T7 有效 3 条指令仅耗 7 拍完成，消除 2 拍转移损失。'
        };
      }
    }

    const m = stages.length;
    const serialCycles = effectiveInstrs * m;
    const usefulCells = cells.filter((c) => c.kind === 'stage').length;
    const bubbles = cells.filter((c) => c.kind === 'bubble').length;
    const flushes = cells.filter((c) => c.kind === 'flush').length;
    const metrics = {
      m,
      n: effectiveInstrs,
      totalCycles,
      serialCycles,
      bubbles,
      flushes,
      throughput: Number((effectiveInstrs / totalCycles).toFixed(3)),
      speedup: Number((serialCycles / totalCycles).toFixed(2)),
      efficiencyPct: Number(((usefulCells / (m * totalCycles)) * 100).toFixed(1))
    };

    const steps = [];
    for (let t = 1; t <= totalCycles; t++) {
      const active = cells.filter((c) => c.col === t);
      const activeDesc = active.map((c) => `${instructions[c.row].split(':')[0]}(${c.stage})`).join(' · ');
      steps.push({
        cycle: t,
        note: noteByCycle[t] || `T${t} 拍活动段：${activeDesc || '排空完成'}。`
      });
    }

    return { scenario, stagesMode, mitigation, stages, instructions, cells, forwardArcs, totalCycles, serialCycles, metrics, headline, steps };
  }

  /* ========================================================================
     PURE ENGINE 3: CACHE HIT/MISS & LRU/FIFO/LFU REPLACEMENT (Ch04)
     ======================================================================== */
  function parseCacheTokens(sequenceText) {
    const raw = String(sequenceText || '')
      .split(/[\s,，;；、]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    let warning = '';
    let sliced = raw;
    if (!raw.length) {
      warning = '访问序列为空，已使用默认序列 0, 4, 0, 4。';
      sliced = ['0', '4', '0', '4'];
    } else if (raw.length > 24) {
      warning = '序列超过 24 项，已自动截取前 24 次访问。';
      sliced = raw.slice(0, 24);
    }
    const tokens = sliced.map((tok) => {
      if (/^\d+$/.test(tok)) {
        const num = parseInt(tok, 10);
        return { label: String(num), blockNum: num };
      }
      if (/^[a-zA-Z]$/.test(tok)) {
        const lower = tok.toLowerCase();
        return { label: lower, blockNum: lower.charCodeAt(0) - 97 };
      }
      const clean = tok.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || '0';
      let sum = 0;
      for (let i = 0; i < clean.length; i++) sum += clean.charCodeAt(i);
      return { label: clean, blockNum: sum };
    });
    return { tokens, warning };
  }

  function buildCacheSimSteps(opts = {}) {
    const mapping = opts.mapping || 'full'; // 'direct' | '2way' | 'full'
    const policy = opts.policy || 'LRU'; // 'LRU' | 'FIFO' | 'LFU'
    const { tokens, warning } = parseCacheTokens(opts.sequenceText ?? 'a,b,c,d,b,b,c,c,d,d,a,e');

    const cfg = {
      direct: { sets: 4, ways: 1, title: '直接映射（4 组 × 1 路）' },
      '2way': { sets: 2, ways: 2, title: '2 路组相联（2 组 × 2 路）' },
      full:   { sets: 1, ways: 4, title: '全相联（1 组 × 4 路）' }
    }[mapping] || { sets: 1, ways: 4, title: '全相联（1 组 × 4 路）' };

    const state = Array.from({ length: cfg.sets }, () =>
      Array.from({ length: cfg.ways }, () => ({ valid: false, label: '', blockNum: -1, loadedAt: 0, lastUsed: 0, freq: 0 }))
    );

    const steps = [];
    let hits = 0;
    let misses = 0;

    tokens.forEach((tok, idx) => {
      const time = idx + 1;
      const setIdx = ((tok.blockNum % cfg.sets) + cfg.sets) % cfg.sets;
      const group = state[setIdx];
      let hitWay = group.findIndex((slot) => slot.valid && slot.label === tok.label);
      let hit = hitWay >= 0;
      let targetWay = hitWay;
      let evicted = null;
      let reason = '';

      if (hit) {
        hits += 1;
        const slot = group[hitWay];
        slot.lastUsed = time;
        slot.freq += 1;
        reason = `访问块 ${tok.label} → 映射到第 ${setIdx} 组，在第 ${hitWay} 路命中（Hit）！累计访问 ${slot.freq} 次。`;
      } else {
        misses += 1;
        const emptyWay = group.findIndex((slot) => !slot.valid);
        if (emptyWay >= 0) {
          targetWay = emptyWay;
          group[targetWay] = { valid: true, label: tok.label, blockNum: tok.blockNum, loadedAt: time, lastUsed: time, freq: 1 };
          reason = `访问块 ${tok.label} → 第 ${setIdx} 组未命中（冷启动），直接装入空槽第 ${targetWay} 路。`;
        } else {
          // Select victim according to replacement policy
          let victim = 0;
          for (let w = 1; w < group.length; w++) {
            const cur = group[w];
            const best = group[victim];
            if (policy === 'FIFO') {
              if (cur.loadedAt < best.loadedAt) victim = w;
            } else if (policy === 'LRU') {
              if (cur.lastUsed < best.lastUsed) victim = w;
            } else {
              // LFU: smallest freq; tie-break by earliest loadedAt
              if (cur.freq < best.freq || (cur.freq === best.freq && cur.loadedAt < best.loadedAt)) {
                victim = w;
              }
            }
          }
          targetWay = victim;
          const old = group[victim];
          evicted = { label: old.label, loadedAt: old.loadedAt, lastUsed: old.lastUsed, freq: old.freq };
          group[victim] = { valid: true, label: tok.label, blockNum: tok.blockNum, loadedAt: time, lastUsed: time, freq: 1 };
          const metricDesc = policy === 'LRU'
            ? `最久未用（上次访问于第 ${old.lastUsed} 拍）`
            : (policy === 'LFU' ? `访问次数最少（仅 ${old.freq} 次）` : `最早装入（第 ${old.loadedAt} 拍入队）`);
          reason = `访问块 ${tok.label} → 第 ${setIdx} 组已满未命中！按 ${policy} 淘汰第 ${victim} 路的块 ${old.label}（${metricDesc}），换入块 ${tok.label}。`;
        }
      }

      const snapshot = state.map((g) => g.map((s) => ({ ...s })));
      steps.push({
        stepNo: time,
        token: tok,
        setIdx,
        wayIdx: targetWay,
        hit,
        evicted,
        hits,
        misses,
        hitRatePct: Number(((hits / time) * 100).toFixed(1)),
        reason,
        setsSnapshot: snapshot
      });
    });

    return {
      mapping,
      policy,
      sets: cfg.sets,
      ways: cfg.ways,
      title: cfg.title,
      warning,
      tokens,
      steps,
      summary: {
        total: tokens.length,
        hits,
        misses,
        hitRatePct: tokens.length ? Number(((hits / tokens.length) * 100).toFixed(1)) : 0
      }
    };
  }

  /* ========================================================================
     PURE ENGINE 4: I/O TRANSFER FLOWS — POLLING / INTERRUPT / DMA (Ch05/08)
     ======================================================================== */
  function buildIoDmaSteps(opts = {}) {
    const mode = opts.mode || 'dma'; // 'polling' | 'interrupt' | 'dma'

    if (mode === 'polling') {
      return {
        mode,
        title: '程序查询方式（6 步接口工作流程）',
        cpuStateLegend: 'CPU 在外设准备期间反复查询状态位 D，踏步空等，高速设备占用率可达 100%。',
        timeline: [
          { label: '启动外设', width: 12, kind: 'io' },
          { label: '踏步查询等待 D=1（CPU 空转）', width: 58, kind: 'wait' },
          { label: '传送数据', width: 18, kind: 'io' },
          { label: '修改计数', width: 12, kind: 'io' }
        ],
        steps: [
          { stepNo: 1, tag: '启动', from: 'CPU', to: 'IFACE', bus: 'ctrl', signal: 'SEL + 启动 → B=1',
            regs: { SEL: '选中', B: '1 (工作)', D: '0 (未就绪)', DBR: '空', CPU: '发启动命令' },
            note: '步骤 1：CPU 经设备选择电路 SEL 选中接口，置工作触发器 B=1 启动外设。', cpuPhase: 0 },
          { stepNo: 2, tag: '踏步等待', from: 'CPU', to: 'IFACE', bus: 'ctrl', signal: '读状态 D=0？',
            regs: { SEL: '选中', B: '1 (工作)', D: '0 (未就绪)', DBR: '准备中', CPU: '循环查询空等' },
            note: '步骤 2：外设正在准备数据，CPU 反复读取 D 状态；因 D=0 只能原地踏步等待，无法执行其他程序。', cpuPhase: 1 },
          { stepNo: 3, tag: '设备就绪', from: 'DEV', to: 'IFACE', bus: 'data', signal: '数据→DBR, D=1, B=0',
            regs: { SEL: '选中', B: '0 (完成)', D: '1 (就绪)', DBR: '3AH', CPU: '继续查询' },
            note: '步骤 3：外设准备好一个字送入数据缓冲寄存器 DBR，同时置完成触发器 D=1、清 B=0。', cpuPhase: 1 },
          { stepNo: 4, tag: '查到就绪', from: 'IFACE', to: 'CPU', bus: 'ctrl', signal: 'D=1 → 就绪',
            regs: { SEL: '选中', B: '0', D: '1 (就绪)', DBR: '3AH', CPU: '跳出查询循环' },
            note: '步骤 4：CPU 终于查询到 D=1（准备就绪），结束踏步循环，准备读入数据。', cpuPhase: 2 },
          { stepNo: 5, tag: '传送数据', from: 'IFACE', to: 'CPU', bus: 'data', signal: 'DBR → CPU → 主存',
            regs: { SEL: '选中', B: '0', D: '1', DBR: '3AH → CPU', CPU: '读入并存主存' },
            note: '步骤 5：CPU 从 DBR 经数据总线读入数据，再由 CPU 写入主存缓冲区。', cpuPhase: 2 },
          { stepNo: 6, tag: '清标志循环', from: 'CPU', to: 'IFACE', bus: 'ctrl', signal: '清 D=0，准备下字',
            regs: { SEL: '空闲', B: '0', D: '0 (已清零)', DBR: '空', CPU: '改地址/计数' },
            note: '步骤 6：CPU 取走数据后清 D=0，修改主存地址与计数器；若未传完则再次启动外设循环。', cpuPhase: 3 }
        ]
      };
    }

    if (mode === 'interrupt') {
      return {
        mode,
        title: '程序中断方式（含 2016 真题中断响应 4 步）',
        cpuStateLegend: '外设准备期间 CPU 正常执行主程序；但每传送一个字仍需中断一次（2018 真题高速设备 40MBps 会丢数）。',
        timeline: [
          { label: 'CPU 执行主程序（与外设并行）', width: 48, kind: 'main' },
          { label: '中断响应 4 步', width: 16, kind: 'ctrl' },
          { label: '中断服务程序', width: 20, kind: 'io' },
          { label: '继续主程序', width: 16, kind: 'main' }
        ],
        steps: [
          { stepNo: 1, tag: '并行准备', from: 'DEV', to: 'IFACE', bus: 'data', signal: '外设准备 · CPU 跑主程序',
            regs: { EINT: '1 (开)', MASK: '0 (未屏蔽)', INTR: '0', PC: '主程序 104H', DBR: '准备中' },
            note: '阶段 1：CPU 启动设备后立即返回主程序并行执行，彻底消除踏步空等。', cpuPhase: 0 },
          { stepNo: 2, tag: '中断请求', from: 'IFACE', to: 'CPU', bus: 'ctrl', signal: 'D=1 & MASK=0 → INTR',
            regs: { EINT: '1 (开)', MASK: '0', INTR: '1 (请求)', PC: '主程序 108H', DBR: '字符 41H' },
            note: '阶段 2：外设将字符送入端口并置 D=1，因屏蔽位 MASK=0 且开中断 EINT=1，向 CPU 发 INTR。', cpuPhase: 0 },
          { stepNo: 3, tag: '响应① 判源', from: 'CPU', to: 'IFACE', bus: 'ctrl', signal: '发 INTA → 读中断源编码',
            regs: { EINT: '1', MASK: '0', INTR: '1', PC: '108H', DBR: '41H (判优选中)' },
            note: '中断响应①（2016 真题）：当前指令执行结束，CPU 发 INTA 经排队器确定最高优先权中断源。', cpuPhase: 1 },
          { stepNo: 4, tag: '响应② 关中断', from: 'CPU', to: 'CPU', bus: 'ctrl', signal: '0 → IE (EINT)',
            regs: { EINT: '0 (关中断)', MASK: '0', INTR: '响应中', PC: '108H', DBR: '41H' },
            note: '中断响应②：硬件自动清中断允许触发器 IE/EINT=0，暂时禁止同级中断打断。', cpuPhase: 1 },
          { stepNo: 5, tag: '响应③ 保断点', from: 'CPU', to: 'MM', bus: 'data', signal: 'PC(108H) → 堆栈',
            regs: { EINT: '0', MASK: '0', INTR: '响应中', PC: '108H → 栈', DBR: '41H' },
            note: '中断响应③：将断点地址 PC=108H 推入堆栈保护，便于中断结束后准确返回。', cpuPhase: 1 },
          { stepNo: 6, tag: '响应④ 转入口', from: 'IFACE', to: 'CPU', bus: 'addr', signal: '向量地址 800H → PC',
            regs: { EINT: '0', MASK: '0', INTR: '已转入', PC: '800H (入口)', DBR: '41H' },
            note: '中断响应④：由设备编码器产生向量地址装入 PC，转入中断服务程序入口。', cpuPhase: 1 },
          { stepNo: 7, tag: '服务与返回', from: 'IFACE', to: 'CPU', bus: 'data', signal: '保护现场→读数→恢复→开中断',
            regs: { EINT: '1 (恢复)', MASK: '0', INTR: '0', PC: '返回 108H', DBR: '已读走' },
            note: '服务程序完成保护现场、读入字符、恢复现场与开中断，弹出断点 PC=108H 继续主程序。', cpuPhase: 2 }
        ]
      };
    }

    // DMA mode: Preprocessing + exact 典型例题例8 10 steps + Postprocessing (12 steps total)
    return {
      mode: 'dma',
      title: 'DMA 方式（预处理 + 典型例题例 8 完整 10 步传送 + 后处理）',
      cpuStateLegend: '传送数据块全程由 DMA 硬件直接控总线，不经 CPU；2018 真题 40MBps 设备 B 仅占 CPU 4%！',
      timeline: [
        { label: '预处理', width: 10, kind: 'io' },
        { label: 'CPU 继续主程序（DMA 窃取个别周期直传主存）', width: 78, kind: 'main' },
        { label: '块结束中断后处理', width: 12, kind: 'ctrl' }
      ],
      steps: [
        { stepNo: 1, tag: '预处理', from: 'CPU', to: 'IFACE', bus: 'ctrl', signal: '设 DAR / AR=2000H / WC=1',
          regs: { AR: '2000H', WC: '1', BR: '空', BUS: 'CPU 掌握', INT: '0' },
          note: '预处理：CPU 用少数 I/O 指令设置设备地址 DAR、主存首址 AR=2000H、字计数 WC=1 并启动设备，随后继续跑主程序。', cpuPhase: 0 },
        { stepNo: 2, tag: '例8 ① 装入BR', from: 'DEV', to: 'IFACE', bus: 'data', signal: '设备选通 → 字写入 BR',
          regs: { AR: '2000H', WC: '1', BR: '5CH (满)', BUS: 'CPU 掌握', INT: '0' },
          note: '例 8 步骤①：设备准备好一个字，发出选通信号将该字写入 DMA 数据缓冲寄存器 BR（BR 满）。', cpuPhase: 1 },
        { stepNo: 3, tag: '例8 ② DREQ', from: 'DEV', to: 'IFACE', bus: 'ctrl', signal: 'DREQ = 1',
          regs: { AR: '2000H', WC: '1', BR: '5CH', BUS: 'CPU 掌握', INT: '0' },
          note: '例 8 步骤②：与此同时，设备向 DMA 接口发出 DMA 传送请求信号 DREQ。', cpuPhase: 1 },
        { stepNo: 4, tag: '例8 ③ HRQ', from: 'IFACE', to: 'CPU', bus: 'ctrl', signal: 'HRQ = 1 (申请总线)',
          regs: { AR: '2000H', WC: '1', BR: '5CH', BUS: 'DMA 申请中', INT: '0' },
          note: '例 8 步骤③：DMA 接口向 CPU 发出总线保持请求信号 HRQ，申请总线控制权。', cpuPhase: 1 },
        { stepNo: 5, tag: '例8 ④ HLDA', from: 'CPU', to: 'IFACE', bus: 'ctrl', signal: 'HLDA = 1 (让出总线)',
          regs: { AR: '2000H', WC: '1', BR: '5CH', BUS: 'DMA 接管', INT: '0' },
          note: '例 8 步骤④：CPU 在当前存取周期结束发出 HLDA，允许将总线控制权交给 DMA（周期窃取）。', cpuPhase: 1 },
        { stepNo: 6, tag: '例8 ⑤ 送地址', from: 'IFACE', to: 'MM', bus: 'addr', signal: 'AR(2000H)→地址总线 + 写命令',
          regs: { AR: '2000H', WC: '1', BR: '5CH', BUS: 'DMA 控地址', INT: '0' },
          note: '例 8 步骤⑤：DMA 将主存地址寄存器 AR 中的 2000H 送上地址总线，并发出主存写命令。', cpuPhase: 1 },
        { stepNo: 7, tag: '例8 ⑥ DACK', from: 'IFACE', to: 'DEV', bus: 'ctrl', signal: 'DACK = 1 (通知设备)',
          regs: { AR: '2000H', WC: '1', BR: '5CH', BUS: 'DMA 接管', INT: '0' },
          note: '例 8 步骤⑥：DMA 向设备发响应信号 DACK，通知已授予一个 DMA 周期，准备交换下一字。', cpuPhase: 1 },
        { stepNo: 8, tag: '例8 ⑦ 送数据', from: 'IFACE', to: 'MM', bus: 'data', signal: 'BR(5CH) → 数据总线',
          regs: { AR: '2000H', WC: '1', BR: '5CH → 总线', BUS: 'DMA 控数据', INT: '0' },
          note: '例 8 步骤⑦：DMA 将数据缓冲寄存器 BR 的内容 5CH 送上数据总线（完全不经过 CPU）。', cpuPhase: 1 },
        { stepNo: 9, tag: '例8 ⑧ 写主存', from: 'IFACE', to: 'MM', bus: 'data', signal: '数据写入 M(2000H)',
          regs: { AR: '2000H', WC: '1', BR: '已写入主存', BUS: 'DMA 写完', INT: '0' },
          note: '例 8 步骤⑧：主存将数据总线上的 5CH 直接写入地址 2000H 指定的存储单元。', cpuPhase: 1 },
        { stepNo: 10, tag: '例8 ⑨ 改AR/WC', from: 'IFACE', to: 'IFACE', bus: 'ctrl', signal: 'AR+1→2001H, WC-1→0',
          regs: { AR: '2001H', WC: '0 (溢出!)', BR: '空', BUS: '归还 CPU', INT: '0' },
          note: '例 8 步骤⑨：DMA 硬件自动将主存地址 AR 加 1、字计数器 WC 减 1，此时 WC 减为 0 产生溢出。', cpuPhase: 1 },
        { stepNo: 11, tag: '例8 ⑩ 结束中断', from: 'IFACE', to: 'CPU', bus: 'ctrl', signal: 'WC=0 溢出 → 中断请求',
          regs: { AR: '2001H', WC: '0', BR: '空', BUS: 'CPU 掌握', INT: '1 (块结束)' },
          note: '例 8 步骤⑩：判断整块数据已传送结束，DMA 中断机构向 CPU 发送块结束中断请求。', cpuPhase: 2 },
        { stepNo: 12, tag: '后处理', from: 'CPU', to: 'MM', bus: 'ctrl', signal: '校验数据 · 结束或启下块',
          regs: { AR: '2001H', WC: '0', BR: '空', BUS: 'CPU 掌握', INT: '0 (完成)' },
          note: '后处理：CPU 执行中断服务程序校验数据块正确性并决定是否启动下一次 DMA 传送。', cpuPhase: 2 }
      ]
    };
  }

  /* ========================================================================
     PURE ENGINE 5: BOOTH TWO'S-COMPLEMENT MULTIPLICATION (Ch06)
     4 fractional bits (n=4), double-sign A (6 bits), Q (5 bits), y_{n+1} (1 bit)
     ======================================================================== */
  function sanitize4Bits(str, fallback) {
    const clean = String(str || '').replace(/[^01]/g, '').slice(0, 4);
    return clean.length ? clean.padStart(4, '0') : fallback;
  }

  function toSigned6(val) {
    return ((val % 64) + 64) % 64;
  }
  function fmt6(u) {
    const s = toSigned6(u).toString(2).padStart(6, '0');
    return `${s.slice(0, 2)}.${s.slice(2)}`;
  }
  function toSigned5(val) {
    return ((val % 32) + 32) % 32;
  }
  function fmt5(u) {
    const s = toSigned5(u).toString(2).padStart(5, '0');
    return `${s[0]}.${s.slice(1)}`;
  }

  function buildBoothSteps(opts = {}) {
    const xSign = Number(opts.xSign) < 0 ? -1 : 1;
    const ySign = Number(opts.ySign) < 0 ? -1 : 1;
    const xMagStr = sanitize4Bits(opts.xMag, '0011');
    const yMagStr = sanitize4Bits(opts.yMag, '1011');

    const xMag = parseInt(xMagStr, 2); // 0..15
    const yMag = parseInt(yMagStr, 2); // 0..15
    const xVal = xMag === 0 ? 0 : xSign * xMag; // -15..+15 (units of 2^-4)
    const yVal = yMag === 0 ? 0 : ySign * yMag;

    const xComp = toSigned6(xVal);
    const negXComp = toSigned6(-xVal);
    const yComp = toSigned5(yVal);

    let A = 0; // 6-bit double-sign unsigned container
    let Q = yComp; // 5-bit unsigned container
    let yn1 = 0;

    const steps = [];
    const ledger = [];

    steps.push({
      stepNo: 1,
      round: 0,
      phase: 'init',
      pair: `${Q & 1}${yn1}`,
      opLabel: '初始装载',
      A_str: fmt6(A),
      Q_str: Q.toString(2).padStart(5, '0'),
      yn1,
      shifted: false,
      note: `载入部分积 A=00.0000，乘数 Q=[y]补=${fmt5(yComp)}，附加位 y₅=0；预备 [x]补=${fmt6(xComp)}，[-x]补=${fmt6(negXComp)}。`,
      ledgerCount: 0
    });

    const totalRounds = 5; // n + 1 = 5
    for (let r = 1; r <= totalRounds; r++) {
      const qi = Q & 1;
      const diff = yn1 - qi; // -1, 0, +1
      const pair = `${qi}${yn1}`;
      let addLabel = '+ 0（保持不变）';
      if (diff === 1) {
        A = toSigned6(A + xComp);
        addLabel = `+ [x]补 (${fmt6(xComp)})`;
      } else if (diff === -1) {
        A = toSigned6(A + negXComp);
        addLabel = `+ [-x]补 (${fmt6(negXComp)})`;
      }

      const A_afterAdd = fmt6(A);
      const isLast = r === totalRounds;

      if (isLast) {
        ledger.push({
          round: r,
          pair,
          rule: diff === 0 ? '加 0（最后一步不移位）' : (diff === 1 ? '加 [x]补（最后一步不移位）' : '加 [-x]补（最后一步不移位）'),
          afterAdd: A_afterAdd,
          afterShiftA: A_afterAdd,
          afterShiftQ: Q.toString(2).padStart(5, '0'),
          yn1
        });
        steps.push({
          stepNo: steps.length + 1,
          round: r,
          phase: 'final',
          pair,
          diff,
          opLabel: `第 ${r} 步（末步）：判别 ${pair} → ${addLabel}，不移位`,
          A_str: A_afterAdd,
          Q_str: Q.toString(2).padStart(5, '0'),
          yn1,
          shifted: false,
          note: `第 5 步（最后一步）：末两位 (${qi},${yn1}) → ${addLabel}，得 A=${A_afterAdd}。注意：Booth 算法共 n+1 步，最后一步只加不移位！`,
          ledgerCount: ledger.length
        });
      } else {
        steps.push({
          stepNo: steps.length + 1,
          round: r,
          phase: 'add',
          pair,
          diff,
          opLabel: `第 ${r} 步 · 加法：判别 ${pair} → ${addLabel}`,
          A_str: A_afterAdd,
          Q_str: Q.toString(2).padStart(5, '0'),
          yn1,
          shifted: false,
          note: `第 ${r} 步判别 (yᵢ, yᵢ₊₁)=(${qi}, ${yn1})，yᵢ₊₁−yᵢ=${diff > 0 ? '+1' : diff}，执行 ${addLabel}，部分积更新为 ${A_afterAdd}。`,
          ledgerCount: ledger.length
        });

        // Arithmetic right shift [A(6), Q(5), yn1(1)] by 1
        const signA = (A >> 5) & 1;
        const aLsb = A & 1;
        const qLsb = Q & 1;
        A = ((signA << 5) | (A >> 1)) & 0x3f;
        Q = ((aLsb << 4) | (Q >> 1)) & 0x1f;
        yn1 = qLsb;

        ledger.push({
          round: r,
          pair,
          rule: diff === 0 ? '加 0，右移 1 位' : (diff === 1 ? '加 [x]补，右移 1 位' : '加 [-x]补，右移 1 位'),
          afterAdd: A_afterAdd,
          afterShiftA: fmt6(A),
          afterShiftQ: Q.toString(2).padStart(5, '0'),
          yn1
        });
        steps.push({
          stepNo: steps.length + 1,
          round: r,
          phase: 'shift',
          pair,
          diff,
          opLabel: `第 ${r} 步 · 算术右移 1 位`,
          A_str: fmt6(A),
          Q_str: Q.toString(2).padStart(5, '0'),
          yn1,
          shifted: true,
          note: `整体算术右移 1 位（最高符号位 ${signA} 保持不变），A 最低位 ${aLsb} 移入 Q 高位，Q 最低位 ${qLsb} 移入附加位。`,
          ledgerCount: ledger.length
        });
      }
    }

    // Extract 9-bit product: 1 sign bit (A bit 4) + 4 bits of A (bits 3..0) + top 4 bits of Q (bits 4..1)
    const prodBits = ((A & 0x1f) << 4) | ((Q >> 1) & 0x0f);
    const prodBin9 = prodBits.toString(2).padStart(9, '0');
    const finalComp = `${prodBin9[0]}.${prodBin9.slice(1)}`;
    const prodSigned = prodBits >= 256 ? prodBits - 512 : prodBits;
    const expectedInt = xVal * yVal;

    return {
      xBin: `${xVal < 0 ? '-' : '+'}0.${xMagStr}`,
      yBin: `${yVal < 0 ? '-' : '+'}0.${yMagStr}`,
      xComp: fmt6(xComp),
      negXComp: fmt6(negXComp),
      yComp: fmt5(yComp),
      steps,
      ledger,
      finalComp,
      expectedFraction: `${expectedInt}/256`,
      expectedDecimal: Number((expectedInt / 256).toFixed(6)),
      actualDecimal: Number((prodSigned / 256).toFixed(6)),
      verified: prodSigned === expectedInt
    };
  }

  /* ========================================================================
     PURE ENGINE 6: CENTRALIZED BUS ARBITRATION (Ch03)
     ======================================================================== */
  function buildBusArbSteps(opts = {}) {
    const mode = opts.mode || 'daisy'; // 'daisy' | 'counter' | 'independent'
    const requests = Array.isArray(opts.requests) && opts.requests.length === 4
      ? opts.requests.map(Boolean)
      : [false, true, false, true];
    const faultAt1 = !!opts.faultAt1;
    const counterMode = opts.counterMode === 'cyclic' ? 'cyclic' : 'fixed';
    const lastWinner = Number.isInteger(opts.lastWinner) ? opts.lastWinner : -1;

    const meta = {
      daisy: {
        title: '链式查询方式（菊花链）',
        linesFormula: '3 根（BS、BR、BG）',
        lineCount: 3,
        priorityDesc: '固定优先级（离控制器越近越高：D0 > D1 > D2 > D3）',
        faultNote: '对电路故障最敏感：任一节点断路将阻断下游全部设备'
      },
      counter: {
        title: '计数器定时查询方式',
        linesFormula: '2 + ⌈log₂n⌉ = 4 根（BS、BR + 2位地址线）',
        lineCount: 4,
        priorityDesc: counterMode === 'cyclic' ? '循环优先级（从上次终点+1 开始，机会均等）' : '固定优先级（每次从 0 开始计数）',
        faultNote: '可靠性较好，增删设备受地址线位数限制'
      },
      independent: {
        title: '独立请求方式',
        linesFormula: '2n = 8 根（4 对 BRᵢ / BGᵢ）',
        lineCount: 8,
        priorityDesc: '最灵活（控制器内置排队器可编程裁决）',
        faultNote: '响应最快、可靠性高，但控制线数随设备数线性增长'
      }
    }[mode] || { title: '', linesFormula: '', lineCount: 3, priorityDesc: '', faultNote: '' };

    const activeReqIndices = requests.map((r, i) => (r ? i : -1)).filter((i) => i >= 0);
    if (!activeReqIndices.length) {
      return {
        mode, ...meta, requests, faultAt1, counterMode,
        winner: -1, blockedByFault: false, nextStart: 0,
        steps: [{
          stepNo: 1, activeNode: -1, brActive: false, bsActive: false,
          bgChainDepth: -1, counterVal: null, grantedNode: -1, faultHit: false,
          note: '当前没有设备发出总线请求（BR=0, BS=0）。请点击上方设备按钮开启至少一个请求。'
        }]
      };
    }

    const steps = [];
    let winner = -1;
    let blockedByFault = false;

    if (mode === 'daisy') {
      steps.push({
        stepNo: 1, activeNode: -1, brActive: true, bsActive: false,
        bgChainDepth: -1, counterVal: null, grantedNode: -1, faultHit: false,
        note: `设备 ${activeReqIndices.map((i) => 'D' + i).join('、')} 经公共请求线拉高 BR=1，总线控制器准备发出 BG。`
      });
      for (let i = 0; i < 4; i++) {
        if (i === 1 && faultAt1) {
          blockedByFault = true;
          steps.push({
            stepNo: steps.length + 1, activeNode: 1, brActive: true, bsActive: false,
            bgChainDepth: 1, counterVal: null, grantedNode: -1, faultHit: true,
            note: 'BG 沿菊花链传到 D1 时遭遇电路断路故障！BG 被彻底阻断，下游设备 D2、D3 永远无法获得响应。'
          });
          break;
        }
        if (requests[i]) {
          winner = i;
          steps.push({
            stepNo: steps.length + 1, activeNode: i, brActive: true, bsActive: true,
            bgChainDepth: i, counterVal: null, grantedNode: i, faultHit: false,
            note: `BG 传至 D${i}：D${i} 有请求，截获 BG 不再下传，同时置总线忙 BS=1，获得总线控制权！`
          });
          break;
        }
        steps.push({
          stepNo: steps.length + 1, activeNode: i, brActive: true, bsActive: false,
          bgChainDepth: i, counterVal: null, grantedNode: -1, faultHit: false,
          note: `BG 传至 D${i}：D${i} 无请求，将 BG 信号向下一级设备 D${i + 1} 传递。`
        });
      }
    } else if (mode === 'counter') {
      const start = counterMode === 'cyclic' && lastWinner >= 0 ? (lastWinner + 1) % 4 : 0;
      steps.push({
        stepNo: 1, activeNode: -1, brActive: true, bsActive: false,
        bgChainDepth: -1, counterVal: start, grantedNode: -1, faultHit: false,
        note: `设备 ${activeReqIndices.map((i) => 'D' + i).join('、')} 拉高 BR=1，控制器启动计数器（起点 ${start} = ${start.toString(2).padStart(2, '0')}₂）。`
      });
      for (let k = 0; k < 4; k++) {
        const addr = (start + k) % 4;
        const bin = addr.toString(2).padStart(2, '0');
        if (requests[addr]) {
          winner = addr;
          steps.push({
            stepNo: steps.length + 1, activeNode: addr, brActive: true, bsActive: true,
            bgChainDepth: -1, counterVal: addr, grantedNode: addr, faultHit: false,
            note: `地址线广播 ${bin}₂（D${addr}）：与请求设备 D${addr} 相符！计数器停止，D${addr} 置 BS=1 获得总线。`
          });
          break;
        }
        steps.push({
          stepNo: steps.length + 1, activeNode: addr, brActive: true, bsActive: false,
          bgChainDepth: -1, counterVal: addr, grantedNode: -1, faultHit: false,
          note: `地址线广播 ${bin}₂（D${addr}）：D${addr} 无请求，计数器加 1 继续轮询。`
        });
      }
    } else {
      winner = activeReqIndices[0];
      steps.push({
        stepNo: 1, activeNode: -1, brActive: true, bsActive: false,
        bgChainDepth: -1, counterVal: null, grantedNode: -1, faultHit: false,
        note: `设备 ${activeReqIndices.map((i) => 'D' + i).join('、')} 通过各自独立请求线 BRᵢ 同时直达控制器内置排队器。`
      });
      steps.push({
        stepNo: 2, activeNode: winner, brActive: true, bsActive: true,
        bgChainDepth: -1, counterVal: null, grantedNode: winner, faultHit: false,
        note: `排队器 1 拍内完成并行裁决，直接拉高最高优先级请求者 D${winner} 的独立同意线 BG${winner}，响应最快！`
      });
    }

    return {
      mode,
      ...meta,
      requests,
      faultAt1,
      counterMode,
      winner,
      blockedByFault,
      nextStart: winner >= 0 ? (winner + 1) % 4 : 0,
      steps
    };
  }

  /* ========================================================================
     UI RENDERERS & MOUNT HANDLERS (6 INTERACTIVE ANIMATED LABS)
     ======================================================================== */

  /* --- 1. CPU Instruction Cycle Datapath (#cpuCycleLab) --- */
  function renderCpuCycleHtml() {
    return `
      <section class="apple-card lab-card" id="cpuCycleLab" tabindex="-1" data-reveal>
        <div class="section-head" style="margin-bottom:8px;">
          <div>
            <div class="section-eyebrow">第 1 / 8 / 9 章 · 复习课应用与简答核心</div>
            <h2 class="section-title" style="font-size:24px;">CPU 指令周期与微操作数据通路</h2>
            <p class="section-sub">单步或连续播放取指、间址、执行、中断四个工作周期，观察 PC、MAR、MDR、IR、CU、ACC 与主存间的信号流动与微操作序列。</p>
          </div>
          <div class="lab-preset-row">
            <button type="button" class="btn btn--tinted btn--sm" data-cpu-instr="ADD_X">ADD X 直接访存</button>
            <button type="button" class="btn btn--tinted btn--sm" data-cpu-instr="ADD_IND">ADD @X 含间址</button>
            <button type="button" class="btn btn--surface btn--sm" data-cpu-instr="STA_X">STA X 存数</button>
            <button type="button" class="btn btn--surface btn--sm" data-cpu-instr="JMP_X">JMP X 转移</button>
          </div>
        </div>

        <div class="anim-subbar">
          <div class="cycle-lamps" id="cpuCycleLamps" aria-label="CPU 四个工作周期标志">
            <span class="cycle-lamp" data-lamp="FE">FE 取指</span>
            <span class="cycle-lamp" data-lamp="IND">IND 间址</span>
            <span class="cycle-lamp" data-lamp="EX">EX 执行</span>
            <span class="cycle-lamp" data-lamp="INT">INT 中断</span>
          </div>
          <label class="anim-inline-field">
            <span>中断响应：</span>
            <select id="cpuIntSel" class="filter-select">
              <option value="none">无中断请求</option>
              <option value="stack">执行后触发中断（断点进栈）</option>
              <option value="zero">执行后触发中断（断点存 0 地址）</option>
            </select>
          </label>
        </div>

        ${renderPlayerBarHtml('cpu', 'CPU 指令周期动画')}

        <div class="anim-split">
          <div class="anim-stage" id="cpuStage"></div>
          <div class="anim-trace-box">
            <div class="anim-trace-box__head">
              <span id="cpuDescText">微操作序列</span>
              <span class="pill pill--blue" id="cpuBusBadge">地址通路</span>
            </div>
            <div class="anim-explain" id="cpuStepNote"></div>
            <ol class="anim-trace" id="cpuTraceList"></ol>
          </div>
        </div>
      </section>
    `;
  }

  function mountCpuCycle(root, registerPlayer, initialPreset) {
    const card = root.querySelector('#cpuCycleLab');
    if (!card) return;
    const stage = card.querySelector('#cpuStage');
    const traceList = card.querySelector('#cpuTraceList');
    const stepNote = card.querySelector('#cpuStepNote');
    const descText = card.querySelector('#cpuDescText');
    const busBadge = card.querySelector('#cpuBusBadge');
    const intSel = card.querySelector('#cpuIntSel');
    const instrBtns = [...card.querySelectorAll('[data-cpu-instr]')];

    let instr = 'ADD_IND';
    let interruptMode = 'none';
    if (initialPreset === 'interrupt') { instr = 'ADD_X'; interruptMode = 'stack'; }
    else if (initialPreset === 'indirect') { instr = 'ADD_IND'; interruptMode = 'none'; }
    else if (initialPreset === 'fetch') { instr = 'ADD_X'; interruptMode = 'none'; }
    intSel.value = interruptMode;

    let sim = buildCpuCycleSteps({ instr, interruptMode });

    const busNames = { addr: '地址通路', data: '数据通路', ctrl: '控制信号', alu: 'ALU 运算' };
    const busColors = { addr: 'var(--blue)', data: 'var(--amber)', ctrl: 'var(--red)', alu: 'var(--indigo)' };

    const NODE_POS = {
      PC:   { x: 26,  y: 36,  w: 120, h: 54 },
      SP:   { x: 26,  y: 142, w: 120, h: 52 },
      ALU:  { x: 26,  y: 242, w: 120, h: 52 },
      MAR:  { x: 198, y: 36,  w: 132, h: 54 },
      MDR:  { x: 198, y: 142, w: 132, h: 52 },
      ACC:  { x: 198, y: 242, w: 132, h: 52 },
      IR:   { x: 382, y: 36,  w: 152, h: 54 },
      CU:   { x: 382, y: 142, w: 152, h: 52 },
      EINT: { x: 382, y: 242, w: 152, h: 52 },
      MM:   { x: 588, y: 36,  w: 150, h: 258 }
    };

    // Edge-anchored orthogonal channel routes (zero box/text crossings)
    // Clear horizontal lanes: top y=16, middle-A y=116, middle-B y=218
    // Clear vertical lanes: V1 x=172, V2 x=356, V3 x=562
    const CPU_ROUTES = {
      'PC->MAR':   'M 146 63 L 198 63',
      'SP->MAR':   'M 146 168 L 172 168 L 172 74 L 198 74',
      'IR->MAR':   'M 382 63 L 330 63',
      'IR->PC':    'M 458 36 L 458 16 L 86 16 L 86 36',
      'CU->MM':    'M 534 168 L 588 168',
      'CU->MAR':   'M 432 142 L 432 116 L 284 116 L 284 90',
      'CU->PC':    'M 382 156 L 356 156 L 356 116 L 106 116 L 106 90',
      'CU->EINT':  'M 458 194 L 458 242',
      'MM->MDR':   'M 588 218 L 280 218 L 280 194',
      'MDR->MM':   'M 280 194 L 280 218 L 588 218',
      'MDR->IR':   'M 294 142 L 294 116 L 424 116 L 424 90',
      'IR->CU':    'M 468 90 L 468 142',
      'PC->MDR':   'M 86 90 L 86 116 L 236 116 L 236 142',
      'MDR->ACC':  'M 244 194 L 244 242',
      'ACC->MDR':  'M 264 242 L 264 194'
    };

    function renderSvg(st) {
      const activeColor = busColors[st.bus] || 'var(--blue)';
      const selfLoop = st.from === st.to;

      // Subtle schematic bus backbone in clear channels only
      const staticWires = `
        <path d="M 86 36 L 86 16 L 663 16 L 663 36" fill="none" class="anim-wire" />
        <line x1="264" y1="16" x2="264" y2="36" class="anim-wire" />
        <line x1="458" y1="16" x2="458" y2="36" class="anim-wire" />
        <line x1="146" y1="63" x2="198" y2="63" class="anim-wire" />
        <line x1="330" y1="63" x2="382" y2="63" class="anim-wire" />
        <path d="M 86 90 L 86 116 L 458 116" fill="none" class="anim-wire" />
        <line x1="264" y1="90" x2="264" y2="142" class="anim-wire" />
        <line x1="458" y1="90" x2="458" y2="142" class="anim-wire" />
        <path d="M 146 168 L 172 168 L 172 74 L 198 74" fill="none" class="anim-wire" />
        <line x1="534" y1="168" x2="588" y2="168" class="anim-wire" />
        <path d="M 280 194 L 280 218 L 588 218" fill="none" class="anim-wire" />
        <line x1="244" y1="194" x2="244" y2="242" class="anim-wire" />
        <line x1="146" y1="268" x2="198" y2="268" class="anim-wire" />
        <line x1="458" y1="194" x2="458" y2="242" class="anim-wire" />
      `;

      let activeWireHtml = '';
      if (selfLoop) {
        const p = NODE_POS[st.from];
        activeWireHtml = `<rect x="${p.x - 4}" y="${p.y - 4}" width="${p.w + 8}" height="${p.h + 8}" rx="8" fill="none" stroke="${activeColor}" stroke-width="2.5" class="sig-ring" />`;
      } else {
        const pathD = CPU_ROUTES[`${st.from}->${st.to}`] || 'M 330 63 L 382 63';
        activeWireHtml = `
          <path d="${pathD}" fill="none" stroke="${activeColor}" stroke-width="3" stroke-linejoin="round" class="sig-flow" marker-end="url(#cpuArrow)" />
          <circle r="4.5" fill="${activeColor}" class="sig-dot">
            <animateMotion dur="0.95s" repeatCount="indefinite" path="${pathD}" />
          </circle>
        `;
      }

      const nodes = [
        { id: 'PC',   title: 'PC 程序计数器', val: st.regs.PC },
        { id: 'SP',   title: 'SP 栈指针',     val: st.regs.SP },
        { id: 'MAR',  title: 'MAR 地址寄存器', val: st.regs.MAR },
        { id: 'MDR',  title: 'MDR 数据寄存器', val: st.regs.MDR },
        { id: 'IR',   title: 'IR 指令寄存器',  val: st.regs.IR },
        { id: 'CU',   title: 'CU 控制单元',    val: st.regs.CU },
        { id: 'ALU',  title: 'ALU 运算器',     val: st.regs.ALU },
        { id: 'ACC',  title: 'ACC 累加器',     val: st.regs.ACC },
        { id: 'EINT', title: 'EINT 中断允许',  val: st.regs.EINT === '1' ? '1 (开)' : '0 (关)' }
      ].map((n) => {
        const p = NODE_POS[n.id];
        const isSrc = st.from === n.id;
        const isDst = st.to === n.id;
        const cls = isDst ? 'is-target' : (isSrc ? 'is-source' : '');
        return `
          <g class="anim-node ${cls}">
            <rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="6" />
            <text x="${p.x + 10}" y="${p.y + 18}" class="anim-node__k">${esc(n.title)}</text>
            <text x="${p.x + 10}" y="${p.y + p.h - 12}" class="anim-node__v">${esc(n.val)}</text>
          </g>
        `;
      }).join('');

      const mmP = NODE_POS.MM;
      const mmCls = st.to === 'MM' ? 'is-target' : (st.from === 'MM' ? 'is-source' : '');
      const memRows = Object.entries(st.mem).map(([addr, val], idx) => {
        const rowY = mmP.y + 42 + idx * 40;
        const activeCell = st.regs.MAR === addr && (st.from === 'MM' || st.to === 'MM');
        return `
          <g class="anim-mem-row ${activeCell ? 'is-active' : ''}">
            <rect x="${mmP.x + 8}" y="${rowY}" width="${mmP.w - 16}" height="30" rx="4" />
            <text x="${mmP.x + 14}" y="${rowY + 19}" class="anim-mem__a">${addr}</text>
            <text x="${mmP.x + mmP.w - 14}" y="${rowY + 19}" text-anchor="end" class="anim-mem__v">${esc(val)}</text>
          </g>
        `;
      }).join('');

      return `
        <div class="anim-svg-scroll">
          <svg class="anim-svg" viewBox="0 0 760 314" role="img" aria-label="CPU 指令周期数据通路图：当前步骤 ${esc(st.microOp)}">
            <defs>
              <marker id="cpuArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="${activeColor}" />
              </marker>
            </defs>
            ${staticWires}
            ${nodes}
            <g class="anim-node anim-node--mem ${mmCls}">
              <rect x="${mmP.x}" y="${mmP.y}" width="${mmP.w}" height="${mmP.h}" rx="6" />
              <text x="${mmP.x + 10}" y="${mmP.y + 22}" class="anim-node__k">主存 MM（单元快照）</text>
              ${memRows}
            </g>
            ${activeWireHtml}
          </svg>
        </div>
        <div class="anim-scroll-hint">左右滑动可查看完整硬件通路细节</div>
        <div class="anim-legend">
          <span><i style="background:var(--blue)"></i>地址流</span>
          <span><i style="background:var(--amber)"></i>数据流</span>
          <span><i style="background:var(--red)"></i>控制信号</span>
          <span><i style="background:var(--indigo)"></i>ALU 运算</span>
        </div>
      `;
    }

    function renderStep(stepIdx) {
      const st = sim.steps[stepIdx] || sim.steps[0];
      card.querySelectorAll('[data-lamp]').forEach((el) => {
        const code = el.getAttribute('data-lamp');
        const hasCycle = sim.cycles.includes(code);
        el.classList.toggle('is-active', st.cycle === code);
        el.classList.toggle('is-disabled', !hasCycle);
      });
      descText.textContent = `${sim.meta.asm} · ${sim.meta.desc}`;
      busBadge.textContent = `${st.cycle} · ${busNames[st.bus] || ''}`;
      stepNote.textContent = st.note;
      stage.innerHTML = renderSvg(st);

      traceList.innerHTML = sim.steps.map((s, i) => `
        <li class="anim-trace__item ${i === stepIdx ? 'is-current' : (i < stepIdx ? 'is-done' : '')}">
          <button type="button" data-jump-step="${i}">
            <span class="anim-trace__tag">${s.cycle}</span>
            <span class="anim-trace__op">${esc(s.microOp)}</span>
          </button>
        </li>
      `).join('');
      traceList.querySelectorAll('[data-jump-step]').forEach((b) => {
        b.addEventListener('click', () => player.goTo(Number(b.dataset.jumpStep)));
      });
      centerActiveTrace(traceList);
    }

    const player = createPlayer({
      host: card,
      totalSteps: sim.steps.length,
      baseMs: 1350,
      onRender: renderStep
    });
    registerPlayer(player);

    function rebuild() {
      instrBtns.forEach((b) => {
        const on = b.dataset.cpuInstr === instr;
        b.classList.toggle('btn--primary', on);
        b.classList.toggle('btn--surface', !on);
        b.classList.remove('btn--tinted');
      });
      sim = buildCpuCycleSteps({ instr, interruptMode });
      player.setTotal(sim.steps.length, 0);
    }

    instrBtns.forEach((b) => {
      b.addEventListener('click', () => { instr = b.dataset.cpuInstr; rebuild(); });
    });
    intSel.addEventListener('change', () => { interruptMode = intSel.value; rebuild(); });
    rebuild();
  }

  /* --- 2. Instruction Pipeline Space-Time & Hazards (#pipelineLab) --- */
  function renderPipelineHtml() {
    return `
      <section class="apple-card lab-card" id="pipelineLab" tabindex="-1" data-reveal>
        <div class="section-head" style="margin-bottom:8px;">
          <div>
            <div class="section-eyebrow">第 8 章 · 复习课简答原题</div>
            <h2 class="section-title" style="font-size:24px;">指令流水线时空图与三大相关</h2>
            <p class="section-sub">严格按课程原课件顺序（FI → DI → CO → FO → EI → WO）与经典五级流水，逐拍演示理想流水、结构冲突、RAW 旁路转发与控制转移损失。</p>
          </div>
          <div class="lab-preset-row">
            <button type="button" class="btn btn--primary btn--sm" data-pipe-sc="ideal">理想流水</button>
            <button type="button" class="btn btn--surface btn--sm" data-pipe-sc="structural">结构相关</button>
            <button type="button" class="btn btn--surface btn--sm" data-pipe-sc="data">数据相关 RAW</button>
            <button type="button" class="btn btn--surface btn--sm" data-pipe-sc="control">控制相关</button>
          </div>
        </div>

        <div class="anim-subbar" id="pipeOptionsBar">
          <div class="chip-bar" id="pipeStageToggle">
            <button type="button" class="chip is-active" data-pipe-stages="6">教材 6 级（FI/DI/CO/FO/EI/WO）</button>
            <button type="button" class="chip" data-pipe-stages="5">经典 5 级（IF/ID/EX/MEM/WB）</button>
          </div>
          <div class="chip-bar" id="pipeMitToggle" hidden>
            <button type="button" class="chip is-active" data-pipe-mit="stall" id="pipeMitStallBtn">停顿气泡 / 未缓解</button>
            <button type="button" class="chip" data-pipe-mit="solve" id="pipeMitSolveBtn">缓解方案</button>
          </div>
        </div>

        ${renderPlayerBarHtml('pipe', '指令流水线动画')}

        <div class="anim-explain" id="pipeHeadline" style="margin-bottom:12px;"></div>
        <div class="pipe-table-wrap" id="pipeStage"></div>
        <div class="lab-readout" id="pipeReadout"></div>
      </section>
    `;
  }

  function mountPipeline(root, registerPlayer, initialPreset) {
    const card = root.querySelector('#pipelineLab');
    if (!card) return;
    const scBtns = [...card.querySelectorAll('[data-pipe-sc]')];
    const stageToggle = card.querySelector('#pipeStageToggle');
    const mitToggle = card.querySelector('#pipeMitToggle');
    const stallBtn = card.querySelector('#pipeMitStallBtn');
    const solveBtn = card.querySelector('#pipeMitSolveBtn');
    const headlineEl = card.querySelector('#pipeHeadline');
    const stageEl = card.querySelector('#pipeStage');
    const readoutEl = card.querySelector('#pipeReadout');

    let scenario = initialPreset === 'hazard' ? 'data' : 'ideal';
    let stagesMode = '6';
    let mitigation = 'stall';
    let sim = buildPipelineSteps({ scenario, stagesMode, mitigation });

    const MIT_LABELS = {
      structural: ['单主存停顿气泡', '哈佛分离（指令/数据存分开）'],
      data: ['后推法停顿 2 拍气泡', '旁路转发（Forwarding）'],
      control: ['顺序预取作废（转移损失）', '猜测法（分支预测命中）']
    };

    const STAGE_CLASS = {
      FI: 'st-0', IF: 'st-0',
      DI: 'st-1', ID: 'st-1',
      CO: 'st-2', EX: 'st-2',
      FO: 'st-3', MEM: 'st-3',
      EI: 'st-4', WB: 'st-4',
      WO: 'st-5'
    };

    function renderStep(stepIdx) {
      const curT = stepIdx + 1;
      const stepInfo = sim.steps[stepIdx] || sim.steps[0];
      headlineEl.innerHTML = `<strong>${esc(sim.headline)}</strong><div style="margin-top:4px;color:var(--ink-secondary);">${esc(stepInfo.note)}</div>`;

      const cols = Array.from({ length: sim.totalCycles }, (_, i) => i + 1);
      const cellMap = new Map();
      sim.cells.forEach((c) => cellMap.set(`${c.row}:${c.col}`, c));

      const rowsHtml = sim.instructions.map((label, rIdx) => {
        const tds = cols.map((col) => {
          const c = cellMap.get(`${rIdx}:${col}`);
          const isCurrentCol = col === curT;
          if (!c || col > curT) {
            return `<td class="pipe-cell ${isCurrentCol ? 'is-now-col' : ''}"></td>`;
          }
          let cls = 'pipe-tile';
          if (c.kind === 'bubble') cls += ' pipe-tile--bubble';
          else if (c.kind === 'flush') cls += ' pipe-tile--flush';
          else cls += ' ' + (STAGE_CLASS[c.stage] || 'st-0');
          if (isCurrentCol) cls += ' is-active';
          if (c.highlight === 'conflict-src' && curT >= col) cls += ' is-conflict-src';
          return `<td class="pipe-cell ${isCurrentCol ? 'is-now-col' : ''}"><span class="${cls}">${esc(c.stage)}</span></td>`;
        }).join('');
        return `<tr><th scope="row" class="pipe-row-label">${esc(label)}</th>${tds}</tr>`;
      }).join('');

      const forwardNote = sim.forwardArcs.length
        ? `<div class="pipe-forward-bar">${sim.forwardArcs.map((a) => `<span class="pill pill--amber ${curT >= a.toCol ? 'is-lit' : ''}">⚡ T${a.fromCol}→T${a.toCol} ${esc(a.label)}</span>`).join('')}</div>`
        : '';

      stageEl.innerHTML = `
        <table class="pipe-grid" aria-label="指令流水线时空图">
          <thead>
            <tr>
              <th scope="col" class="pipe-row-label">指令 \\ 拍</th>
              ${cols.map((col) => `<th scope="col" class="pipe-col-head ${col === curT ? 'is-now-col' : ''}">T${col}</th>`).join('')}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${forwardNote}
      `;

      const m = sim.metrics;
      readoutEl.innerHTML = `
        <div class="lab-stat"><div class="lab-stat__k">当前进度 / 总耗时 T</div><div class="lab-stat__v">T${curT} / ${m.totalCycles} Δt（串行 ${m.serialCycles} Δt）</div></div>
        <div class="lab-stat"><div class="lab-stat__k">吞吐率 Tp = n / T</div><div class="lab-stat__v">${m.n}/${m.totalCycles}Δt ≈ ${m.throughput}/Δt</div></div>
        <div class="lab-stat"><div class="lab-stat__k">加速比 Sp = T串 / T流</div><div class="lab-stat__v">${m.speedup}×</div></div>
        <div class="lab-stat"><div class="lab-stat__k">效率 E · 额外损耗</div><div class="lab-stat__v">${m.efficiencyPct}%（气泡 ${m.bubbles} · 作废 ${m.flushes}）</div></div>
      `;
    }

    const player = createPlayer({
      host: card,
      totalSteps: sim.steps.length,
      baseMs: 950,
      onRender: renderStep
    });
    registerPlayer(player);

    function rebuild() {
      scBtns.forEach((b) => {
        const on = b.dataset.pipeSc === scenario;
        b.classList.toggle('btn--primary', on);
        b.classList.toggle('btn--surface', !on);
      });
      stageToggle.hidden = scenario !== 'ideal';
      mitToggle.hidden = scenario === 'ideal';
      if (MIT_LABELS[scenario]) {
        stallBtn.textContent = MIT_LABELS[scenario][0];
        solveBtn.textContent = MIT_LABELS[scenario][1];
      }
      card.querySelectorAll('[data-pipe-stages]').forEach((b) => b.classList.toggle('is-active', b.dataset.pipeStages === stagesMode));
      card.querySelectorAll('[data-pipe-mit]').forEach((b) => b.classList.toggle('is-active', b.dataset.pipeMit === mitigation));

      sim = buildPipelineSteps({ scenario, stagesMode, mitigation });
      player.setTotal(sim.steps.length, sim.steps.length - 1);
    }

    scBtns.forEach((b) => b.addEventListener('click', () => { scenario = b.dataset.pipeSc; mitigation = 'stall'; rebuild(); }));
    card.querySelectorAll('[data-pipe-stages]').forEach((b) => b.addEventListener('click', () => { stagesMode = b.dataset.pipeStages; rebuild(); }));
    card.querySelectorAll('[data-pipe-mit]').forEach((b) => b.addEventListener('click', () => { mitigation = b.dataset.pipeMit; rebuild(); }));
    rebuild();
  }

  /* --- 3. Cache Hit/Miss & Replacement Animation (inside #cacheLab) --- */
  function renderCacheSimHtml() {
    return `
      <div class="cache-sim-divider" id="cacheSimSection">
        <div class="section-head" style="margin-bottom:8px;">
          <div>
            <div class="section-eyebrow">动态演练 · 命中判断与替换策略</div>
            <h3 class="section-title" style="font-size:20px;">Cache 命中与 LRU / FIFO / LFU 替换动画</h3>
            <p class="section-sub">载入教材原例对比 LFU 淘汰 a 与 LRU 淘汰 b，或体验直接映射冲突抖动与 2 路组相联的命中率跃升。</p>
          </div>
          <div class="lab-preset-row">
            <button type="button" class="btn btn--tinted btn--sm" data-csim-preset="textbook">教材原例 LRU vs LFU</button>
            <button type="button" class="btn btn--surface btn--sm" data-csim-preset="thrash">冲突抖动 0,4,0,4</button>
            <button type="button" class="btn btn--surface btn--sm" data-csim-preset="loop">循环局部性</button>
          </div>
        </div>

        <div class="lab-controls">
          <div class="lab-field">
            <label for="csimMapping">映射结构（共 4 块）</label>
            <select id="csimMapping">
              <option value="full" selected>全相联（1 组 × 4 路）</option>
              <option value="2way">2 路组相联（2 组 × 2 路）</option>
              <option value="direct">直接映射（4 组 × 1 路）</option>
            </select>
          </div>
          <div class="lab-field">
            <label for="csimPolicy">替换算法</label>
            <select id="csimPolicy">
              <option value="LRU" selected>LRU（近期最少使用）</option>
              <option value="LFU">LFU（最不经常使用）</option>
              <option value="FIFO">FIFO（先进先出）</option>
            </select>
          </div>
          <div class="lab-field lab-field--wide">
            <label for="csimSeqInput">主存块访问序列（逗号或空格分隔，最多 24 项）</label>
            <input id="csimSeqInput" type="text" value="a,b,c,d,b,b,c,c,d,d,a,e" />
          </div>
        </div>

        ${renderPlayerBarHtml('csim', 'Cache 替换动画')}

        <div class="cache-seq-strip" id="csimSeqStrip" aria-label="访问序列进度"></div>
        <div class="anim-explain" id="csimReason" style="margin:12px 0;"></div>
        <div class="cache-ways-grid" id="csimBoard"></div>
        <div class="lab-readout" id="csimReadout"></div>
      </div>
    `;
  }

  function mountCacheSim(root, registerPlayer) {
    const box = root.querySelector('#cacheSimSection');
    if (!box) return;
    const mapSel = box.querySelector('#csimMapping');
    const polSel = box.querySelector('#csimPolicy');
    const seqInput = box.querySelector('#csimSeqInput');
    const seqStrip = box.querySelector('#csimSeqStrip');
    const reasonEl = box.querySelector('#csimReason');
    const boardEl = box.querySelector('#csimBoard');
    const readoutEl = box.querySelector('#csimReadout');

    let sim = buildCacheSimSteps({ mapping: mapSel.value, policy: polSel.value, sequenceText: seqInput.value });

    function renderStep(stepIdx) {
      const st = sim.steps[stepIdx] || sim.steps[0];
      seqStrip.innerHTML = sim.steps.map((s, i) => {
        let cls = 'seq-pill';
        if (i === stepIdx) cls += ' is-current';
        if (i <= stepIdx) cls += s.hit ? ' is-hit' : ' is-miss';
        return `<button type="button" class="${cls}" data-csim-jump="${i}" title="第 ${i + 1} 次访问：${esc(s.token.label)}">${esc(s.token.label)}</button>`;
      }).join('');
      seqStrip.querySelectorAll('[data-csim-jump]').forEach((b) => {
        b.addEventListener('click', () => player.goTo(Number(b.dataset.csimJump)));
      });

      const warnHtml = sim.warning ? `<span class="pill pill--amber" style="margin-right:8px;">${esc(sim.warning)}</span>` : '';
      const statusPill = st.hit
        ? '<span class="pill pill--ok" style="margin-right:8px;">HIT 命中</span>'
        : `<span class="pill pill--red" style="margin-right:8px;">MISS ${st.evicted ? '替换淘汰 ' + esc(st.evicted.label) : '冷启动装入'}</span>`;
      reasonEl.innerHTML = `${warnHtml}${statusPill}<span>${esc(st.reason)}</span>`;

      boardEl.innerHTML = st.setsSnapshot.map((ways, setIdx) => {
        const isTargetSet = setIdx === st.setIdx;
        const wayCards = ways.map((slot, wIdx) => {
          const isTargetWay = isTargetSet && wIdx === st.wayIdx;
          const cls = ['cache-slot',
            slot.valid ? 'is-valid' : 'is-empty',
            isTargetWay ? (st.hit ? 'is-hit-flash' : 'is-miss-flash') : ''
          ].join(' ');
          const metaText = !slot.valid ? '空闲槽' : (
            sim.policy === 'LRU' ? `最近访问 T${slot.lastUsed}` :
            sim.policy === 'LFU' ? `累计频次 ${slot.freq} 次` : `入队时刻 T${slot.loadedAt}`
          );
          return `
            <div class="${cls}">
              <div class="cache-slot__head"><span>路 ${wIdx}</span><span>V=${slot.valid ? 1 : 0}</span></div>
              <div class="cache-slot__val">${slot.valid ? '块 ' + esc(slot.label) : '—'}</div>
              <div class="cache-slot__meta">${metaText}</div>
            </div>
          `;
        }).join('');
        return `
          <div class="cache-set-row ${isTargetSet ? 'is-active-set' : ''}">
            <div class="cache-set-row__label">第 ${setIdx} 组</div>
            <div class="cache-set-row__ways">${wayCards}</div>
          </div>
        `;
      }).join('');

      readoutEl.innerHTML = `
        <div class="lab-stat"><div class="lab-stat__k">映射取模</div><div class="lab-stat__v">${st.token.blockNum} mod ${sim.sets} = 组 ${st.setIdx}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">命中 / 未命中</div><div class="lab-stat__v">${st.hits} 命中 · ${st.misses} 缺失</div></div>
        <div class="lab-stat"><div class="lab-stat__k">当前命中率</div><div class="lab-stat__v">${st.hitRatePct}%（${st.hits}/${st.stepNo}）</div></div>
        <div class="lab-stat"><div class="lab-stat__k">当前策略</div><div class="lab-stat__v">${sim.policy} · ${sim.title}</div></div>
      `;
    }

    const player = createPlayer({
      host: box,
      totalSteps: sim.steps.length,
      baseMs: 1100,
      onRender: renderStep
    });
    registerPlayer(player);

    function rebuild(jumpEnd = false) {
      sim = buildCacheSimSteps({ mapping: mapSel.value, policy: polSel.value, sequenceText: seqInput.value });
      player.setTotal(sim.steps.length, jumpEnd ? sim.steps.length - 1 : 0);
    }

    mapSel.addEventListener('change', () => rebuild(false));
    polSel.addEventListener('change', () => rebuild(false));
    seqInput.addEventListener('change', () => rebuild(false));

    box.querySelectorAll('[data-csim-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.csimPreset;
        if (p === 'textbook') {
          mapSel.value = 'full'; seqInput.value = 'a,b,c,d,b,b,c,c,d,d,a,e';
          rebuild(true);
        } else if (p === 'thrash') {
          mapSel.value = 'direct'; polSel.value = 'LRU'; seqInput.value = '0,4,0,4,0,4,0,4';
          rebuild(false);
        } else {
          mapSel.value = 'direct'; polSel.value = 'LRU'; seqInput.value = '0,1,2,3,0,1,2,3,0,1,2,3';
          rebuild(false);
        }
      });
    });

    rebuild(false);
  }

  /* --- 4. I/O Transfer Flows: Polling / Interrupt / DMA (#ioDmaLab) --- */
  function renderIoDmaHtml() {
    return `
      <section class="apple-card lab-card" id="ioDmaLab" tabindex="-1" data-reveal>
        <div class="section-head" style="margin-bottom:8px;">
          <div>
            <div class="section-eyebrow">第 5 / 8 章 · 复习课简答与 2016/2018 真题大题</div>
            <h2 class="section-title" style="font-size:24px;">I/O 传送流程对比：程序查询 / 程序中断 / DMA</h2>
            <p class="section-sub">动态对比三种 I/O 方式的总线交互与 CPU 时间轴占用，完整还原 2016 真题中断响应 4 步与典型例题例 8 的 DMA 10 步过程。</p>
          </div>
          <div class="lab-preset-row">
            <button type="button" class="btn btn--surface btn--sm" data-io-mode="polling">程序查询 6 步</button>
            <button type="button" class="btn btn--surface btn--sm" data-io-mode="interrupt">程序中断 · 2016 真题</button>
            <button type="button" class="btn btn--primary btn--sm" data-io-mode="dma">DMA 方式 · 例 8 十步</button>
          </div>
        </div>

        ${renderPlayerBarHtml('iodma', 'I/O 与 DMA 传送流程动画')}

        <div class="anim-split">
          <div class="anim-stage" id="ioDmaStage"></div>
          <div class="anim-trace-box">
            <div class="anim-trace-box__head">
              <span id="ioDmaTitle">DMA 传送流程</span>
              <span class="pill pill--blue" id="ioDmaSignalPill">信号</span>
            </div>
            <div class="anim-explain" id="ioDmaNote"></div>
            <ol class="anim-trace" id="ioDmaTrace"></ol>
          </div>
        </div>

        <div class="io-timeline-card" id="ioTimelineBox"></div>
      </section>
    `;
  }

  function mountIoDma(root, registerPlayer, initialPreset) {
    const card = root.querySelector('#ioDmaLab');
    if (!card) return;
    const modeBtns = [...card.querySelectorAll('[data-io-mode]')];
    const stageEl = card.querySelector('#ioDmaStage');
    const titleEl = card.querySelector('#ioDmaTitle');
    const sigPill = card.querySelector('#ioDmaSignalPill');
    const noteEl = card.querySelector('#ioDmaNote');
    const traceEl = card.querySelector('#ioDmaTrace');
    const timelineEl = card.querySelector('#ioTimelineBox');

    let mode = (initialPreset === 'polling' || initialPreset === 'interrupt' || initialPreset === 'dma') ? initialPreset : 'dma';
    let sim = buildIoDmaSteps({ mode });

    const busColors = { addr: 'var(--blue)', data: 'var(--amber)', ctrl: 'var(--red)' };
    const BOX = {
      CPU:   { x: 24,  y: 36,  w: 162, h: 108 },
      MM:    { x: 24,  y: 178, w: 162, h: 92 },
      IFACE: { x: 270, y: 40,  w: 228, h: 226 },
      DEV:   { x: 576, y: 92,  w: 156, h: 118 }
    };
    const IO_ROUTES = {
      'CPU->IFACE': 'M 186 78 L 270 78',
      'IFACE->CPU': 'M 270 108 L 186 108',
      'IFACE->MM':  'M 270 214 L 186 214',
      'MM->IFACE':  'M 186 238 L 270 238',
      'CPU->MM':    'M 105 144 L 105 178',
      'DEV->IFACE': 'M 576 134 L 498 134',
      'IFACE->DEV': 'M 498 168 L 576 168'
    };

    function renderSvg(st) {
      const col = busColors[st.bus] || 'var(--blue)';
      const isSelf = st.from === st.to;

      const ifaceTitle = mode === 'dma' ? 'DMA 控制器接口' : (mode === 'interrupt' ? '程序中断接口' : '程序查询接口');
      const regLines = Object.entries(st.regs).map(([k, v], i) => `
        <text x="${BOX.IFACE.x + 14}" y="${BOX.IFACE.y + 56 + i * 32}" class="anim-node__k">${esc(k)}</text>
        <text x="${BOX.IFACE.x + BOX.IFACE.w - 14}" y="${BOX.IFACE.y + 56 + i * 32}" text-anchor="end" class="anim-node__v">${esc(v)}</text>
      `).join('');

      let activeLink = '';
      if (isSelf) {
        const b = BOX[st.from];
        activeLink = `<rect x="${b.x - 4}" y="${b.y - 4}" width="${b.w + 8}" height="${b.h + 8}" rx="8" fill="none" stroke="${col}" stroke-width="2.5" class="sig-ring" />`;
      } else {
        const d = IO_ROUTES[`${st.from}->${st.to}`] || 'M 186 92 L 270 92';
        activeLink = `
          <path d="${d}" fill="none" stroke="${col}" stroke-width="3" class="sig-flow" marker-end="url(#ioArrow)" />
          <circle r="4.5" fill="${col}" class="sig-dot">
            <animateMotion dur="0.9s" repeatCount="indefinite" path="${d}" />
          </circle>
        `;
      }

      return `
        <div class="anim-svg-scroll">
          <svg class="anim-svg" viewBox="0 0 756 296" role="img" aria-label="I/O 传送结构动画：${esc(st.signal)}">
            <defs>
              <marker id="ioArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="${col}" />
              </marker>
            </defs>
            <line x1="186" y1="78" x2="270" y2="78" class="anim-wire" />
            <line x1="186" y1="108" x2="270" y2="108" class="anim-wire" />
            <line x1="186" y1="214" x2="270" y2="214" class="anim-wire" />
            <line x1="186" y1="238" x2="270" y2="238" class="anim-wire" />
            <line x1="498" y1="134" x2="576" y2="134" class="anim-wire" />
            <line x1="498" y1="168" x2="576" y2="168" class="anim-wire" />
            <line x1="105" y1="144" x2="105" y2="178" class="anim-wire" />

            <g class="anim-node ${st.to === 'CPU' ? 'is-target' : (st.from === 'CPU' ? 'is-source' : '')}">
              <rect x="${BOX.CPU.x}" y="${BOX.CPU.y}" width="${BOX.CPU.w}" height="${BOX.CPU.h}" rx="6" />
              <text x="${BOX.CPU.x + 12}" y="${BOX.CPU.y + 26}" class="anim-node__k">CPU 处理器</text>
              <text x="${BOX.CPU.x + 12}" y="${BOX.CPU.y + 56}" class="anim-node__v">${mode === 'dma' ? '主程序 / 周期窃取' : (mode === 'interrupt' ? '主程序 / 响应中断' : '循环读状态 D')}</text>
              <text x="${BOX.CPU.x + 12}" y="${BOX.CPU.y + 84}" class="anim-node__k">${mode === 'dma' ? '仅预/后处理介入' : (mode === 'interrupt' ? '每字中断一次' : '全程踏步等待')}</text>
            </g>

            <g class="anim-node ${st.to === 'MM' ? 'is-target' : (st.from === 'MM' ? 'is-source' : '')}">
              <rect x="${BOX.MM.x}" y="${BOX.MM.y}" width="${BOX.MM.w}" height="${BOX.MM.h}" rx="6" />
              <text x="${BOX.MM.x + 12}" y="${BOX.MM.y + 26}" class="anim-node__k">主存储器 MM</text>
              <text x="${BOX.MM.x + 12}" y="${BOX.MM.y + 58}" class="anim-node__v">${mode === 'dma' ? 'M(2000H) 直传通道' : '数据区 / 断点栈'}</text>
            </g>

            <g class="anim-node ${st.to === 'IFACE' ? 'is-target' : (st.from === 'IFACE' ? 'is-source' : '')}">
              <rect x="${BOX.IFACE.x}" y="${BOX.IFACE.y}" width="${BOX.IFACE.w}" height="${BOX.IFACE.h}" rx="6" />
              <text x="${BOX.IFACE.x + 14}" y="${BOX.IFACE.y + 24}" class="anim-node__k">${ifaceTitle}</text>
              <line x1="${BOX.IFACE.x + 10}" y1="${BOX.IFACE.y + 34}" x2="${BOX.IFACE.x + BOX.IFACE.w - 10}" y2="${BOX.IFACE.y + 34}" stroke="var(--line-subtle)" />
              ${regLines}
            </g>

            <g class="anim-node ${st.to === 'DEV' ? 'is-target' : (st.from === 'DEV' ? 'is-source' : '')}">
              <rect x="${BOX.DEV.x}" y="${BOX.DEV.y}" width="${BOX.DEV.w}" height="${BOX.DEV.h}" rx="6" />
              <text x="${BOX.DEV.x + 12}" y="${BOX.DEV.y + 28}" class="anim-node__k">外设 I/O 设备</text>
              <text x="${BOX.DEV.x + 12}" y="${BOX.DEV.y + 62}" class="anim-node__v">${mode === 'dma' ? '高速块设备' : '字符 / 外设端口'}</text>
              <text x="${BOX.DEV.x + 12}" y="${BOX.DEV.y + 92}" class="anim-node__k">${mode === 'dma' ? '发 DREQ / 收 DACK' : '准备数据送接口'}</text>
            </g>

            ${activeLink}
          </svg>
        </div>
        <div class="anim-scroll-hint">左右滑动可查看完整接口连线</div>
      `;
    }

    function renderStep(stepIdx) {
      const st = sim.steps[stepIdx] || sim.steps[0];
      titleEl.textContent = sim.title;
      sigPill.textContent = st.signal;
      noteEl.textContent = st.note;
      stageEl.innerHTML = renderSvg(st);

      traceEl.innerHTML = sim.steps.map((s, i) => `
        <li class="anim-trace__item ${i === stepIdx ? 'is-current' : (i < stepIdx ? 'is-done' : '')}">
          <button type="button" data-io-jump="${i}">
            <span class="anim-trace__tag">${esc(s.tag)}</span>
            <span class="anim-trace__op">${esc(s.signal)}</span>
          </button>
        </li>
      `).join('');
      traceEl.querySelectorAll('[data-io-jump]').forEach((b) => {
        b.addEventListener('click', () => player.goTo(Number(b.dataset.ioJump)));
      });
      centerActiveTrace(traceEl);

      timelineEl.innerHTML = `
        <div class="io-timeline__head">
          <span>CPU 时间轴占比示意（对照 2018 真题）</span>
          <span>${esc(sim.cpuStateLegend)}</span>
        </div>
        <div class="io-timeline__bar">
          ${sim.timeline.map((seg, i) => `
            <div class="io-seg io-seg--${seg.kind} ${st.cpuPhase === i ? 'is-active' : ''}" style="flex:${seg.width} 1 0;">
              <span>${esc(seg.label)}</span>
            </div>
          `).join('')}
        </div>
      `;
    }

    const player = createPlayer({
      host: card,
      totalSteps: sim.steps.length,
      baseMs: 1300,
      onRender: renderStep
    });
    registerPlayer(player);

    function rebuild() {
      modeBtns.forEach((b) => {
        const on = b.dataset.ioMode === mode;
        b.classList.toggle('btn--primary', on);
        b.classList.toggle('btn--surface', !on);
      });
      sim = buildIoDmaSteps({ mode });
      player.setTotal(sim.steps.length, 0);
    }

    modeBtns.forEach((b) => b.addEventListener('click', () => { mode = b.dataset.ioMode; rebuild(); }));
    rebuild();
  }

  /* --- 5. Booth Two's-Complement Multiplication (#boothLab) --- */
  function renderBoothHtml() {
    return `
      <section class="apple-card lab-card" id="boothLab" tabindex="-1" data-reveal>
        <div class="section-head" style="margin-bottom:8px;">
          <div>
            <div class="section-eyebrow">第 6 章 · 复习课计算题必考模块</div>
            <h2 class="section-title" style="font-size:24px;">Booth 补码一位乘动态演练器</h2>
            <p class="section-sub">双符号位部分积 A、乘数寄存器 Q 与附加位 yₙ₊₁ 同步推演，醒目提示「最后一步只加不移位」，同步生成手算竖式表。</p>
          </div>
          <div class="lab-preset-row">
            <button type="button" class="btn btn--tinted btn--sm" data-booth-preset="ex623">例 6.23 (+0.0011 × -0.1011)</button>
            <button type="button" class="btn btn--surface btn--sm" data-booth-preset="np">-0.1101 × +0.1011</button>
            <button type="button" class="btn btn--surface btn--sm" data-booth-preset="nn">-0.1011 × -0.1101</button>
          </div>
        </div>

        <div class="lab-controls">
          <div class="lab-field">
            <label for="boothXSign">被乘数 x 符号</label>
            <select id="boothXSign"><option value="1" selected>+ 正</option><option value="-1">− 负</option></select>
          </div>
          <div class="lab-field">
            <label for="boothXMag">被乘数 x 小数位（4 位二进制）</label>
            <input id="boothXMag" type="text" maxlength="4" value="0011" />
          </div>
          <div class="lab-field">
            <label for="boothYSign">乘数 y 符号</label>
            <select id="boothYSign"><option value="1">+ 正</option><option value="-1" selected>− 负</option></select>
          </div>
          <div class="lab-field">
            <label for="boothYMag">乘数 y 小数位（4 位二进制）</label>
            <input id="boothYMag" type="text" maxlength="4" value="1011" />
          </div>
        </div>

        ${renderPlayerBarHtml('booth', 'Booth 乘法动画')}

        <div class="booth-stage" id="boothStage"></div>
        <div class="anim-explain" id="boothNote" style="margin:12px 0;"></div>
        <div class="pipe-table-wrap" id="boothTableWrap"></div>
        <div class="lab-readout" id="boothReadout"></div>
      </section>
    `;
  }

  function mountBooth(root, registerPlayer) {
    const card = root.querySelector('#boothLab');
    if (!card) return;
    const xSignEl = card.querySelector('#boothXSign');
    const xMagEl = card.querySelector('#boothXMag');
    const ySignEl = card.querySelector('#boothYSign');
    const yMagEl = card.querySelector('#boothYMag');
    const stageEl = card.querySelector('#boothStage');
    const noteEl = card.querySelector('#boothNote');
    const tableEl = card.querySelector('#boothTableWrap');
    const readoutEl = card.querySelector('#boothReadout');

    let sim = buildBoothSteps({ xSign: xSignEl.value, xMag: xMagEl.value, ySign: ySignEl.value, yMag: yMagEl.value });

    function renderStep(stepIdx) {
      const st = sim.steps[stepIdx] || sim.steps[0];
      const aBits = st.A_str.replace('.', '').split('');
      const qBits = st.Q_str.split('');
      const phaseBadge = st.phase === 'final'
        ? '<span class="pill pill--red">最后一步 · 不移位</span>'
        : (st.phase === 'shift' ? '<span class="pill pill--amber">算术右移 1 位 ➔</span>' : '<span class="pill pill--blue">' + esc(st.opLabel) + '</span>');

      stageEl.innerHTML = `
        <div class="booth-header-row">
          <div>${phaseBadge}</div>
          <div class="booth-rules-mini">
            <span class="${st.pair === '00' || st.pair === '11' ? 'is-on' : ''}">00 / 11 → +0</span>
            <span class="${st.pair === '01' ? 'is-on' : ''}">01 → +[x]补</span>
            <span class="${st.pair === '10' ? 'is-on' : ''}">10 → +[-x]补</span>
          </div>
        </div>
        <div class="booth-regs ${st.shifted ? 'is-shifted' : ''}">
          <div class="booth-reg-group">
            <div class="booth-reg-group__label">部分积 A（双符号位）</div>
            <div class="booth-bit-row">
              ${aBits.map((b, i) => `<span class="booth-bit ${i < 2 ? 'is-sign' : ''}">${b}</span>${i === 1 ? '<span class="booth-dot">.</span>' : ''}`).join('')}
            </div>
          </div>
          <div class="booth-reg-group">
            <div class="booth-reg-group__label">乘数寄存器 Q</div>
            <div class="booth-bit-row">
              ${qBits.map((b, i) => `<span class="booth-bit ${i === qBits.length - 1 ? 'is-decision' : ''}">${b}</span>`).join('')}
            </div>
          </div>
          <div class="booth-reg-group">
            <div class="booth-reg-group__label">附加位 yₙ₊₁</div>
            <div class="booth-bit-row">
              <span class="booth-bit is-decision">${st.yn1}</span>
            </div>
          </div>
        </div>
      `;

      noteEl.textContent = st.note;

      const visibleRows = sim.ledger.slice(0, st.ledgerCount);
      tableEl.innerHTML = `
        <table class="md-table booth-table" aria-label="Booth 算法演算步骤表">
          <thead>
            <tr><th>步次</th><th>判别 (yᵢ, yᵢ₊₁)</th><th>操作规则</th><th>加后部分积 A</th><th>移位后 A</th><th>移位后 Q</th><th>附加位</th></tr>
          </thead>
          <tbody>
            ${visibleRows.length ? visibleRows.map((r, i) => `
              <tr class="${i === visibleRows.length - 1 ? 'is-latest' : ''}">
                <td>第 ${r.round} 步</td>
                <td class="mono">${r.pair}</td>
                <td>${esc(r.rule)}</td>
                <td class="mono">${r.afterAdd}</td>
                <td class="mono">${r.afterShiftA}</td>
                <td class="mono">${r.afterShiftQ}</td>
                <td class="mono">${r.yn1}</td>
              </tr>
            `).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--ink-muted);">点击「播放」或「下一步」开始逐步演算</td></tr>'}
          </tbody>
        </table>
      `;

      const done = stepIdx === sim.steps.length - 1;
      readoutEl.innerHTML = `
        <div class="lab-stat"><div class="lab-stat__k">[x]补 / [-x]补（双符号）</div><div class="lab-stat__v">${sim.xComp} / ${sim.negXComp}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">[y]补（初值）</div><div class="lab-stat__v">${sim.yComp}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">最终补码乘积 [x·y]补</div><div class="lab-stat__v">${done ? sim.finalComp : '演算进行中...'}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">十进制真值验算</div><div class="lab-stat__v">${sim.expectedFraction} = ${sim.expectedDecimal} ${sim.verified ? '✓' : ''}</div></div>
      `;
    }

    const player = createPlayer({
      host: card,
      totalSteps: sim.steps.length,
      baseMs: 1150,
      onRender: renderStep
    });
    registerPlayer(player);

    function rebuild() {
      sim = buildBoothSteps({ xSign: xSignEl.value, xMag: xMagEl.value, ySign: ySignEl.value, yMag: yMagEl.value });
      player.setTotal(sim.steps.length, 0);
    }

    [xSignEl, ySignEl].forEach((el) => el.addEventListener('change', rebuild));
    [xMagEl, yMagEl].forEach((el) => el.addEventListener('change', () => {
      el.value = sanitize4Bits(el.value, '0011');
      rebuild();
    }));
    card.querySelectorAll('[data-booth-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = b.dataset.boothPreset;
        if (p === 'ex623') { xSignEl.value = '1'; xMagEl.value = '0011'; ySignEl.value = '-1'; yMagEl.value = '1011'; }
        else if (p === 'np') { xSignEl.value = '-1'; xMagEl.value = '1101'; ySignEl.value = '1'; yMagEl.value = '1011'; }
        else { xSignEl.value = '-1'; xMagEl.value = '1011'; ySignEl.value = '-1'; yMagEl.value = '1101'; }
        rebuild();
      });
    });

    rebuild();
  }

  /* --- 6. Centralized Bus Arbitration (#busArbLab) --- */
  function renderBusArbHtml() {
    return `
      <section class="apple-card lab-card" id="busArbLab" tabindex="-1" data-reveal>
        <div class="section-head" style="margin-bottom:8px;">
          <div>
            <div class="section-eyebrow">第 3 章 · 复习课简答原题</div>
            <h2 class="section-title" style="font-size:24px;">总线判优三方式对比动画</h2>
            <p class="section-sub">自由点选发起请求的设备，对比链式查询（支持模拟节点断路故障）、计数器定时查询（固定/循环优先级）与独立请求方式。</p>
          </div>
          <div class="lab-preset-row">
            <button type="button" class="btn btn--primary btn--sm" data-bus-mode="daisy">链式查询</button>
            <button type="button" class="btn btn--surface btn--sm" data-bus-mode="counter">计数器定时查询</button>
            <button type="button" class="btn btn--surface btn--sm" data-bus-mode="independent">独立请求</button>
          </div>
        </div>

        <div class="anim-subbar">
          <div class="bus-dev-bar" role="group" aria-label="切换设备总线请求">
            <span class="bus-dev-bar__label">发起请求：</span>
            <button type="button" class="chip" data-bus-dev="0">设备 D0</button>
            <button type="button" class="chip is-active" data-bus-dev="1">设备 D1</button>
            <button type="button" class="chip" data-bus-dev="2">设备 D2</button>
            <button type="button" class="chip is-active" data-bus-dev="3">设备 D3</button>
          </div>
          <div class="bus-extra-opts">
            <label class="anim-check" id="busFaultWrap">
              <input type="checkbox" id="busFaultChk" />
              <span>模拟 D1 电路断路故障</span>
            </label>
            <div class="chip-bar" id="busCounterWrap" hidden>
              <button type="button" class="chip is-active" data-counter-mode="fixed">从 0 开始（固定）</button>
              <button type="button" class="chip" data-counter-mode="cyclic">从上次终点继续（循环）</button>
              <button type="button" class="btn btn--tinted btn--xs" id="busNextRoundBtn">下一轮仲裁 ↻</button>
            </div>
          </div>
        </div>

        ${renderPlayerBarHtml('bus', '总线判优动画')}

        <div class="anim-stage" id="busArbStage"></div>
        <div class="anim-explain" id="busArbNote" style="margin:12px 0;"></div>
        <div class="lab-readout" id="busArbReadout"></div>
      </section>
    `;
  }

  function mountBusArb(root, registerPlayer) {
    const card = root.querySelector('#busArbLab');
    if (!card) return;
    const modeBtns = [...card.querySelectorAll('[data-bus-mode]')];
    const devBtns = [...card.querySelectorAll('[data-bus-dev]')];
    const faultWrap = card.querySelector('#busFaultWrap');
    const faultChk = card.querySelector('#busFaultChk');
    const counterWrap = card.querySelector('#busCounterWrap');
    const nextRoundBtn = card.querySelector('#busNextRoundBtn');
    const stageEl = card.querySelector('#busArbStage');
    const noteEl = card.querySelector('#busArbNote');
    const readoutEl = card.querySelector('#busArbReadout');

    let mode = 'daisy';
    let requests = [false, true, false, true];
    let faultAt1 = false;
    let counterMode = 'fixed';
    let lastWinner = -1;
    let sim = buildBusArbSteps({ mode, requests, faultAt1, counterMode, lastWinner });

    function renderSvg(st) {
      const ctrlX = 20;
      const ctrlW = 142;
      const ctrlRight = ctrlX + ctrlW; // 162 -> 84px clear gap before D0 at 246!
      const devX = [246, 374, 502, 630];
      const devY = 174;
      const devW = 104;
      const devH = 66;
      const lastBrX = devX[3] + devW / 2 - 16; // 666
      const lastBsX = devX[3] + devW / 2 + 16; // 698
      const lastCenterX = devX[3] + devW / 2;  // 682

      let wiresHtml = '';
      if (mode === 'daisy') {
        wiresHtml += `
          <line x1="${ctrlRight}" y1="72" x2="${lastBrX}" y2="72" class="anim-wire ${st.brActive ? 'is-br-on' : ''}" />
          <text x="${ctrlRight + 8}" y="64" class="anim-wire-lbl">BR 总线请求</text>
          <line x1="${ctrlRight}" y1="108" x2="${lastBsX}" y2="108" class="anim-wire ${st.bsActive ? 'is-bs-on' : ''}" />
          <text x="${ctrlRight + 8}" y="100" class="anim-wire-lbl">BS 总线忙</text>
        `;
        const bgStops = [ctrlRight, devX[0], devX[0] + devW, devX[1], devX[1] + devW, devX[2], devX[2] + devW, devX[3]];
        for (let i = 0; i < 4; i++) {
          const x1 = bgStops[i * 2];
          const x2 = bgStops[i * 2 + 1];
          const lit = st.bgChainDepth >= i;
          const broken = faultAt1 && i === 1 && st.faultHit;
          wiresHtml += `<line x1="${x1}" y1="204" x2="${x2}" y2="204" class="anim-wire ${lit ? (broken ? 'is-fault-line' : 'is-bg-on') : ''}" />`;
          if (i === 0) wiresHtml += `<text x="${ctrlRight + 8}" y="194" class="anim-wire-lbl">BG 同意链</text>`;
        }
        devX.forEach((x, i) => {
          const cx = x + devW / 2;
          wiresHtml += `<line x1="${cx - 16}" y1="72" x2="${cx - 16}" y2="${devY}" class="anim-wire ${requests[i] && st.brActive ? 'is-br-on' : ''}" />`;
          wiresHtml += `<line x1="${cx + 16}" y1="108" x2="${cx + 16}" y2="${devY}" class="anim-wire ${st.grantedNode === i ? 'is-bs-on' : ''}" />`;
        });
      } else if (mode === 'counter') {
        wiresHtml += `
          <line x1="${ctrlRight}" y1="72" x2="${lastBrX - 2}" y2="72" class="anim-wire ${st.brActive ? 'is-br-on' : ''}" />
          <text x="${ctrlRight + 8}" y="64" class="anim-wire-lbl">BR 总线请求</text>
          <line x1="${ctrlRight}" y1="108" x2="${lastBsX + 2}" y2="108" class="anim-wire ${st.bsActive ? 'is-bs-on' : ''}" />
          <text x="${ctrlRight + 8}" y="100" class="anim-wire-lbl">BS 总线忙</text>
          <line x1="${ctrlRight}" y1="142" x2="${lastCenterX}" y2="142" class="anim-wire ${st.counterVal !== null ? 'is-bg-on' : ''}" />
          <text x="${ctrlRight + 8}" y="134" class="anim-wire-lbl">设备地址线（2 位广播：${st.counterVal !== null ? st.counterVal.toString(2).padStart(2, '0') + '₂' : '--'}）</text>
        `;
        devX.forEach((x, i) => {
          const cx = x + devW / 2;
          wiresHtml += `<line x1="${cx - 18}" y1="72" x2="${cx - 18}" y2="${devY}" class="anim-wire ${requests[i] && st.brActive ? 'is-br-on' : ''}" />`;
          wiresHtml += `<line x1="${cx}" y1="142" x2="${cx}" y2="${devY}" class="anim-wire ${st.counterVal === i ? 'is-bg-on' : ''}" />`;
          wiresHtml += `<line x1="${cx + 18}" y1="108" x2="${cx + 18}" y2="${devY}" class="anim-wire ${st.grantedNode === i ? 'is-bs-on' : ''}" />`;
        });
      } else {
        devX.forEach((x, i) => {
          const cx = x + devW / 2;
          const yBr = 56 + i * 24;
          const yBg = 66 + i * 24;
          wiresHtml += `<path d="M ${ctrlRight} ${yBr} H ${cx - 12} V ${devY}" fill="none" class="anim-wire ${requests[i] && st.brActive ? 'is-br-on' : ''}" />`;
          wiresHtml += `<path d="M ${ctrlRight} ${yBg} H ${cx + 12} V ${devY}" fill="none" class="anim-wire ${st.grantedNode === i ? 'is-bg-on' : ''}" />`;
        });
        wiresHtml += `<text x="${ctrlRight + 8}" y="46" class="anim-wire-lbl">独立请求线 BR₀..₃ / 同意线 BG₀..₃（共 8 根）</text>`;
      }

      const devNodes = devX.map((x, i) => {
        const isFault = mode === 'daisy' && faultAt1 && i === 1;
        const isWin = st.grantedNode === i;
        const isActive = st.activeNode === i;
        const cls = [
          'anim-node',
          isWin ? 'is-target' : (isActive ? 'is-source' : ''),
          isFault ? 'is-fault-node' : ''
        ].join(' ');
        const status = isFault ? '⚠ 断路故障' : (isWin ? '★ 获胜 (BS=1)' : (requests[i] ? '请求中 BR=1' : '空闲'));
        return `
          <g class="${cls}">
            <rect x="${x}" y="${devY}" width="${devW}" height="${devH}" rx="6" />
            <text x="${x + 10}" y="${devY + 24}" class="anim-node__k">设备 D${i} (${i.toString(2).padStart(2, '0')}₂)</text>
            <text x="${x + 10}" y="${devY + 48}" class="anim-node__v">${status}</text>
          </g>
        `;
      }).join('');

      const ctrlSub = mode === 'counter'
        ? `计数器 = ${st.counterVal !== null ? st.counterVal.toString(2).padStart(2, '0') + '₂' : '--'}`
        : (mode === 'independent' ? '内置硬件排队器' : '串行发出 BG');

      return `
        <div class="anim-svg-scroll">
          <svg class="anim-svg" viewBox="0 0 756 266" role="img" aria-label="总线判优示意图：${esc(sim.title)}">
            ${wiresHtml}
            <g class="anim-node ${st.brActive ? 'is-source' : ''}">
              <rect x="${ctrlX}" y="54" width="${ctrlW}" height="186" rx="6" />
              <text x="${ctrlX + 12}" y="84" class="anim-node__k">总线控制部件</text>
              <text x="${ctrlX + 12}" y="114" class="anim-node__v">${esc(sim.title.replace('方式', ''))}</text>
              <text x="${ctrlX + 12}" y="148" class="anim-node__k">${ctrlSub}</text>
              <text x="${ctrlX + 12}" y="182" class="anim-node__k">BR=${st.brActive ? 1 : 0} · BS=${st.bsActive ? 1 : 0}</text>
            </g>
            ${devNodes}
          </svg>
        </div>
        <div class="anim-scroll-hint">左右滑动可查看完整总线连线</div>
      `;
    }

    function renderStep(stepIdx) {
      const st = sim.steps[stepIdx] || sim.steps[0];
      stageEl.innerHTML = renderSvg(st);
      noteEl.innerHTML = `${st.faultHit ? '<span class="pill pill--red" style="margin-right:8px;">故障阻断</span>' : (st.grantedNode >= 0 ? '<span class="pill pill--ok" style="margin-right:8px;">仲裁完成</span>' : '')}<span>${esc(st.note)}</span>`;
      const winnerTxt = sim.blockedByFault ? 'D1 断路阻断' : (sim.winner >= 0 ? `设备 D${sim.winner}` : '无请求');
      readoutEl.innerHTML = `
        <div class="lab-stat"><div class="lab-stat__k">控制线数量（n=4）</div><div class="lab-stat__v">${sim.linesFormula}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">本次仲裁获胜 / 步数</div><div class="lab-stat__v">${winnerTxt} · ${sim.steps.length}\u00A0拍</div></div>
        <div class="lab-stat"><div class="lab-stat__k">优先级策略</div><div class="lab-stat__v" style="font-size:13.5px;">${sim.priorityDesc}</div></div>
        <div class="lab-stat"><div class="lab-stat__k">可靠性特征</div><div class="lab-stat__v" style="font-size:13.5px;">${sim.faultNote}</div></div>
      `;
    }

    const player = createPlayer({
      host: card,
      totalSteps: sim.steps.length,
      baseMs: 1100,
      onRender: renderStep
    });
    registerPlayer(player);

    function rebuild() {
      modeBtns.forEach((b) => {
        const on = b.dataset.busMode === mode;
        b.classList.toggle('btn--primary', on);
        b.classList.toggle('btn--surface', !on);
      });
      devBtns.forEach((b, i) => b.classList.toggle('is-active', requests[i]));
      faultWrap.hidden = mode !== 'daisy';
      counterWrap.hidden = mode !== 'counter';
      card.querySelectorAll('[data-counter-mode]').forEach((b) => b.classList.toggle('is-active', b.dataset.counterMode === counterMode));

      sim = buildBusArbSteps({ mode, requests, faultAt1, counterMode, lastWinner });
      player.setTotal(sim.steps.length, 0);
    }

    modeBtns.forEach((b) => b.addEventListener('click', () => { mode = b.dataset.busMode; lastWinner = -1; rebuild(); }));
    devBtns.forEach((b, i) => b.addEventListener('click', () => { requests[i] = !requests[i]; rebuild(); }));
    faultChk.addEventListener('change', () => { faultAt1 = faultChk.checked; rebuild(); });
    card.querySelectorAll('[data-counter-mode]').forEach((b) => b.addEventListener('click', () => {
      counterMode = b.dataset.counterMode;
      if (counterMode === 'fixed') lastWinner = -1;
      rebuild();
    }));
    nextRoundBtn.addEventListener('click', () => {
      if (sim.winner >= 0) lastWinner = sim.winner;
      rebuild();
      player.play();
    });

    rebuild();
  }

  global.COAnim = {
    isReducedMotion,
    createPlayer,
    engines: {
      buildCpuCycleSteps,
      buildPipelineSteps,
      parseCacheTokens,
      buildCacheSimSteps,
      buildIoDmaSteps,
      buildBoothSteps,
      buildBusArbSteps
    },
    renderCpuCycleHtml,
    mountCpuCycle,
    renderPipelineHtml,
    mountPipeline,
    renderCacheSimHtml,
    mountCacheSim,
    renderIoDmaHtml,
    mountIoDma,
    renderBoothHtml,
    mountBooth,
    renderBusArbHtml,
    mountBusArb
  };
})(window);
