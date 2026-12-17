/**
 * TabAgent-Lite Safe Markdown Renderer (v1.3.0)
 * Pure utility for XSS-safe HTML rendering of assistant replies & code blocks.
 * Dependencies: none
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatInlineMarkdown(escapedLine) {
    let out = escapedLine;
    out = out.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return out;
  }

  function buildCodeBlockHtml(rawBlock, copyLabel) {
    const match = /^([A-Za-z0-9_+-]*)\r?\n([\s\S]*)$/.exec(rawBlock);
    const lang = match && match[1] ? match[1] : 'code';
    const body = match ? match[2] : rawBlock;
    const label = escapeHtml(copyLabel || 'Copy');
    return [
      '<div class="code-block">',
      `<div class="code-block-head"><span class="code-lang">${escapeHtml(lang)}</span>`,
      `<button type="button" class="btn-copy-code">${label}</button></div>`,
      `<pre><code>${escapeHtml(body)}</code></pre>`,
      '</div>',
    ].join('');
  }

  function renderMarkdown(text, copyLabel) {
    const raw = String(text || '');
    if (!raw.trim()) return '';

    const codeBlocks = [];
    const withTokens = raw.replace(/```([\s\S]*?)```/g, (_m, inner) => {
      const idx = codeBlocks.length;
      codeBlocks.push(buildCodeBlockHtml(inner, copyLabel));
      return `\n__CODE_BLOCK_${idx}__\n`;
    });

    const lines = withTokens.split(/\r?\n/);
    const htmlParts = [];
    let listTag = null;

    function closeList() {
      if (listTag) {
        htmlParts.push(`</${listTag}>`);
        listTag = null;
      }
    }

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (/^__CODE_BLOCK_\d+__$/.test(trimmed)) {
        closeList();
        htmlParts.push(trimmed);
        continue;
      }
      const heading = /^(#{1,4})\s+(.+)$/.exec(trimmed);
      if (heading) {
        closeList();
        const level = Math.min(heading[1].length + 1, 5);
        htmlParts.push(`<h${level}>${formatInlineMarkdown(escapeHtml(heading[2]))}</h${level}>`);
        continue;
      }
      if (/^[-*]\s+/.test(trimmed)) {
        if (listTag !== 'ul') {
          closeList();
          htmlParts.push('<ul>');
          listTag = 'ul';
        }
        htmlParts.push(`<li>${formatInlineMarkdown(escapeHtml(trimmed.replace(/^[-*]\s+/, '')))}</li>`);
        continue;
      }
      if (/^\d+\.\s+/.test(trimmed)) {
        if (listTag !== 'ol') {
          closeList();
          htmlParts.push('<ol>');
          listTag = 'ol';
        }
        htmlParts.push(`<li>${formatInlineMarkdown(escapeHtml(trimmed.replace(/^\d+\.\s+/, '')))}</li>`);
        continue;
      }
      closeList();
      if (trimmed) {
        htmlParts.push(`<p>${formatInlineMarkdown(escapeHtml(rawLine))}</p>`);
      }
    }
    closeList();

    let finalHtml = htmlParts.join('');
    codeBlocks.forEach((block, idx) => {
      finalHtml = finalHtml.replace(`__CODE_BLOCK_${idx}__`, () => block);
    });
    return finalHtml || `<p>${escapeHtml(raw)}</p>`;
  }

  root.UiMarkdown = Object.freeze({
    escapeHtml,
    renderMarkdown,
  });
})(typeof self !== 'undefined' ? self : window);
