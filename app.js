/* ==========================================================================
   Computer Organization Review — Apple Motion & Interactive App Engine
   ========================================================================== */
(function (global) {
  'use strict';

  const DATA = global.CO_REVIEW_DATA;
  const MD = global.COMarkdown;
  const LAB = global.COLab;

  if (!DATA || !DATA.knowledge || !DATA.questions) {
    document.getElementById('appRoot').innerHTML =
      '<div class="container section"><div class="apple-card empty-state"><div class="empty-state__title">离线数据包加载失败</div><p>请确认 web/data/bundle.js 与 index.html 位于同一项目目录中。</p></div></div>';
    return;
  }

  const STORAGE_KEY = 'co_review_state_v1';
  const MODULES = ['全部', '系统概论', '总线与存储I/O', '运算与指令', 'CPU与控制单元'];
  const Q_TYPES = ['全部', '单选题', '判断题', '填空题', '简答题', '计算与设计题'];

  const CHAPTERS = DATA.knowledge.chapters || [];
  const QUESTIONS = DATA.questions.questions || [];
  const REVIEW_SETS = (DATA.reviewSets && DATA.reviewSets.sets) || [];
  const OVERVIEW = DATA.knowledge.reviewOverview || {};

  // Fast Lookup Indexes
  const CHAPTER_BY_ID = new Map();
  const KP_BY_ID = new Map();
  const QS_BY_CHAPTER = new Map();
  const QS_BY_KP = new Map();
  const Q_BY_ID = new Map();

  CHAPTERS.forEach((ch) => {
    CHAPTER_BY_ID.set(ch.id, ch);
    QS_BY_CHAPTER.set(ch.id, []);
    (ch.keyPoints || []).forEach((kp) => {
      KP_BY_ID.set(kp.id, { ...kp, chapterId: ch.id, chapterTitle: ch.title, module: ch.module });
      QS_BY_KP.set(kp.id, []);
    });
  });

  QUESTIONS.forEach((q) => {
    Q_BY_ID.set(q.id, q);
    if (QS_BY_CHAPTER.has(q.chapterId)) QS_BY_CHAPTER.get(q.chapterId).push(q);
    // Only the primary point owns the exercise. Related links are for reading.
    QS_BY_KP.get(q.keyPointIds[0]).push(q);
  });

  // Keep stable objects for navigation and share progress by canonical ID.
  const HOMEWORK_TYPES = ['全部', '单选题', '简答题', '论述题', '计算题'];
  const assignments = new Map();
  const homeworkIds = REVIEW_SETS.find((set) => set.id === 'homework')?.questionIds || [];
  const homeworkQuestions = homeworkIds.map((id) => {
    const q = Q_BY_ID.get(id);
    const h = q.homework;
    assignments.set(h.name, (assignments.get(h.name) || 0) + 1);
    return { ...q, type: h.type, stem: h.stem ?? q.stem, options: h.options ?? q.options, answer: h.answer ?? q.answer };
  });

  // Persistent State
  function loadState() {
    const fallback = {
      theme: 'light',
      masteredKps: {},
      answers: {},      // { [qid]: { choice?, grade: 'ok'|'warn'|'bad', ts } }
      bookmarks: {},
      scratchpads: {},
      lastChapterId: null
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return { ...fallback, ...parsed };
    } catch (_) {
      return fallback;
    }
  }

  const store = loadState();
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (_) {}
  }

  // Runtime UI State
  const ui = {
    view: 'home',
    homeModule: '全部',
    showHighFreq: false,
    chapterId: store.lastChapterId || 'ch01',
    kpImportance: 'all',
    practiceMode: 'chapter', // 'chapter' | 'set' | 'kp'
    practiceChapter: 'all',
    practiceSet: REVIEW_SETS[0] ? REVIEW_SETS[0].id : 'classic-examples',
    practiceKpId: '',
    practiceType: '全部',
    practiceAssignment: 'all',
    practiceDiff: 'all',
    practiceStatus: 'all', // 'all' | 'unanswered' | 'wrong' | 'bookmarked'
    practiceIndex: 0,
    practiceDir: '', // 'next' | 'prev' | ''
    revealedMap: {},
    retainedQuestion: null,
    notebookTab: 'progress', // 'progress' | 'mistakes' | 'bookmarks'
    lightbox: { list: [], idx: 0, scale: 1, tx: 0, ty: 0 }
  };

  // DOM References
  const appRoot = document.getElementById('appRoot');
  const topNav = document.getElementById('topNav');
  const mainNav = document.getElementById('mainNav');
  const navPill = document.getElementById('navPill');
  const readProgressBar = document.getElementById('readProgressBar');
  const searchModal = document.getElementById('searchModal');
  const globalSearchInput = document.getElementById('globalSearchInput');
  const globalSearchResults = document.getElementById('globalSearchResults');
  const kpDrawer = document.getElementById('kpDrawer');
  const sheetDrawer = document.getElementById('sheetDrawer');
  const lightboxModal = document.getElementById('lightboxModal');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxStage = document.getElementById('lightboxStage');
  const toastStack = document.getElementById('toastStack');

  // Utilities
  function imgSrc(rel) {
    if (!rel) return '';
    if (/^(https?:|data:|assets\/)/.test(rel)) return rel;
    return 'assets/' + rel.replace(/^\/+/, '');
  }

  function imgLabel(rel) {
    const base = String(rel || '').split('/').pop().replace(/\.png$/i, '');
    return base.replace(/-/g, ' ');
  }

  function isObjective(q) {
    return q.type === '单选题' || q.type === '多选题' || q.type === '判断题';
  }

  function weightClass(w) {
    if (w === '高') return 'pill--amber';
    if (w === '中') return 'pill--blue';
    return '';
  }

  function weightLabel(w) {
    if (w === '高') return '高频必考';
    if (w === '中') return '重点掌握';
    return '理解了解';
  }

  function stars(n) {
    const k = Math.max(1, Math.min(3, Number(n) || 1));
    return '★'.repeat(k) + '☆'.repeat(3 - k);
  }

  function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    toastStack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'opacity 220ms ease, transform 220ms ease';
      setTimeout(() => el.remove(), 240);
    }, 2000);
  }

  function isMistake(record) {
    return record?.grade === 'bad' && !record.dismissed;
  }

  function computeMetrics() {
    const totalKps = KP_BY_ID.size;
    let masteredCount = 0;
    KP_BY_ID.forEach((_, id) => { if (store.masteredKps[id]) masteredCount++; });

    let answered = 0;
    let objectiveAnswered = 0;
    let objectiveCorrect = 0;
    let subjectiveAssessed = 0;
    let subjectiveMastered = 0;
    let wrong = 0;
    let bookmarked = 0;
    QUESTIONS.forEach((q) => {
      const a = store.answers[q.id];
      if (a) {
        answered++;
        if (isObjective(q)) {
          objectiveAnswered++;
          if (a.choice === q.answer) objectiveCorrect++;
        } else {
          subjectiveAssessed++;
          if (a.grade === 'ok') subjectiveMastered++;
        }
        if (isMistake(a)) wrong++;
      }
      if (store.bookmarks[q.id]) bookmarked++;
    });

    const masteryPct = totalKps ? Math.round((masteredCount / totalKps) * 100) : 0;
    const accuracy = objectiveAnswered ? `${Math.round(100 * objectiveCorrect / objectiveAnswered)}%（${objectiveCorrect}/${objectiveAnswered}）` : '待作答';
    const selfAssessment = subjectiveAssessed ? `${subjectiveMastered}/${subjectiveAssessed} 题自评掌握` : '待自评';
    return { totalKps, masteredCount, masteryPct, totalQs: QUESTIONS.length, answered, wrong, bookmarked, accuracy, selfAssessment };
  }

  // Theme Control
  function applyTheme(theme) {
    store.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', store.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', store.theme === 'dark' ? '#000000' : '#fbfbfd');
    document.getElementById('themeIconSun').toggleAttribute('hidden', store.theme !== 'dark');
    document.getElementById('themeIconMoon').toggleAttribute('hidden', store.theme === 'dark');
    saveState();
  }

  // Apple Sliding Pill Segmented Control
  function updateNavPill() {
    const active = mainNav.querySelector('.seg-nav__item.is-active');
    if (!active || !navPill) return;
    navPill.style.width = active.offsetWidth + 'px';
    navPill.style.transform = `translateX(${active.offsetLeft - 3}px)`;
  }

  // Scroll-Driven Stagger Reveals
  let revealObserver = null;
  function observeReveals() {
    if (revealObserver) revealObserver.disconnect();
    const nodes = appRoot.querySelectorAll('[data-reveal]');
    if (!nodes.length) return;
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      nodes.forEach((n) => n.classList.add('is-visible'));
      return;
    }
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -36px 0px', threshold: 0.04 });
    nodes.forEach((n, idx) => {
      const delay = Math.min(idx % 6, 5) * 45;
      n.style.setProperty('--reveal-delay', delay + 'ms');
      revealObserver.observe(n);
    });
  }

  // Smooth View Transition Wrapper
  function runWithTransition(fn, opts = {}) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const useVT = !reduced && !opts.instant && typeof document.startViewTransition === 'function';
    if (useVT) {
      try {
        const vt = document.startViewTransition(() => fn());
        vt.finished.catch(() => {});
        return vt;
      } catch (_) {}
    }
    fn();
    return null;
  }

  function navigate(view, opts = {}) {
    const viewChanged = ui.view !== view;
    if (viewChanged && ui.view === 'lab') {
      LAB.unmount?.();
      returnFromLab = null;
    }
    ui.view = view;
    if (opts.chapterId && CHAPTER_BY_ID.has(opts.chapterId)) {
      ui.chapterId = opts.chapterId;
      store.lastChapterId = opts.chapterId;
      saveState();
    }
    mainNav.querySelectorAll('.seg-nav__item').forEach((btn) => {
      const isAct = btn.getAttribute('data-view') === view;
      btn.classList.toggle('is-active', isAct);
      if (isAct) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    updateNavPill();

    const vt = runWithTransition(() => {
      if (view === 'practice') renderPracticeView(opts.retainQuestion);
      else renderCurrentView();
      if (!opts.keepScroll) window.scrollTo({ top: 0, behavior: 'instant' });
      if (opts.afterRender) requestAnimationFrame(opts.afterRender);
      if (opts.scrollToId) {
        requestAnimationFrame(() => {
          const target = document.getElementById(opts.scrollToId);
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    }, { instant: !viewChanged && !opts.transition });
    if (vt && opts.afterTransition) {
      vt.finished.finally(opts.afterTransition);
    }
  }

  function openPractice(opts = {}) {
    ui.practiceMode = opts.mode || 'chapter';
    if (opts.chapterId !== undefined) ui.practiceChapter = opts.chapterId;
    if (opts.setId !== undefined) ui.practiceSet = opts.setId;
    ui.practiceKpId = opts.kpId || '';
    ui.practiceAssignment = opts.assignment ?? 'all';
    ui.practiceType = opts.type ?? '全部';
    ui.practiceStatus = opts.status ?? 'all';
    ui.practiceDiff = opts.diff ?? 'all';
    ui.practiceIndex = 0;
    ui.practiceDir = '';
    if (opts.questionId) {
      const list = getFilteredQuestions();
      const idx = list.findIndex((q) => q.id === opts.questionId);
      if (idx >= 0) ui.practiceIndex = idx;
    }
    navigate('practice', { transition: true });
  }

  // ========================================================================
  // VIEW 1: HOME SHOWCASE (Apple Product Hero + Bento + 10-Chapter Grid)
  // ========================================================================
  function renderHomeView() {
    const m = computeMetrics();
    const r = 46;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - m.masteryPct / 100);

    const filteredChapters = ui.homeModule === '全部'
      ? CHAPTERS
      : CHAPTERS.filter((c) => c.module === ui.homeModule);

    const examFormats = (OVERVIEW.examFormat || []).map((ef) => `
      <div class="exam-format-tile">
        <div class="exam-format-tile__top">
          <span class="exam-format-tile__type">${MD.escapeHtml(ef.type)}</span>
          <span class="exam-format-tile__score">${MD.escapeHtml(ef.score)}</span>
        </div>
        <p class="exam-format-tile__focus">${MD.escapeHtml(ef.focus)}</p>
      </div>
    `).join('');

    const sprintCards = REVIEW_SETS.map((s) => {
      const done = s.questionIds.filter((id) => store.answers[id]).length;
      return `
        <button type="button" class="apple-card apple-card--interactive sprint-card" data-open-set="${MD.escapeHtml(s.id)}" data-reveal>
          <div>
            <div class="sprint-card__top">
              <span class="pill pill--blue">${MD.escapeHtml(s.badge || '精选')}</span>
              <span class="sprint-card__count">${s.questionIds.length}<span style="font-size:13px;font-weight:500;color:var(--ink-muted);"> 题</span></span>
            </div>
            <h3 class="sprint-card__title">${MD.escapeHtml(s.title)}</h3>
            <p class="sprint-card__desc">${MD.escapeHtml(s.description)}</p>
          </div>
          <div class="sprint-card__foot">
            <span>已完成 ${done} / ${s.questionIds.length}</span>
            <span>立即演练 →</span>
          </div>
        </button>
      `;
    }).join('');

    const chapterCards = filteredChapters.map((ch) => {
      const kps = ch.keyPoints || [];
      const doneKps = kps.filter((k) => store.masteredKps[k.id]).length;
      const pct = kps.length ? Math.round((doneKps / kps.length) * 100) : 0;
      const qCount = (QS_BY_CHAPTER.get(ch.id) || []).length;
      return `
        <article class="apple-card apple-card--interactive chapter-card" data-reveal>
          <div class="chapter-card__head">
            <span class="chapter-card__num">CH·${String(ch.number).padStart(2, '0')} · ${MD.escapeHtml(ch.module)}</span>
            <span class="pill ${weightClass(ch.examWeight)}">${weightLabel(ch.examWeight)}</span>
          </div>
          <h3 class="chapter-card__title">${MD.escapeHtml(ch.title)}</h3>
          <p class="chapter-card__summary">${MD.escapeHtml(ch.summary)}</p>
          <div class="mini-progress" aria-label="本章掌握进度 ${pct}%">
            <div class="mini-progress__fill" style="width:${pct}%"></div>
          </div>
          <div class="chapter-card__meta">
            <span>${kps.length} 个核心考点 · 已掌握 ${doneKps}</span>
            <span>${qCount} 道配套精题</span>
          </div>
          <div class="chapter-card__actions">
            <button type="button" class="btn btn--primary btn--sm" data-open-chapter="${ch.id}">精学本章</button>
            <button type="button" class="btn btn--surface btn--sm" data-practice-chapter="${ch.id}">刷本章 ${qCount} 题</button>
          </div>
        </article>
      `;
    }).join('');

    const highFreqList = (OVERVIEW.highFreqTopics || []).map((t, i) => `
      <div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--line-subtle);font-size:13.5px;">
        <span style="font-family:var(--font-mono);color:var(--blue);font-weight:700;min-width:24px;">${String(i + 1).padStart(2, '0')}</span>
        <span>${MD.escapeHtml(t)}</span>
      </div>
    `).join('');

    appRoot.innerHTML = `
      <section class="hero-showcase" id="heroShowcase">
        <div class="hero-showcase__aura" id="heroAura" aria-hidden="true"></div>
        <div class="container hero-showcase__inner">
          <div class="hero-copy">
            <h1 class="hero-title">计算机组成原理<br/><span class="hero-title__grad">复习与刷题</span></h1>
            <p class="hero-lead">按章节复习考点，做题后对照解析，再用课件原图和实验弄懂难点。</p>
            <div class="hero-cta">
              <button type="button" class="btn btn--primary" id="heroStartStudyBtn">${store.lastChapterId ? `继续第 ${(CHAPTER_BY_ID.get(ui.chapterId) || CHAPTERS[0]).number} 章` : '开始复习'}</button>
              <button type="button" class="btn btn--surface" id="heroSprintBtn">${m.wrong ? `复习 ${m.wrong} 道错题` : '练典型例题'}</button>
              <button type="button" class="btn btn--tinted" id="heroExamBtn">查看考前重点</button>
            </div>
            <p class="hero-resources">${DATA.stats.totalChapters} 章 · ${DATA.stats.totalKeyPoints} 个考点 · ${DATA.stats.totalQuestions} 道题 · ${DATA.stats.totalImages} 张课件及习题配图 · 支持离线</p>
          </div>
          <aside class="hero-plate" aria-label="课程数据">
            <div class="hero-plate__head">
              <span>CO·REVIEW</span>
              <span>数据面板</span>
            </div>
            <dl class="hero-plate__rows">
              <div><dt>章节</dt><dd>${DATA.stats.totalChapters}</dd></div>
              <div><dt>核心考点</dt><dd>${DATA.stats.totalKeyPoints}</dd></div>
              <div><dt>精解题目</dt><dd>${DATA.stats.totalQuestions}</dd></div>
              <div><dt>课程配图</dt><dd>${DATA.stats.totalImages}</dd></div>
              <div><dt>已演练</dt><dd>${m.answered}</dd></div>
            </dl>
            <div class="hero-plate__foot">
              <i aria-hidden="true"></i><span>离线数据包已载入</span>
            </div>
          </aside>
        </div>
      </section>

      <div class="container">
        <!-- Bento Progress + Official Exam Blueprint -->
        <section class="section">
          <div class="bento-grid">
            <div class="apple-card bento-card" data-reveal>
              <h2 class="section-title" style="font-size:22px;margin-bottom:18px;">复习进度总览</h2>
              <div class="ring-panel">
                <div class="activity-ring">
                  <svg viewBox="0 0 112 112">
                    <circle class="activity-ring__track" cx="56" cy="56" r="${r}"/>
                    <circle class="activity-ring__fill" cx="56" cy="56" r="${r}" stroke="var(--blue)"
                      stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"/>
                  </svg>
                  <div class="activity-ring__center">
                    <span class="activity-ring__pct">${m.masteryPct}%</span>
                    <span class="activity-ring__sub">考点掌握</span>
                  </div>
                </div>
                <div class="ring-stats">
                  <div class="ring-stat-row"><span>已掌握考点</span><strong>${m.masteredCount} / ${m.totalKps}</strong></div>
                  <div class="ring-stat-row"><span>已演练题目</span><strong>${m.answered} / ${m.totalQs}</strong></div>
                  <div class="ring-stat-row"><span>客观题正确率</span><strong>${m.accuracy}</strong></div>
                  <div class="ring-stat-row"><span>主观题自评</span><strong>${m.selfAssessment}</strong></div>
                  <div class="ring-stat-row"><span>待攻克错题</span><strong style="color:${m.wrong ? 'var(--red)' : 'var(--ink-muted)'};">${m.wrong} 题</strong></div>
                </div>
              </div>
              <div style="margin-top:18px;display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn--tinted btn--sm" id="homeGoNotebookBtn">查看分章统计</button>
                ${m.wrong ? '<button type="button" class="btn btn--surface btn--sm" id="homeDrillWrongBtn">重刷错题本</button>' : ''}
              </div>
            </div>

            <div class="apple-card bento-card" id="examBlueprint" tabindex="-1" data-reveal>
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                <div>
                  <div class="section-eyebrow">源自《复习课》</div>
                  <h2 class="section-title" style="font-size:22px;">期末题型结构与分值分布</h2>
                </div>
                <button type="button" class="btn btn--ghost btn--sm" id="toggleHighFreqBtn">
                  ${ui.showHighFreq ? '收起高频考点清单 ▲' : '展开 25 项高频考点 ▼'}
                </button>
              </div>
              <p style="margin:8px 0 0;font-size:13.5px;color:var(--ink-secondary);">${MD.escapeHtml(OVERVIEW.examScope || '')}</p>
              <div class="exam-format-grid">${examFormats}</div>
              ${ui.showHighFreq ? `<div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line-subtle);max-height:280px;overflow-y:auto;">${highFreqList}</div>` : ''}
            </div>
          </div>
        </section>

        <!-- Curated Sprint Sets -->
        <section class="section" style="padding-top:8px;">
          <div class="section-head">
            <div>
              <div class="section-eyebrow">Curated Sprints</div>
              <h2 class="section-title">考前专练与课程作业</h2>
              <p class="section-sub">按题源与压轴题型精准切分，支持立即判分、原图对照与关联考点一键抽屉速查。</p>
            </div>
          </div>
          <div class="sprint-grid">${sprintCards}</div>
        </section>

        <!-- 10-Chapter Classification Showcase -->
        <section class="section" style="padding-top:8px;padding-bottom:72px;">
          <div class="section-head">
            <div>
              <div class="section-eyebrow">Curriculum Map</div>
              <h2 class="section-title">全书 10 章模块分类导航</h2>
              <p class="section-sub">按系统概论、总线与存储 I/O、运算与指令、CPU 与控制单元四大主线组织。</p>
            </div>
            <div class="chip-bar" role="tablist" aria-label="按模块筛选章节">
              ${MODULES.map((mod) => `
                <button type="button" class="chip ${ui.homeModule === mod ? 'is-active' : ''}" data-home-module="${MD.escapeHtml(mod)}">${MD.escapeHtml(mod)}</button>
              `).join('')}
            </div>
          </div>
          <div class="chapter-grid">${chapterCards}</div>
        </section>
      </div>
    `;

    // Bind Home events
    const hero = document.getElementById('heroShowcase');
    const aura = document.getElementById('heroAura');
    if (hero && aura && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      let raf = 0;
      hero.addEventListener('pointermove', (e) => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          const rect = hero.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 28;
          const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 18;
          aura.style.setProperty('--aura-x', nx.toFixed(1) + 'px');
          aura.style.setProperty('--aura-y', ny.toFixed(1) + 'px');
        });
      });
    }

    document.getElementById('heroStartStudyBtn').addEventListener('click', () => navigate('knowledge', { chapterId: ui.chapterId }));
    document.getElementById('heroSprintBtn').addEventListener('click', () => openPractice(m.wrong
      ? { chapterId: 'all', status: 'wrong' }
      : { mode: 'set', setId: 'classic-examples' }));
    document.getElementById('heroExamBtn').addEventListener('click', () => {
      const exam = document.getElementById('examBlueprint');
      exam.focus({ preventScroll: true });
      exam.scrollIntoView();
    });
    document.getElementById('homeGoNotebookBtn').addEventListener('click', () => navigate('notebook'));
    const wrongBtn = document.getElementById('homeDrillWrongBtn');
    if (wrongBtn) wrongBtn.addEventListener('click', () => openPractice({ mode: 'chapter', chapterId: 'all', status: 'wrong' }));

    document.getElementById('toggleHighFreqBtn').addEventListener('click', () => {
      ui.showHighFreq = !ui.showHighFreq;
      renderHomeView();
    });

    appRoot.querySelectorAll('[data-home-module]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.homeModule = btn.getAttribute('data-home-module');
        runWithTransition(() => renderHomeView(), { instant: true });
      });
    });

    appRoot.querySelectorAll('[data-open-set]').forEach((btn) => {
      btn.addEventListener('click', () => openPractice({ mode: 'set', setId: btn.getAttribute('data-open-set'), type: '全部', status: 'all', diff: 'all' }));
    });
    appRoot.querySelectorAll('[data-open-chapter]').forEach((btn) => {
      btn.addEventListener('click', () => navigate('knowledge', { chapterId: btn.getAttribute('data-open-chapter') }));
    });
    appRoot.querySelectorAll('[data-practice-chapter]').forEach((btn) => {
      btn.addEventListener('click', () => openPractice({ mode: 'chapter', chapterId: btn.getAttribute('data-practice-chapter'), type: '全部', status: 'all' }));
    });

    observeReveals();
  }

  // ========================================================================
  // VIEW 2: KNOWLEDGE STUDIO (4 Modules -> 10 Chapters -> 76 Key Points)
  // ========================================================================
  function renderKpInnerHtml(kp, inDrawer = false) {
    const labLink = {
      'ch01-kp04': ['cpuCycleLab', '打开 CPU 指令周期动画', 'fetch'],
      'ch03-kp04': ['busArbLab', '打开总线判优动态演示', ''],
      'ch04-kp09': ['cacheLab', '打开 Cache 映射与替换动画', ''],
      'ch05-kp03': ['ioDmaLab', '打开程序查询流程动画', 'polling'],
      'ch05-kp04': ['ioDmaLab', '打开程序中断响应动画', 'interrupt'],
      'ch05-kp07': ['ioDmaLab', '打开 DMA 传送流程动画', 'dma'],
      'ch05-kp08': ['ioDmaLab', '打开三种 I/O 方式对比动画', 'dma'],
      'ch06-kp03': ['ieeeLab', '打开 IEEE 754 编码实验', ''],
      'ch06-kp07': ['boothLab', '打开 Booth 补码乘法动画', ''],
      'ch08-kp02': ['cpuCycleLab', '打开指令周期信息流动画', 'indirect'],
      'ch08-kp03': ['pipelineLab', '打开指令流水线时空图动画', 'ideal'],
      'ch08-kp04': ['pipelineLab', '打开流水线三大相关动画', 'hazard'],
      'ch08-kp06': ['ioDmaLab', '打开中断响应四步动画', 'interrupt'],
      'ch09-kp01': ['cpuCycleLab', '打开取指与间址微操作动画', 'indirect'],
      'ch09-kp02': ['cpuCycleLab', '打开执行周期微操作动画', 'fetch'],
      'ch09-kp03': ['cpuCycleLab', '打开中断周期微操作动画', 'interrupt']
    }[kp.id];
    const formulasHtml = (kp.formulas && kp.formulas.length) ? `
      <div class="callout-box callout-box--formula">
        <div class="callout-box__title">核心公式与定量关系</div>
        <div class="formula-grid">
          ${kp.formulas.map((f) => `<div class="formula-pill">${MD.renderInline(f)}</div>`).join('')}
        </div>
      </div>
    ` : '';

    const stepsHtml = (kp.algorithmSteps && kp.algorithmSteps.length) ? `
      <div class="callout-box callout-box--steps">
        <div class="callout-box__title">解题与设计步骤</div>
        <ol class="step-list">
          ${kp.algorithmSteps.map((st, idx) => `<li><span class="step-num">${idx + 1}</span><div>${MD.renderInline(st)}</div></li>`).join('')}
        </ol>
      </div>
    ` : '';

    const pitfallsHtml = (kp.pitfalls && kp.pitfalls.length) ? `
      <div class="callout-box callout-box--pitfall">
        <div class="callout-box__title">高频易错与避坑提示</div>
        <ul class="bullet-list">${kp.pitfalls.map((p) => `<li>${MD.renderInline(p)}</li>`).join('')}</ul>
      </div>
    ` : '';

    const examplesHtml = (kp.examples && kp.examples.length) ? `
      <div class="callout-box callout-box--example">
        <div class="callout-box__title">典型例题与关键结论</div>
        <ul class="bullet-list">${kp.examples.map((ex) => `<li>${MD.renderInline(ex)}</li>`).join('')}</ul>
      </div>
    ` : '';

    const imagesHtml = (kp.images && kp.images.length) ? `
      <div class="callout-box">
        <div class="callout-box__title">关联课件原图（共 ${kp.images.length} 张 · 点击放大）</div>
        <div class="diagram-strip">
          ${kp.images.map((im, idx) => `
            <button type="button" class="diagram-thumb" data-lightbox-group="${MD.escapeHtml(kp.id)}" data-lightbox-idx="${idx}" aria-label="放大查看 ${MD.escapeHtml(imgLabel(im))}">
              <img src="${MD.escapeHtml(imgSrc(im))}" alt="${MD.escapeHtml(kp.title)} 图 ${idx + 1}" loading="lazy" />
              <span class="diagram-thumb__label">${MD.escapeHtml(imgLabel(im))}</span>
            </button>
          `).join('')}
        </div>
      </div>
    ` : '';

    const linkedQs = QS_BY_KP.get(kp.id) || [];
    const footerHtml = !inDrawer ? `
      <div class="kp-card__footer">
        <div class="kp-sources">来源课件：${MD.escapeHtml((kp.sources || []).join(' · '))}</div>
        ${linkedQs.length ? `<button type="button" class="btn btn--tinted btn--xs" data-practice-kp="${kp.id}">本节练习 ${linkedQs.length} 题 →</button>` : ''}
      </div>
    ` : `
      <div class="kp-card__footer">
        <div class="kp-sources">来源：${MD.escapeHtml((kp.sources || []).join(' · '))}</div>
        <button type="button" class="btn btn--primary btn--xs" data-jump-kp="${kp.id}" data-jump-ch="${kp.chapterId}">前往章节精读</button>
      </div>
    `;

    return `
      ${kp.importance === 3 ? '<p class="memory-note">重点记忆 · 金色标记为原文重点，蓝色为公式，朱红色为易错提醒。</p>' : ''}
      <div class="kp-card__body ${kp.importance === 3 ? 'kp-card__body--priority' : ''}">${MD.renderMarkdown(kp.contentMarkdown)}</div>
      ${labLink ? `<button type="button" class="btn btn--tinted btn--sm" data-open-lab="${labLink[0]}" data-open-lab-kp="${kp.id}"${labLink[2] ? ` data-lab-preset="${labLink[2]}"` : ''}>${labLink[1]}</button>` : ''}
      <div class="kp-blocks">
        ${formulasHtml}
        ${stepsHtml}
        ${pitfallsHtml}
        ${examplesHtml}
        ${imagesHtml}
      </div>
      ${footerHtml}
    `;
  }

  function renderKnowledgeView() {
    const ch = CHAPTER_BY_ID.get(ui.chapterId) || CHAPTERS[0];
    const chIdx = CHAPTERS.findIndex((c) => c.id === ch.id);
    const prevCh = chIdx > 0 ? CHAPTERS[chIdx - 1] : null;
    const nextCh = chIdx < CHAPTERS.length - 1 ? CHAPTERS[chIdx + 1] : null;

    const allKps = ch.keyPoints || [];
    const visibleKps = ui.kpImportance === 'all'
      ? allKps
      : allKps.filter((k) => Number(k.importance) >= Number(ui.kpImportance));

    const doneCount = allKps.filter((k) => store.masteredKps[k.id]).length;
    const pct = allKps.length ? Math.round((doneCount / allKps.length) * 100) : 0;
    const chQuestions = QS_BY_CHAPTER.get(ch.id) || [];

    // Group sidebar chapters by 4 modules
    const sidebarModules = MODULES.slice(1).map((mod) => {
      const modChs = CHAPTERS.filter((c) => c.module === mod);
      return `
        <div class="sidebar-module">
          <div class="sidebar-module__title">${MD.escapeHtml(mod)}</div>
          ${modChs.map((c) => {
            const done = (c.keyPoints || []).filter((k) => store.masteredKps[k.id]).length;
            const dotCls = c.examWeight === '高' ? 'weight-dot--high' : (c.examWeight === '中' ? 'weight-dot--mid' : 'weight-dot--low');
            return `
              <button type="button" class="sidebar-ch ${c.id === ch.id ? 'is-active' : ''}" data-select-ch="${c.id}">
                <span class="sidebar-ch__left">
                  <span class="weight-dot ${dotCls}" title="${weightLabel(c.examWeight)}"></span>
                  <span class="sidebar-ch__label">${MD.escapeHtml(c.title)}</span>
                </span>
                <span class="sidebar-ch__count">${done}/${(c.keyPoints || []).length}</span>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }).join('');

    const sidebarToc = `
      <div class="sidebar-toc">
        <div class="sidebar-module__title">本章考点速跳</div>
        ${allKps.map((kp, i) => `
          <button type="button" class="sidebar-toc__link" data-scroll-kp="${kp.id}">
            <span class="sidebar-toc__dot ${store.masteredKps[kp.id] ? 'is-done' : ''}"></span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${i + 1}. ${MD.escapeHtml(kp.title)}</span>
          </button>
        `).join('')}
      </div>
    `;

    const kpCardsHtml = visibleKps.map((kp) => {
      const isMastered = !!store.masteredKps[kp.id];
      return `
        <article class="apple-card kp-card ${isMastered ? 'is-mastered' : ''}" id="${kp.id}" data-reveal>
          <div class="kp-card__head">
            <div>
              <div class="kp-card__kicker">
                <span class="kp-card__id">${MD.escapeHtml(kp.id)}</span>
                <span class="kp-stars" title="重要度 ${kp.importance}/3">${stars(kp.importance)}</span>
                ${(kp.tags || []).map((t) => `<span class="pill">${MD.escapeHtml(t)}</span>`).join('')}
              </div>
              <h2 class="kp-card__title" tabindex="-1">${MD.escapeHtml(kp.title)}</h2>
            </div>
            <button type="button" class="master-toggle ${isMastered ? 'is-mastered' : ''}" data-toggle-master="${kp.id}">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                ${isMastered ? '<polyline points="20 6 9 17 4 12"/>' : '<circle cx="12" cy="12" r="9"/>'}
              </svg>
              <span>${isMastered ? '已掌握' : '标记掌握'}</span>
            </button>
          </div>
          ${renderKpInnerHtml(kp, false)}
        </article>
      `;
    }).join('');

    appRoot.innerHTML = `
      <div class="container studio-layout view-enter">
        <aside class="studio-sidebar" aria-label="章节导航">
          ${sidebarModules}
          ${sidebarToc}
        </aside>

        <section class="studio-main">
          <div class="apple-card chapter-hero">
            <div class="chapter-hero__top">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="pill pill--blue">${MD.escapeHtml(ch.module)}</span>
                <span class="pill ${weightClass(ch.examWeight)}">${weightLabel(ch.examWeight)}</span>
                <span class="pill">已掌握 ${doneCount} / ${allKps.length}（${pct}%）</span>
              </div>
              <button type="button" class="btn btn--primary btn--sm" id="chGoPracticeBtn">刷本章 ${chQuestions.length} 题 →</button>
            </div>
            <h1 class="chapter-hero__title" tabindex="-1">${MD.escapeHtml(ch.title)}</h1>
            <p class="chapter-hero__summary">${MD.escapeHtml(ch.summary)}</p>
            <div class="mini-progress" style="margin-top:16px;"><div class="mini-progress__fill" style="width:${pct}%"></div></div>
            <div class="chapter-hero__bar">
              <div class="chip-bar">
                <button type="button" class="chip ${ui.kpImportance === 'all' ? 'is-active' : ''}" data-kp-filter="all">全部考点 (${allKps.length})</button>
                <button type="button" class="chip ${ui.kpImportance === '3' ? 'is-active' : ''}" data-kp-filter="3">核心必考 ★★★ (${allKps.filter((k) => k.importance === 3).length})</button>
                <button type="button" class="chip ${ui.kpImportance === '2' ? 'is-active' : ''}" data-kp-filter="2">重要及以上 ★★+ (${allKps.filter((k) => k.importance >= 2).length})</button>
              </div>
              <button type="button" class="btn btn--ghost btn--sm" id="markChapterAllBtn">
                ${doneCount === allKps.length ? '取消本章全掌握' : '一键标记本章已掌握'}
              </button>
            </div>
          </div>

          <div class="kp-list">
            ${kpCardsHtml || '<div class="apple-card empty-state"><div class="empty-state__title">当前重要度筛选下暂无考点</div></div>'}
          </div>

          <div class="chapter-pager">
            ${prevCh ? `<button type="button" class="btn btn--surface" data-select-ch="${prevCh.id}">← ${MD.escapeHtml(prevCh.title)}</button>` : '<span></span>'}
            ${nextCh ? `<button type="button" class="btn btn--primary" data-select-ch="${nextCh.id}">${MD.escapeHtml(nextCh.title)} →</button>` : '<span></span>'}
          </div>
        </section>
      </div>
    `;

    appRoot.querySelectorAll('[data-select-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.kpImportance = 'all';
        navigate('knowledge', { chapterId: btn.getAttribute('data-select-ch'), transition: true });
      });
    });

    appRoot.querySelectorAll('[data-scroll-kp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.getAttribute('data-scroll-kp'));
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    appRoot.querySelectorAll('[data-kp-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.kpImportance = btn.getAttribute('data-kp-filter');
        renderKnowledgeView();
      });
    });

    document.getElementById('chGoPracticeBtn').addEventListener('click', () => {
      openPractice({ mode: 'chapter', chapterId: ch.id, type: '全部', status: 'all' });
    });

    document.getElementById('markChapterAllBtn').addEventListener('click', () => {
      const targetState = doneCount !== allKps.length;
      allKps.forEach((k) => {
        if (targetState) store.masteredKps[k.id] = true;
        else delete store.masteredKps[k.id];
      });
      saveState();
      showToast(targetState ? `已将「${ch.title}」全部标为掌握` : '已重置本章掌握状态');
      renderKnowledgeView();
    });

    appRoot.querySelectorAll('[data-toggle-master]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-toggle-master');
        if (store.masteredKps[id]) {
          delete store.masteredKps[id];
          showToast('已取消掌握标记');
        } else {
          store.masteredKps[id] = true;
          showToast('已标记为掌握');
        }
        saveState();
        renderKnowledgeView();
      });
    });

    appRoot.querySelectorAll('[data-practice-kp]').forEach((btn) => {
      btn.addEventListener('click', () => openPractice({ mode: 'kp', chapterId: ch.id, kpId: btn.getAttribute('data-practice-kp'), type: '全部', status: 'all' }));
    });

    bindLabLinks(appRoot);
    bindDiagramClicks(appRoot, (group) => {
      const kp = KP_BY_ID.get(group);
      return kp ? (kp.images || []).map((im) => ({ src: imgSrc(im), caption: `${kp.title} · ${imgLabel(im)}` })) : [];
    });

    observeReveals();
  }

  // ========================================================================
  // VIEW 3: PRACTICE ARENA (4 Curated Sets + Directional Slide)
  // ========================================================================
  function inHomework() {
    return ui.practiceMode === 'set' && ui.practiceSet === 'homework';
  }

  function getFilteredQuestions() {
    let base = QUESTIONS;
    if (inHomework()) {
      base = homeworkQuestions.filter((q) => ui.practiceAssignment === 'all' || q.homework.name === ui.practiceAssignment);
    } else if (ui.practiceMode === 'set') {
      const setObj = REVIEW_SETS.find((s) => s.id === ui.practiceSet);
      base = setObj ? setObj.questionIds.map((id) => Q_BY_ID.get(id)).filter(Boolean) : [];
    } else if (ui.practiceMode === 'kp' && ui.practiceKpId) {
      base = QS_BY_KP.get(ui.practiceKpId) || [];
    } else if (ui.practiceChapter !== 'all') {
      base = QS_BY_CHAPTER.get(ui.practiceChapter) || [];
    }

    return base.filter((q) => {
      if (ui.practiceType !== '全部' && q.type !== ui.practiceType) return false;
      if (ui.practiceDiff !== 'all' && String(q.difficulty) !== String(ui.practiceDiff)) return false;
      if (ui.practiceStatus === 'unanswered' && store.answers[q.id]) return false;
      if (ui.practiceStatus === 'wrong' && !isMistake(store.answers[q.id])) return false;
      if (ui.practiceStatus === 'bookmarked' && !store.bookmarks[q.id]) return false;
      return true;
    });
  }

  function renderPracticeView(retain = null) {
    const list = getFilteredQuestions();
    const matchingCount = list.length;
    ui.retainedQuestion = retain && !list.includes(retain) ? retain : null;
    if (ui.retainedQuestion) list.splice(ui.practiceIndex, 0, retain);
    if (ui.practiceIndex >= list.length) ui.practiceIndex = Math.max(0, list.length - 1);
    const q = list[ui.practiceIndex] || null;

    const activeSet = REVIEW_SETS.find((s) => s.id === ui.practiceSet);
    const activeKp = ui.practiceKpId ? KP_BY_ID.get(ui.practiceKpId) : null;
    const returnKp = ui.practiceMode === 'kp' ? activeKp : null;
    const selectedChapter = ui.practiceMode === 'chapter' && CHAPTER_BY_ID.get(ui.practiceChapter);
    const returnChapter = CHAPTER_BY_ID.get(returnKp?.chapterId) || selectedChapter
      || CHAPTER_BY_ID.get(q?.chapterId) || CHAPTER_BY_ID.get(ui.chapterId) || CHAPTERS[0];
    const exitButton = `
      <button type="button" class="btn btn--tinted btn--sm" data-exit-practice>
        ← 退出演练，返回${returnKp ? '原考点' : `第 ${returnChapter.number} 章`}
      </button>
    `;

    let scopeSelectorHtml = '';
    if (ui.practiceMode === 'chapter') {
      scopeSelectorHtml = `
        <select class="filter-select" id="pracChapterSel" aria-label="按章节筛选">
          <option value="all" ${ui.practiceChapter === 'all' ? 'selected' : ''}>全部 10 章 (${QUESTIONS.length} 题)</option>
          ${CHAPTERS.map((c) => `
            <option value="${c.id}" ${ui.practiceChapter === c.id ? 'selected' : ''}>${MD.escapeHtml(c.title)} (${(QS_BY_CHAPTER.get(c.id) || []).length} 题)</option>
          `).join('')}
        </select>
      `;
    } else if (ui.practiceMode === 'set') {
      scopeSelectorHtml = `
        <select class="filter-select" id="pracSetSel" aria-label="选择精选专练集">
          ${REVIEW_SETS.map((s) => `
            <option value="${MD.escapeHtml(s.id)}" ${ui.practiceSet === s.id ? 'selected' : ''}>${MD.escapeHtml(s.title)} (${s.questionIds.length} 题)</option>
          `).join('')}
        </select>
      `;
      if (inHomework()) {
        scopeSelectorHtml += `
          <select class="filter-select" id="pracAssignmentSel" aria-label="选择作业">
            <option value="all">全部作业 (${homeworkQuestions.length} 题)</option>
            ${[...assignments].map(([name, count]) => `
              <option value="${MD.escapeHtml(name)}" ${ui.practiceAssignment === name ? 'selected' : ''}>${MD.escapeHtml(name)} (${count} 题)</option>
            `).join('')}
          </select>
        `;
      }
    } else if (activeKp) {
      scopeSelectorHtml = `
        <span class="pill pill--blue">本节练习 · ${MD.escapeHtml(activeKp.title)}</span>
        <button type="button" class="btn btn--ghost btn--xs" id="clearKpScopeBtn">切换到全部题目</button>
      `;
    }

    let runnerHtml = '';
    let visibleImages = [];
    if (!q) {
      runnerHtml = `
        <div class="apple-card empty-state">
          <div class="empty-state__title">当前筛选条件下没有匹配题目</div>
          <p>尝试切换章节、题型或重置状态筛选。</p>
          <button type="button" class="btn btn--primary btn--sm" id="resetPracticeFilterBtn">重置全部筛选</button>
        </div>
      `;
    } else {
      const rec = store.answers[q.id] || null;
      const isBookmarked = !!store.bookmarks[q.id];
      const revealed = isObjective(q) ? !!rec : (ui.revealedMap[q.id] ?? !!rec);
      const diffText = q.difficulty === 3 ? '拔高大题' : (q.difficulty === 2 ? '中等' : '基础');
      const animClass = ui.practiceDir === 'next' ? 'runner-anim--next' : (ui.practiceDir === 'prev' ? 'runner-anim--prev' : 'view-enter');

      let bodyControlHtml = '';
      if (isObjective(q)) {
        bodyControlHtml = `
          <div class="option-list" role="group" aria-label="题目选项">
            ${(q.options || []).map((opt, idx) => {
              const key = q.type === '判断题' ? opt : (opt.match(/^([A-Z])\s*[.、．]/) ? opt.match(/^([A-Z])/)[1] : String.fromCharCode(65 + idx));
              const cleanText = q.type === '判断题' ? opt : opt.replace(/^[A-Z]\s*[.、．]\s*/, '');
              let cls = '';
              if (rec) {
                if (key === q.answer) cls = 'is-correct';
                else if (rec.choice === key) cls = 'is-wrong';
              }
              return `
                <button type="button" class="option-btn ${cls}" aria-pressed="${rec?.choice === key}" data-choose-opt="${MD.escapeHtml(key)}">
                  <span class="option-btn__key">${MD.escapeHtml(q.type === '判断题' ? (idx === 0 ? '✓' : '✕') : key)}</span>
                  <span>${MD.renderInline(cleanText)}</span>
                </button>
              `;
            }).join('')}
          </div>
        `;
      } else {
        const savedDraft = store.scratchpads[q.id] || '';
        bodyControlHtml = `
          <div class="subjective-pad">
            <textarea class="scratchpad-input" id="subjectiveScratch" aria-label="答题草稿" placeholder="在此写下你的推导思路、公式或要点（自动保存草稿）...">${MD.escapeHtml(savedDraft)}</textarea>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <button type="button" class="btn btn--primary btn--sm" id="toggleRevealBtn" aria-expanded="${revealed}">${revealed ? '收起参考答案与精解' : '查看参考答案与分步精解'}</button>
              ${revealed ? `
                <div class="self-grade-row">
                  <span style="font-size:12.5px;color:var(--ink-muted);">自评掌握：</span>
                  <button type="button" class="grade-btn grade-btn--ok ${rec && rec.grade === 'ok' ? 'is-active' : ''}" data-self-grade="ok">完全掌握</button>
                  <button type="button" class="grade-btn grade-btn--warn ${rec && rec.grade === 'warn' ? 'is-active' : ''}" data-self-grade="warn">略微模糊</button>
                  <button type="button" class="grade-btn grade-btn--bad ${rec && rec.grade === 'bad' ? 'is-active' : ''}" data-self-grade="bad">没做对 · 记错题</button>
                </div>
              ` : ''}
            </div>
          </div>
        `;
      }

      // Some original slides contain the worked solution. Keep them out of the
      // preview strip and the lightbox until the student reveals the answer.
      visibleImages = revealed ? q.images : q.images.slice(0, q.promptImageCount ?? q.images.length);
      const qImagesHtml = visibleImages.length ? `
        <div class="diagram-strip" style="margin-top:16px;">
          ${visibleImages.map((im, idx) => `
            <button type="button" class="diagram-thumb" data-lightbox-group="${MD.escapeHtml(q.id)}" data-lightbox-idx="${idx}">
              <img src="${MD.escapeHtml(imgSrc(im))}" alt="题目附图 ${idx + 1}" loading="lazy" />
              <span class="diagram-thumb__label">${idx >= q.promptImageCount ? '解答原图' : '点击放大原图'} ${idx + 1}</span>
            </button>
          `).join('')}
        </div>
      ` : '';

      const kpLinksHtml = [...q.keyPointIds, ...(q.relatedKeyPointIds || [])].map((kpid, index) => {
        const kp = KP_BY_ID.get(kpid);
        return kp ? `<button type="button" class="kp-link-chip" data-open-kp-drawer="${kp.id}">${index ? '拓展' : '主考点'} · ${MD.escapeHtml(kp.title)}</button>` : '';
      }).join('');

      const analysisHtml = revealed ? `
        <div class="analysis-panel">
          ${isObjective(q) ? `<div class="analysis-panel__label" role="status">${rec.choice === q.answer ? '回答正确' : '回答有误'} · 你的答案：${MD.escapeHtml(rec.choice ?? '')}</div>` : ''}
          <div class="analysis-panel__label">${q.homework ? '参考答案' : '标准答案'}</div>
          ${q.homework?.note ? `<p class="section-sub">${MD.escapeHtml(q.homework.note)}</p>` : ''}
          <div class="analysis-panel__answer">${MD.renderMarkdown(q.answer)}</div>
          <div class="analysis-panel__label">分步精解</div>
          <div>${MD.renderMarkdown(q.analysis)}</div>
          ${kpLinksHtml ? `<div class="kp-link-bar"><span style="font-size:12px;color:var(--ink-muted);">关联考点速查：</span>${kpLinksHtml}</div>` : ''}
        </div>
      ` : '';

      runnerHtml = `
        <div class="runner-wrap">
          <article class="apple-card question-card ${animClass}" id="activeQuestionCard" data-question-id="${q.id}" tabindex="-1">
            <div class="question-card__top">
              <div class="question-card__badges">
                <span class="question-card__counter">${ui.practiceIndex + 1} / ${list.length}</span>
                <span class="pill pill--blue">${MD.escapeHtml(q.type)}</span>
                <span class="pill">${MD.escapeHtml(q.chapterTitle)}</span>
                <span class="pill ${q.difficulty === 3 ? 'pill--amber' : ''}">${diffText}</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <button type="button" class="btn btn--ghost btn--xs" id="toggleBookmarkBtn">
                  ${isBookmarked ? '★ 已收藏' : '☆ 收藏'}
                </button>
                <button type="button" class="btn btn--surface btn--xs" id="openSheetBtn">题号总览</button>
              </div>
            </div>

            <div class="question-card__source">
              <span>题源：${MD.escapeHtml(q.source)}${inHomework() ? ' · ' + q.homework.score + ' 分' : ''}</span>
              ${(q.tags || []).map((t) => `<span class="pill">${MD.escapeHtml(t)}</span>`).join('')}
            </div>

            <div class="question-stem">${MD.renderMarkdown(q.stem)}</div>
            ${qImagesHtml}
            ${bodyControlHtml}
            ${analysisHtml}
          </article>

          <div class="runner-nav">
            <button type="button" class="btn btn--surface" id="prevQBtn" ${ui.practiceIndex <= 0 ? 'disabled' : ''}>← 上一题</button>
            ${exitButton}
            <button type="button" class="btn btn--primary" id="nextQBtn" ${ui.practiceIndex >= list.length - 1 && !(ui.retainedQuestion && !matchingCount) ? 'disabled' : ''}>${ui.retainedQuestion && !matchingCount ? '结束本轮' : '下一题 →'}</button>
          </div>
          <div class="runner-shortcuts">快捷键：← / → 切题 · 1-4 选答案 · Enter 展开解析</div>
        </div>
      `;
    }

    appRoot.innerHTML = `
      <div class="container practice-shell view-enter">
        <div class="apple-card practice-controls">
          <div class="practice-controls__row">
            <div class="chip-bar">
              ${exitButton}
              <button type="button" class="chip ${ui.practiceMode === 'chapter' ? 'is-active' : ''}" data-prac-mode="chapter">按章节刷题</button>
              <button type="button" class="chip ${ui.practiceMode === 'set' ? 'is-active' : ''}" data-prac-mode="set">精选专练与作业</button>
              ${activeKp ? `<button type="button" class="chip ${ui.practiceMode === 'kp' ? 'is-active' : ''}" data-prac-mode="kp">考点专项</button>` : ''}
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              ${scopeSelectorHtml}
              <select class="filter-select" id="pracDiffSel" aria-label="按难度筛选">
                <option value="all" ${ui.practiceDiff === 'all' ? 'selected' : ''}>全部难度</option>
                <option value="1" ${ui.practiceDiff === '1' ? 'selected' : ''}>基础</option>
                <option value="2" ${ui.practiceDiff === '2' ? 'selected' : ''}>中等</option>
                <option value="3" ${ui.practiceDiff === '3' ? 'selected' : ''}>拔高大题</option>
              </select>
              <select class="filter-select" id="pracStatusSel" aria-label="按状态筛选">
                <option value="all" ${ui.practiceStatus === 'all' ? 'selected' : ''}>全部状态</option>
                <option value="unanswered" ${ui.practiceStatus === 'unanswered' ? 'selected' : ''}>仅看未做</option>
                <option value="wrong" ${ui.practiceStatus === 'wrong' ? 'selected' : ''}>仅看错题</option>
                <option value="bookmarked" ${ui.practiceStatus === 'bookmarked' ? 'selected' : ''}>仅看收藏</option>
              </select>
            </div>
          </div>
          <div class="practice-controls__row">
            <div class="chip-bar">
              ${(inHomework() ? HOMEWORK_TYPES : Q_TYPES).map((t) => `<button type="button" class="chip ${ui.practiceType === t ? 'is-active' : ''}" data-prac-type="${t}">${t}</button>`).join('')}
            </div>
            <span style="font-size:13px;color:var(--ink-muted);">共匹配 <strong>${matchingCount}</strong> 题${ui.retainedQuestion ? ' · 已保留当前题供回顾' : ''}${ui.practiceMode === 'set' && activeSet ? ' · ' + MD.escapeHtml(activeSet.source) : ''}</span>
          </div>
        </div>

        ${runnerHtml}
      </div>
    `;

    // Bind Practice events
    appRoot.querySelectorAll('[data-exit-practice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (returnChapter.id !== ui.chapterId || (returnKp && returnKp.importance < Number(ui.kpImportance))) {
          ui.kpImportance = 'all';
        }
        navigate('knowledge', {
          chapterId: returnChapter.id,
          afterRender: () => {
            const target = returnKp ? document.getElementById(returnKp.id) : appRoot.querySelector('.chapter-hero');
            // Measure the final position, without the chapter and card entrance transforms.
            appRoot.querySelector('.studio-layout').classList.remove('view-enter');
            if (returnKp) {
              target.classList.add('is-visible');
              target.getAnimations().forEach((animation) => animation.finish());
            }
            target.scrollIntoView({ behavior: 'instant', block: 'start' });
            target.querySelector('h1, h2').focus({ preventScroll: true });
          }
        });
      });
    });
    appRoot.querySelectorAll('[data-prac-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.practiceMode = btn.getAttribute('data-prac-mode');
        resetPracticeScope();
      });
    });

    const chSel = document.getElementById('pracChapterSel');
    if (chSel) chSel.addEventListener('change', () => { ui.practiceChapter = chSel.value; ui.practiceIndex = 0; ui.practiceDir = ''; renderPracticeView(); });

    const setSel = document.getElementById('pracSetSel');
    if (setSel) setSel.addEventListener('change', () => {
      ui.practiceSet = setSel.value;
      ui.practiceAssignment = 'all';
      resetPracticeScope();
    });
    const assignmentSel = document.getElementById('pracAssignmentSel');
    if (assignmentSel) assignmentSel.addEventListener('change', () => {
      ui.practiceAssignment = assignmentSel.value;
      resetPracticeScope();
    });

    function resetPracticeScope() {
      ui.practiceType = '全部';
      ui.practiceIndex = 0;
      ui.practiceDir = '';
      renderPracticeView();
    }

    const clearKp = document.getElementById('clearKpScopeBtn');
    if (clearKp) clearKp.addEventListener('click', () => { ui.practiceMode = 'chapter'; ui.practiceKpId = ''; ui.practiceChapter = 'all'; ui.practiceIndex = 0; renderPracticeView(); });

    document.getElementById('pracDiffSel').addEventListener('change', (e) => { ui.practiceDiff = e.target.value; ui.practiceIndex = 0; ui.practiceDir = ''; renderPracticeView(); });
    document.getElementById('pracStatusSel').addEventListener('change', (e) => { ui.practiceStatus = e.target.value; ui.practiceIndex = 0; ui.practiceDir = ''; renderPracticeView(); });

    appRoot.querySelectorAll('[data-prac-type]').forEach((btn) => {
      btn.addEventListener('click', () => { ui.practiceType = btn.getAttribute('data-prac-type'); ui.practiceIndex = 0; ui.practiceDir = ''; renderPracticeView(); });
    });

    const resetBtn = document.getElementById('resetPracticeFilterBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        ui.practiceType = '全部'; ui.practiceDiff = 'all'; ui.practiceStatus = 'all'; ui.practiceIndex = 0;
        renderPracticeView();
      });
    }

    if (q) {
      appRoot.querySelectorAll('[data-choose-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const choice = btn.getAttribute('data-choose-opt');
          const ok = choice === q.answer;
          store.answers[q.id] = { choice, grade: ok ? 'ok' : 'bad', ts: Date.now() };
          saveState();
          renderAfterAnswer(q, `[data-choose-opt="${CSS.escape(choice)}"]`);
        });
      });

      const scratch = document.getElementById('subjectiveScratch');
      if (scratch) {
        scratch.addEventListener('input', () => {
          store.scratchpads[q.id] = scratch.value;
          saveState();
        });
      }

      const revBtn = document.getElementById('toggleRevealBtn');
      if (revBtn) {
        revBtn.addEventListener('click', () => {
          ui.revealedMap[q.id] = revBtn.getAttribute('aria-expanded') !== 'true';
          renderAfterAnswer(q, '#toggleRevealBtn');
        });
      }

      appRoot.querySelectorAll('[data-self-grade]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const grade = btn.getAttribute('data-self-grade');
          store.answers[q.id] = { grade, ts: Date.now() };
          ui.revealedMap[q.id] = true;
          saveState();
          showToast(grade === 'ok' ? '已记录为完全掌握' : (grade === 'bad' ? '已加入错题本' : '已标记为模糊需复习'));
          renderAfterAnswer(q, `[data-self-grade="${grade}"]`);
        });
      });

      document.getElementById('toggleBookmarkBtn').addEventListener('click', () => {
        if (store.bookmarks[q.id]) { delete store.bookmarks[q.id]; showToast('已取消收藏'); }
        else { store.bookmarks[q.id] = true; showToast('已加入收藏夹'); }
        saveState();
        renderAfterAnswer(q, '#toggleBookmarkBtn');
      });

      document.getElementById('openSheetBtn').addEventListener('click', () => openSheetDrawer(list));
      document.getElementById('prevQBtn').addEventListener('click', () => stepQuestion(-1, list));
      document.getElementById('nextQBtn').addEventListener('click', () => stepQuestion(1, list));

      appRoot.querySelectorAll('[data-open-kp-drawer]').forEach((btn) => {
        btn.addEventListener('click', () => openKpDrawer(btn.getAttribute('data-open-kp-drawer')));
      });

      bindDiagramClicks(appRoot, () => visibleImages.map((im, idx) => ({
        src: imgSrc(im),
        caption: `${q.chapterTitle} · ${q.source} · 图 ${idx + 1}`
      })));
    }
  }

  function renderAfterAnswer(question, control) {
    ui.practiceDir = '';
    renderPracticeView(question);
    appRoot.querySelector(control)?.focus({ preventScroll: true });
  }

  function jumpQuestion(question) {
    ui.practiceIndex = Math.max(0, getFilteredQuestions().indexOf(question));
    renderPracticeView(question);
    (document.getElementById('activeQuestionCard') || appRoot).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function stepQuestion(delta, list) {
    const next = list[ui.practiceIndex + delta];
    if (!next && !(delta > 0 && ui.retainedQuestion && list.length === 1)) return;
    ui.practiceDir = delta > 0 ? 'next' : 'prev';
    jumpQuestion(next);
  }

  // ========================================================================
  // VIEW 4: INTERACTIVE VISUAL LAB
  // ========================================================================
  let returnFromLab = null;
  let pendingLabPreset = null;

  function bindLabLinks(container, kpId) {
    container.querySelectorAll('[data-open-lab]').forEach((button) => {
      button.addEventListener('click', () => {
        const view = ui.view;
        const scrollY = window.scrollY;
        const retainQuestion = ui.retainedQuestion;
        const labId = button.dataset.openLab;
        const sourceKpId = kpId || button.dataset.openLabKp || '';
        const preset = button.dataset.labPreset || '';
        const returnFocus = sourceKpId
          ? `#${CSS.escape(sourceKpId)} [data-open-lab="${labId}"]`
          : `[data-open-lab="${labId}"]`;
        const opener = document.activeElement;
        if (kpId) closeKpDrawer();
        pendingLabPreset = { labId, preset };
        returnFromLab = () => {
          const restoreFocus = () => {
            const target = opener.isConnected
              ? opener
              : (container.querySelector(returnFocus) || container.querySelector(`[data-open-lab="${labId}"]`));
            target?.focus({ preventScroll: true });
          };
          navigate(view, {
            retainQuestion,
            afterRender: () => {
              window.scrollTo(0, scrollY);
              if (kpId) {
                appRoot.querySelector(`[data-open-kp-drawer="${CSS.escape(kpId)}"]`)?.focus({ preventScroll: true });
                openKpDrawer(kpId);
              }
              restoreFocus();
            },
            afterTransition: () => {
              if (!kpId && document.activeElement === document.body) restoreFocus();
            }
          });
        };
        navigate('lab', { afterRender: () => {
          const experiment = document.getElementById(labId);
          experiment.querySelector('.section-head').append(document.getElementById('returnFromLabBtn'));
          experiment.focus({ preventScroll: true });
          experiment.scrollIntoView();
        } });
      });
    });
  }

  function renderLab() {
    LAB.unmount?.();
    const presetOpt = pendingLabPreset;
    pendingLabPreset = null;
    appRoot.innerHTML = LAB.renderLabView();
    if (returnFromLab) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn--surface btn--sm';
      button.id = 'returnFromLabBtn';
      button.textContent = '← 返回刚才的复习';
      button.addEventListener('click', returnFromLab);
      appRoot.querySelector('.section-head').append(button);
    }
    LAB.mount(appRoot, presetOpt);
    observeReveals();
  }

  // ========================================================================
  // VIEW 5: STUDY NOTEBOOK & ANALYTICS
  // ========================================================================
  function renderNotebookView() {
    const m = computeMetrics();
    const mistakes = QUESTIONS.filter((q) => isMistake(store.answers[q.id]));
    const bookmarks = QUESTIONS.filter((q) => store.bookmarks[q.id]);

    let bodyHtml = '';
    if (ui.notebookTab === 'progress') {
      bodyHtml = `
        <div class="apple-card" style="padding:24px;">
          <div class="section-head" style="margin-bottom:16px;">
            <div>
              <h2 class="section-title" style="font-size:21px;">分章掌握度与刷题统计</h2>
              <p class="section-sub">已掌握 ${m.masteredCount}/${m.totalKps} 个考点 · 已做 ${m.answered}/${m.totalQs} 题<br>客观题正确率：${m.accuracy} · 主观题自评：${m.selfAssessment}</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn--surface btn--sm" id="exportProgressBtn">导出进度 JSON</button>
              <button type="button" class="btn btn--ghost btn--sm" id="resetProgressBtn" style="color:var(--red);">清空学习记录</button>
            </div>
          </div>
          <div class="progress-list">
            ${CHAPTERS.map((ch) => {
              const kps = ch.keyPoints || [];
              const doneK = kps.filter((k) => store.masteredKps[k.id]).length;
              const qs = QS_BY_CHAPTER.get(ch.id) || [];
              const doneQ = qs.filter((q) => store.answers[q.id]).length;
              const pct = kps.length ? Math.round((doneK / kps.length) * 100) : 0;
              return `
                <div class="progress-row">
                  <div class="progress-row__name">${MD.escapeHtml(ch.title)}</div>
                  <div class="mini-progress"><div class="mini-progress__fill" style="width:${pct}%"></div></div>
                  <div class="progress-row__stat">考点 ${doneK}/${kps.length} · 题 ${doneQ}/${qs.length}</div>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="btn btn--tinted btn--xs" data-nb-study="${ch.id}">精学</button>
                    <button type="button" class="btn btn--surface btn--xs" data-nb-prac="${ch.id}">刷题</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else if (ui.notebookTab === 'mistakes') {
      bodyHtml = `
        <div class="apple-card" style="padding:24px;">
          <div class="section-head" style="margin-bottom:16px;">
            <div>
              <h2 class="section-title" style="font-size:21px;">错题本（${mistakes.length} 题）</h2>
              <p class="section-sub">客观题答错或主观题自评“没做对”的题目会自动收录于此。</p>
            </div>
            ${mistakes.length ? '<button type="button" class="btn btn--primary btn--sm" id="nbDrillMistakesBtn">一键重刷全部错题 →</button>' : ''}
          </div>
          ${mistakes.length ? `
            <div class="saved-list">
              ${mistakes.map((q) => `
                <div class="saved-item">
                  <div style="min-width:0;flex:1;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <span class="pill pill--red">${MD.escapeHtml(q.type)}</span>
                      <span class="pill">${MD.escapeHtml(q.chapterTitle)}</span>
                      <span class="pill">${MD.escapeHtml(q.source)}</span>
                    </div>
                    <div class="saved-item__stem">${MD.escapeHtml(q.stem.replace(/\s+/g, ' ').slice(0, 120))}</div>
                  </div>
                  <div style="display:flex;gap:8px;flex-shrink:0;">
                    <button type="button" class="btn btn--primary btn--xs" data-nb-open-q="${q.id}" data-nb-q-status="wrong">重做</button>
                    <button type="button" class="btn btn--ghost btn--xs" data-nb-clear-wrong="${q.id}">移出</button>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<div class="empty-state"><div class="empty-state__title">暂无错题记录</div><p>做题时答错或自评未掌握的题目会出现在这里。</p></div>'}
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="apple-card" style="padding:24px;">
          <div class="section-head" style="margin-bottom:16px;">
            <div>
              <h2 class="section-title" style="font-size:21px;">我的收藏（${bookmarks.length} 题）</h2>
              <p class="section-sub">把考前需要重点复盘的经典大题与易混题收藏起来。</p>
            </div>
            ${bookmarks.length ? '<button type="button" class="btn btn--primary btn--sm" id="nbDrillBookmarksBtn">专练全部收藏 →</button>' : ''}
          </div>
          ${bookmarks.length ? `
            <div class="saved-list">
              ${bookmarks.map((q) => `
                <div class="saved-item">
                  <div style="min-width:0;flex:1;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <span class="pill pill--blue">${MD.escapeHtml(q.type)}</span>
                      <span class="pill">${MD.escapeHtml(q.chapterTitle)}</span>
                    </div>
                    <div class="saved-item__stem">${MD.escapeHtml(q.stem.replace(/\s+/g, ' ').slice(0, 120))}</div>
                  </div>
                  <div style="display:flex;gap:8px;flex-shrink:0;">
                    <button type="button" class="btn btn--primary btn--xs" data-nb-open-q="${q.id}" data-nb-q-status="bookmarked">查看</button>
                    <button type="button" class="btn btn--ghost btn--xs" data-nb-unbookmark="${q.id}">取消</button>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<div class="empty-state"><div class="empty-state__title">收藏夹还是空的</div><p>刷题时点击右上角“☆ 收藏”即可保存高价值题目。</p></div>'}
        </div>
      `;
    }

    appRoot.innerHTML = `
      <div class="container notebook-shell view-enter">
        <div class="section-head">
          <div>
            <div class="section-eyebrow">Study Notebook</div>
            <h1 class="section-title">复习记录与错题本</h1>
          </div>
          <div class="chip-bar">
            <button type="button" class="chip ${ui.notebookTab === 'progress' ? 'is-active' : ''}" data-nb-tab="progress">分章进度</button>
            <button type="button" class="chip ${ui.notebookTab === 'mistakes' ? 'is-active' : ''}" data-nb-tab="mistakes">错题本 (${mistakes.length})</button>
            <button type="button" class="chip ${ui.notebookTab === 'bookmarks' ? 'is-active' : ''}" data-nb-tab="bookmarks">收藏夹 (${bookmarks.length})</button>
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;

    appRoot.querySelectorAll('[data-nb-tab]').forEach((btn) => {
      btn.addEventListener('click', () => { ui.notebookTab = btn.getAttribute('data-nb-tab'); renderNotebookView(); });
    });
    appRoot.querySelectorAll('[data-nb-study]').forEach((btn) => {
      btn.addEventListener('click', () => navigate('knowledge', { chapterId: btn.getAttribute('data-nb-study') }));
    });
    appRoot.querySelectorAll('[data-nb-prac]').forEach((btn) => {
      btn.addEventListener('click', () => openPractice({ mode: 'chapter', chapterId: btn.getAttribute('data-nb-prac'), status: 'all' }));
    });
    appRoot.querySelectorAll('[data-nb-open-q]').forEach((btn) => {
      btn.addEventListener('click', () => openPractice({
        mode: 'chapter', chapterId: 'all', type: '全部',
        status: btn.getAttribute('data-nb-q-status'),
        questionId: btn.getAttribute('data-nb-open-q')
      }));
    });
    appRoot.querySelectorAll('[data-nb-clear-wrong]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-nb-clear-wrong');
        if (store.answers[id]) store.answers[id].dismissed = true;
        saveState();
        showToast('已从错题本移出');
        renderNotebookView();
      });
    });
    appRoot.querySelectorAll('[data-nb-unbookmark]').forEach((btn) => {
      btn.addEventListener('click', () => {
        delete store.bookmarks[btn.getAttribute('data-nb-unbookmark')];
        saveState();
        showToast('已取消收藏');
        renderNotebookView();
      });
    });

    const drillMistakes = document.getElementById('nbDrillMistakesBtn');
    if (drillMistakes) drillMistakes.addEventListener('click', () => openPractice({ mode: 'chapter', chapterId: 'all', type: '全部', status: 'wrong' }));
    const drillBm = document.getElementById('nbDrillBookmarksBtn');
    if (drillBm) drillBm.addEventListener('click', () => openPractice({ mode: 'chapter', chapterId: 'all', type: '全部', status: 'bookmarked' }));

    const expBtn = document.getElementById('exportProgressBtn');
    if (expBtn) {
      expBtn.addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'co-review-progress.json';
        a.click();
        URL.revokeObjectURL(a.href);
        showToast('已导出学习进度');
      });
    }
    const rstBtn = document.getElementById('resetProgressBtn');
    if (rstBtn) {
      rstBtn.addEventListener('click', () => {
        if (!window.confirm('确认清空所有考点掌握、答题记录与收藏夹吗？')) return;
        store.masteredKps = {}; store.answers = {}; store.bookmarks = {}; store.scratchpads = {};
        store.lastChapterId = null;
        ui.chapterId = CHAPTERS[0].id;
        ui.revealedMap = {};
        saveState();
        showToast('已重置全部学习记录');
        renderNotebookView();
      });
    }
  }

  function renderCurrentView() {
    if (ui.view === 'home') renderHomeView();
    else if (ui.view === 'knowledge') renderKnowledgeView();
    else if (ui.view === 'practice') renderPracticeView();
    else if (ui.view === 'lab') renderLab();
    else renderNotebookView();
  }

  // ========================================================================
  // SPOTLIGHT SEARCH MODAL (Ctrl+K)
  // ========================================================================
  function showDialog(dialog) {
    if (dialog.open) return;
    dialog.showModal();
    requestAnimationFrame(() => { if (dialog.open) dialog.classList.add('is-open'); });
  }

  function closeDialog(dialog) {
    dialog.classList.remove('is-open');
    dialog.close();
  }

  function openSearch() {
    globalSearchInput.value = '';
    renderSearchResults('');
    showDialog(searchModal);
  }
  function closeSearch() { closeDialog(searchModal); }

  function renderSearchResults(query) {
    const q = query.trim().toLowerCase();
    const hits = [];

    if (!q) {
      ['Cache', '汉明码', 'Booth', 'DMA', '寻址方式', '微程序', '总线判优'].forEach((term) => {
        hits.push(`<button type="button" class="search-hit" data-quick-term="${term}"><div class="search-hit__top"><span class="pill pill--blue">高频热搜</span></div><div class="search-hit__title">${term}</div></button>`);
      });
      globalSearchResults.innerHTML = hits.join('');
      globalSearchResults.querySelectorAll('[data-quick-term]').forEach((b) => {
        b.addEventListener('click', () => { globalSearchInput.value = b.getAttribute('data-quick-term'); renderSearchResults(globalSearchInput.value); });
      });
      return;
    }

    const kpHits = [];
    KP_BY_ID.forEach((kp) => {
      const hay = `${kp.title} ${kp.chapterTitle} ${(kp.tags || []).join(' ')} ${kp.contentMarkdown}`.toLowerCase();
      if (hay.includes(q)) kpHits.push(kp);
    });

    // Search the original assignment wording without listing the same ID twice.
    const compactQuery = q.replace(/[\s·]+/g, '');
    const homeworkHits = homeworkQuestions.filter((item) => {
      const h = item.homework;
      const label = `${h.name}第${h.number}题`;
      return (compactQuery && label.includes(compactQuery)) ||
        (h.stem && h.stem.toLowerCase().includes(q) && !Q_BY_ID.get(item.id).stem.toLowerCase().includes(q));
    });
    const homeworkMatches = new Set(homeworkHits.map((item) => item.id));
    const qHits = homeworkHits.concat(QUESTIONS.filter((item) => {
      const hay = `${item.stem} ${item.chapterTitle} ${item.source} ${(item.tags || []).join(' ')}`.toLowerCase();
      return !homeworkMatches.has(item.id) && hay.includes(q);
    }));

    kpHits.slice(0, 10).forEach((kp) => {
      hits.push(`
        <button type="button" class="search-hit" data-hit-kp="${kp.id}" data-hit-ch="${kp.chapterId}">
          <div class="search-hit__top"><span class="pill pill--blue">考点</span><span>${MD.escapeHtml(kp.chapterTitle)}</span></div>
          <div class="search-hit__title">${MD.escapeHtml(kp.title)}</div>
          <div class="search-hit__snippet">${MD.escapeHtml((kp.tags || []).join(' · '))}</div>
        </button>
      `);
    });

    qHits.slice(0, 12).forEach((item) => {
      hits.push(`
        <button type="button" class="search-hit" data-hit-q="${item.id}" data-hit-qch="${item.chapterId}">
          <div class="search-hit__top"><span class="pill pill--amber">${MD.escapeHtml(item.type)}</span><span>${MD.escapeHtml(item.chapterTitle)} · ${MD.escapeHtml(item.source)}</span></div>
          <div class="search-hit__title">${MD.escapeHtml(item.stem.replace(/\s+/g, ' ').slice(0, 90))}</div>
        </button>
      `);
    });

    globalSearchResults.innerHTML = hits.length
      ? hits.join('')
      : '<div class="empty-state" style="padding:28px;">未找到相关考点或题目，换个关键词试试。</div>';

    globalSearchResults.querySelectorAll('[data-hit-kp]').forEach((b) => {
      b.addEventListener('click', () => {
        closeSearch();
        navigate('knowledge', { chapterId: b.getAttribute('data-hit-ch'), scrollToId: b.getAttribute('data-hit-kp') });
      });
    });
    globalSearchResults.querySelectorAll('[data-hit-q]').forEach((b) => {
      b.addEventListener('click', () => {
        closeSearch();
        const questionId = b.getAttribute('data-hit-q');
        if (homeworkMatches.has(questionId)) {
          openPractice({ mode: 'set', setId: 'homework', assignment: Q_BY_ID.get(questionId).homework.name, questionId });
        } else {
          openPractice({ chapterId: b.getAttribute('data-hit-qch'), questionId });
        }
      });
    });
  }

  // ========================================================================
  // iOS SLIDE-OVER SHEETS (Knowledge Quick-Read & Question Navigator)
  // ========================================================================
  function openKpDrawer(kpId) {
    const kp = KP_BY_ID.get(kpId);
    if (!kp) return;
    document.getElementById('kpDrawerEyebrow').textContent = `${kp.chapterTitle} · ${kp.id}`;
    document.getElementById('kpDrawerTitle').textContent = kp.title;
    const body = document.getElementById('kpDrawerBody');
    body.innerHTML = renderKpInnerHtml(kp, true);

    const jumpBtn = body.querySelector('[data-jump-kp]');
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => {
        closeKpDrawer();
        navigate('knowledge', { chapterId: jumpBtn.getAttribute('data-jump-ch'), scrollToId: jumpBtn.getAttribute('data-jump-kp') });
      });
    }
    bindDiagramClicks(body, () => (kp.images || []).map((im) => ({ src: imgSrc(im), caption: `${kp.title} · ${imgLabel(im)}` })));

    bindLabLinks(body, kpId);
    showDialog(kpDrawer);
  }
  function closeKpDrawer() {
    closeDialog(kpDrawer);
  }

  function openSheetDrawer(list) {
    document.getElementById('sheetDrawerTitle').textContent = `当前列表共 ${list.length} 题`;
    const body = document.getElementById('sheetDrawerBody');
    body.innerHTML = `
      <div class="q-sheet-grid">
        ${list.map((item, idx) => {
          const rec = store.answers[item.id];
          let cls = '';
          if (idx === ui.practiceIndex) cls = 'is-current';
          else if (rec && rec.grade === 'ok') cls = 'is-ok';
          else if (rec && rec.grade === 'bad') cls = 'is-bad';
          return `<button type="button" class="q-sheet-cell ${cls}" data-sheet-idx="${idx}">${idx + 1}</button>`;
        }).join('')}
      </div>
    `;
    body.querySelectorAll('[data-sheet-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        const question = list[Number(b.getAttribute('data-sheet-idx'))];
        ui.practiceDir = '';
        closeSheetDrawer();
        if (question !== ui.retainedQuestion) jumpQuestion(question);
      });
    });
    showDialog(sheetDrawer);
  }
  function closeSheetDrawer() {
    closeDialog(sheetDrawer);
  }

  // ========================================================================
  // HIGH-DPI LIGHTBOX (Zoom + Drag Pan + Multi-Image Gallery)
  // ========================================================================
  function bindDiagramClicks(container, getGalleryFn) {
    container.querySelectorAll('[data-lightbox-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const group = btn.getAttribute('data-lightbox-group');
        const idx = Number(btn.getAttribute('data-lightbox-idx')) || 0;
        const list = getGalleryFn(group);
        if (list.length) openLightbox(list, idx);
      });
    });
  }

  function applyLightboxTransform() {
    const lb = ui.lightbox;
    lightboxImg.style.transform = `translate3d(${lb.tx}px, ${lb.ty}px, 0) scale(${lb.scale})`;
    document.getElementById('lightboxZoom').textContent = Math.round(lb.scale * 100) + '%';
  }

  function renderLightboxItem() {
    const lb = ui.lightbox;
    const item = lb.list[lb.idx];
    if (!item) return;
    lb.scale = 1; lb.tx = 0; lb.ty = 0;
    lightboxImg.src = item.src;
    lightboxImg.alt = item.caption;
    document.getElementById('lightboxCaption').textContent = item.caption;
    document.getElementById('lightboxCounter').textContent = `${lb.idx + 1} / ${lb.list.length}`;
    document.getElementById('lightboxPrevBtn').disabled = lb.list.length <= 1;
    document.getElementById('lightboxNextBtn').disabled = lb.list.length <= 1;
    applyLightboxTransform();
  }

  function openLightbox(list, idx) {
    ui.lightbox.list = list;
    ui.lightbox.idx = Math.max(0, Math.min(idx, list.length - 1));
    renderLightboxItem();
    showDialog(lightboxModal);
  }
  function closeLightbox() {
    closeDialog(lightboxModal);
  }

  // Lightbox Zoom & Drag Interactions
  document.getElementById('zoomInBtn').addEventListener('click', () => { ui.lightbox.scale = Math.min(3.5, ui.lightbox.scale + 0.25); applyLightboxTransform(); });
  document.getElementById('zoomOutBtn').addEventListener('click', () => { ui.lightbox.scale = Math.max(0.5, ui.lightbox.scale - 0.25); applyLightboxTransform(); });
  document.getElementById('resetZoomBtn').addEventListener('click', () => { ui.lightbox.scale = 1; ui.lightbox.tx = 0; ui.lightbox.ty = 0; applyLightboxTransform(); });
  document.getElementById('lightboxPrevBtn').addEventListener('click', () => {
    const n = ui.lightbox.list.length;
    if (n > 1) { ui.lightbox.idx = (ui.lightbox.idx - 1 + n) % n; renderLightboxItem(); }
  });
  document.getElementById('lightboxNextBtn').addEventListener('click', () => {
    const n = ui.lightbox.list.length;
    if (n > 1) { ui.lightbox.idx = (ui.lightbox.idx + 1) % n; renderLightboxItem(); }
  });
  document.getElementById('closeLightboxBtn').addEventListener('click', closeLightbox);

  lightboxStage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.18 : -0.18;
    ui.lightbox.scale = Math.max(0.5, Math.min(3.5, ui.lightbox.scale + delta));
    applyLightboxTransform();
  }, { passive: false });

  lightboxStage.addEventListener('dblclick', () => {
    ui.lightbox.scale = ui.lightbox.scale > 1.05 ? 1 : 2;
    ui.lightbox.tx = 0; ui.lightbox.ty = 0;
    applyLightboxTransform();
  });

  let dragStart = null;
  lightboxStage.addEventListener('pointerdown', (e) => {
    if (e.target !== lightboxImg) return;
    dragStart = { x: e.clientX - ui.lightbox.tx, y: e.clientY - ui.lightbox.ty };
    lightboxStage.classList.add('is-dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragStart) return;
    ui.lightbox.tx = e.clientX - dragStart.x;
    ui.lightbox.ty = e.clientY - dragStart.y;
    applyLightboxTransform();
  });
  window.addEventListener('pointerup', () => {
    dragStart = null;
    lightboxStage.classList.remove('is-dragging');
  });

  // ========================================================================
  // GLOBAL EVENT WIRING & KEYBOARD SHORTCUTS
  // ========================================================================
  document.getElementById('brandBtn').addEventListener('click', () => navigate('home'));
  mainNav.querySelectorAll('.seg-nav__item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.getAttribute('data-view')));
  });
  document.getElementById('themeToggleBtn').addEventListener('click', () => applyTheme(store.theme === 'dark' ? 'light' : 'dark'));
  document.getElementById('openSearchBtn').addEventListener('click', openSearch);
  document.getElementById('closeSearchBtn').addEventListener('click', closeSearch);
  globalSearchInput.addEventListener('input', () => renderSearchResults(globalSearchInput.value));
  searchModal.addEventListener('click', (e) => { if (e.target === searchModal) closeSearch(); });

  document.getElementById('closeKpDrawerBtn').addEventListener('click', closeKpDrawer);
  kpDrawer.addEventListener('click', (e) => { if (e.target === kpDrawer) closeKpDrawer(); });
  document.getElementById('closeSheetDrawerBtn').addEventListener('click', closeSheetDrawer);
  sheetDrawer.addEventListener('click', (e) => { if (e.target === sheetDrawer) closeSheetDrawer(); });

  window.addEventListener('scroll', () => {
    const y = window.scrollY || 0;
    topNav.classList.toggle('is-scrolled', y > 8);
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const pct = maxScroll > 0 ? Math.min(100, (y / maxScroll) * 100) : 0;
    readProgressBar.style.width = pct.toFixed(1) + '%';
  }, { passive: true });

  window.addEventListener('resize', updateNavPill);

  document.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      const dialog = [lightboxModal, sheetDrawer, kpDrawer, searchModal].find((item) => item.open);
      if (dialog) {
        e.preventDefault();
        closeDialog(dialog);
      }
      return;
    }
    if (lightboxModal.open) {
      if (e.key === 'ArrowLeft') document.getElementById('lightboxPrevBtn').click();
      if (e.key === 'ArrowRight') document.getElementById('lightboxNextBtn').click();
      return;
    }
    if (kpDrawer.open || sheetDrawer.open) return;
    const tag = (e.target && e.target.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchModal.open) closeSearch(); else openSearch();
      return;
    }
    if (typing || searchModal.open || e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === '/') { e.preventDefault(); openSearch(); return; }

    if (ui.view === 'practice') {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        document.getElementById(e.key === 'ArrowLeft' ? 'prevQBtn' : 'nextQBtn')?.click();
      } else if (e.key === 'Enter' && !e.target.closest?.('button, a')) {
        const rev = document.getElementById('toggleRevealBtn');
        if (rev) rev.click();
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const opts = appRoot.querySelectorAll('[data-choose-opt]');
        const target = opts[Number(e.key) - 1];
        if (target) target.click();
      }
    }
  });

  [searchModal, kpDrawer, sheetDrawer, lightboxModal].forEach((dialog) => {
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeDialog(dialog);
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const controls = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href]')]
        .filter((control) => control.getClientRects().length);
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    });
  });

  // Boot
  if (/Mac/.test(navigator.platform)) {
    document.getElementById('searchShortcut').textContent = '⌘K';
    document.getElementById('openSearchBtn').title = '搜索 (⌘K)';
  }
  applyTheme(store.theme);
  if (new URLSearchParams(location.search).get('set') === 'homework') {
    openPractice({ mode: 'set', setId: 'homework' });
  } else {
    renderCurrentView();
  }
  requestAnimationFrame(updateNavPill);
})(window);
