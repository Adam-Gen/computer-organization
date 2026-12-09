/* ==========================================================================
   Offline Markdown + GFM Table + KaTeX Renderer (with graceful fallback)
   ========================================================================== */
(function (global) {
  'use strict';

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const SYMBOL_MAP = [
    [/\\times\b/g, '×'], [/\\cdot\b/g, '·'], [/\\pm\b/g, '±'], [/\\mp\b/g, '∓'],
    [/\\le\b/g, '≤'], [/\\leq\b/g, '≤'], [/\\ge\b/g, '≥'], [/\\geq\b/g, '≥'],
    [/\\ne\b/g, '≠'], [/\\neq\b/g, '≠'], [/\\approx\b/g, '≈'], [/\\equiv\b/g, '≡'],
    [/\\oplus\b/g, '⊕'], [/\\land\b/g, '∧'], [/\\lor\b/g, '∨'], [/\\neg\b/g, '¬'],
    [/\\to\b/g, '→'], [/\\rightarrow\b/g, '→'], [/\\Rightarrow\b/g, '⇒'],
    [/\\leftarrow\b/g, '←'], [/\\leftrightarrow\b/g, '↔'], [/\\Leftrightarrow\b/g, '⇔'],
    [/\\mu\b/g, 'μ'], [/\\alpha\b/g, 'α'], [/\\beta\b/g, 'β'], [/\\gamma\b/g, 'γ'],
    [/\\delta\b/g, 'δ'], [/\\Delta\b/g, 'Δ'], [/\\lambda\b/g, 'λ'], [/\\sigma\b/g, 'σ'],
    [/\\Sigma\b/g, 'Σ'], [/\\omega\b/g, 'ω'], [/\\infty\b/g, '∞'], [/\\ldots\b/g, '…'],
    [/\\cdots\b/g, '⋯'], [/\\,/g, ' '], [/\\;/g, ' '], [/\\quad\b/g, '  ']
  ];

  function fallbackMathHtml(tex, displayMode) {
    let s = escapeHtml(tex.trim());
    s = s.replace(/\\text\{([^}]*)\}/g, '$1');
    s = s.replace(/\\mathrm\{([^}]*)\}/g, '$1');
    s = s.replace(/\\mathbf\{([^}]*)\}/g, '<strong>$1</strong>');
    s = s.replace(/\\overline\{([^}]*)\}/g, '<span style="text-decoration:overline">$1</span>');
    s = s.replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)');
    for (const [re, rep] of SYMBOL_MAP) s = s.replace(re, rep);
    s = s.replace(/\^\{([^}]+)\}/g, '<sup>$1</sup>');
    s = s.replace(/\^([A-Za-z0-9*+\-])/g, '<sup>$1</sup>');
    s = s.replace(/_\{([^}]+)\}/g, '<sub>$1</sub>');
    s = s.replace(/_([A-Za-z0-9])/g, '<sub>$1</sub>');
    return displayMode
      ? '<div class="math-display math-fallback">' + s + '</div>'
      : '<span class="math-fallback">' + s + '</span>';
  }

  function renderMath(tex, displayMode) {
    if (global.katex && typeof global.katex.renderToString === 'function') {
      try {
        const html = global.katex.renderToString(tex.trim(), {
          displayMode: !!displayMode,
          throwOnError: false,
          strict: false
        });
        return displayMode ? '<div class="math-display">' + html + '</div>' : html;
      } catch (_) {
        return fallbackMathHtml(tex, displayMode);
      }
    }
    return fallbackMathHtml(tex, displayMode);
  }

  function renderInline(text) {
    if (!text) return '';
    const tokens = [];
    const stash = (html) => {
      const idx = tokens.length;
      tokens.push(html);
      return '\u0000T' + idx + '\u0000';
    };

    let s = String(text);
    // 1. Inline code
    s = s.replace(/`([^`\n]+)`/g, (_, code) => stash('<code>' + escapeHtml(code) + '</code>'));
    // 2. Display math $$...$$ inside inline text
    s = s.replace(/\\\\|\\\$|\$\$((?:\\.|(?!\$\$)[\s\S])+?)\$\$/g, (m, tex) =>
      tex === undefined ? m : stash(renderMath(tex, true))
    );
    // 3. Inline math $...$
    s = s.replace(/\\\\|\\\$|\$(?!\$)((?:\\.|[^\n$\\])+?)\$/g, (m, tex) =>
      tex === undefined ? m : stash(renderMath(tex, false))
    );

    s = escapeHtml(s);
    s = s.replace(/\\([\\*_~\[\]$])/g, '$1');
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>');

    return s.replace(/\u0000T(\d+)\u0000/g, (_, idx) => tokens[Number(idx)]);
  }

  function isTableDivider(line) {
    const t = line.trim();
    if (!t.includes('|')) return false;
    return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(t);
  }

  function splitTableRow(line) {
    let t = line.trim();
    if (t.startsWith('|')) t = t.slice(1);
    if (t.endsWith('|')) t = t.slice(0, -1);
    const cells = [];
    let cur = '';
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '\\' && t[i + 1] === '|') {
        cur += '|';
        i++;
      } else if (t[i] === '|') {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += t[i];
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function parseAligns(dividerLine) {
    return splitTableRow(dividerLine).map((c) => {
      const left = c.startsWith(':');
      const right = c.endsWith(':');
      if (left && right) return 'center';
      if (right) return 'right';
      return 'left';
    });
  }

  function renderMarkdown(md) {
    if (!md) return '';
    const lines = String(md).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Fenced code block
      if (trimmed.startsWith('```')) {
        const lang = trimmed.slice(3).trim();
        const buf = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          buf.push(lines[i]);
          i++;
        }
        i++;
        out.push('<pre class="md-pre"><code' + (lang ? ' data-lang="' + escapeHtml(lang) + '"' : '') + '>' + escapeHtml(buf.join('\n')) + '</code></pre>');
        continue;
      }

      // Standalone display math $$...$$
      if (trimmed.startsWith('$$')) {
        if (trimmed.endsWith('$$') && trimmed.length > 4) {
          out.push(renderMath(trimmed.slice(2, -2), true));
          i++;
          continue;
        }
        const buf = [trimmed.slice(2)];
        i++;
        while (i < lines.length) {
          const cur = lines[i];
          const endIdx = cur.indexOf('$$');
          if (endIdx !== -1) {
            buf.push(cur.slice(0, endIdx));
            i++;
            break;
          }
          buf.push(cur);
          i++;
        }
        out.push(renderMath(buf.join('\n'), true));
        continue;
      }

      // Headings
      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const lvl = Math.min(4, Math.max(2, hMatch[1].length + 1));
        out.push('<h' + lvl + ' class="md-h">' + renderInline(hMatch[2]) + '</h' + lvl + '>');
        i++;
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('>')) {
        const buf = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          buf.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        out.push('<blockquote class="md-quote">' + buf.map(renderInline).join('<br/>') + '</blockquote>');
        continue;
      }

      // GFM Table
      if (trimmed.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
        const headers = splitTableRow(lines[i]);
        const aligns = parseAligns(lines[i + 1]);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          rows.push(splitTableRow(lines[i]));
          i++;
        }
        let tbl = '<div class="md-table-wrap"><table class="md-table"><thead><tr>';
        headers.forEach((h, idx) => {
          const al = aligns[idx] || 'left';
          tbl += '<th style="text-align:' + al + '">' + renderInline(h) + '</th>';
        });
        tbl += '</tr></thead><tbody>';
        rows.forEach((r) => {
          tbl += '<tr>';
          headers.forEach((_, idx) => {
            const al = aligns[idx] || 'left';
            tbl += '<td style="text-align:' + al + '">' + renderInline(r[idx] || '') + '</td>';
          });
          tbl += '</tr>';
        });
        tbl += '</tbody></table></div>';
        out.push(tbl);
        continue;
      }

      // Unordered list
      if (/^[-*+]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          items.push('<li>' + renderInline(lines[i].trim().replace(/^[-*+]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ul class="md-list">' + items.join('') + '</ul>');
        continue;
      }

      // Ordered list
      if (/^\d+[.、]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\d+[.、]\s+/.test(lines[i].trim())) {
          items.push('<li>' + renderInline(lines[i].trim().replace(/^\d+[.、]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ol class="md-list md-list--ol">' + items.join('') + '</ol>');
        continue;
      }

      // Paragraph
      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].trim().startsWith('```') &&
        !lines[i].trim().startsWith('$$') &&
        !/^#{1,4}\s+/.test(lines[i].trim()) &&
        !lines[i].trim().startsWith('>') &&
        !/^[-*+]\s+/.test(lines[i].trim()) &&
        !/^\d+[.、]\s+/.test(lines[i].trim()) &&
        !(lines[i].includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1]))
      ) {
        pLines.push(renderInline(lines[i].trim()));
        i++;
      }
      out.push('<p class="md-p">' + pLines.join('<br/>') + '</p>');
    }

    return out.join('\n');
  }

  global.COMarkdown = {
    escapeHtml,
    renderInline,
    renderMarkdown,
    renderMath
  };
})(window);
