/**
 * TabAgent-Lite Messages & Topbar UI Module (v1.3.0)
 * Pure DOM rendering for workspace header, welcome screen, message bubbles & collapsible tool logs.
 * Dependencies: protocol.js, i18n.js, ui/markdown.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const { MODES } = root.Protocol;
  const I18n = globalScope.TabAgentI18n;
  const { escapeHtml, renderMarkdown } = root.UiMarkdown;

  function createMessagesController(handlers) {
    const titleEl = document.getElementById('topbar-conv-title');
    const modePillEl = document.getElementById('topbar-mode-pill');
    const modelBtnEl = document.getElementById('topbar-model-btn');
    const runStatusEl = document.getElementById('run-status');
    const streamEl = document.getElementById('chat-messages');

    const expandedSteps = new Set();

    modelBtnEl.addEventListener('click', () => handlers.onOpenSettings());

    streamEl.addEventListener('click', (e) => {
      const chip = e.target.closest('.prompt-chip');
      if (chip) {
        const prompt = chip.getAttribute('data-prompt') || '';
        if (prompt) handlers.onPickWelcomePrompt(prompt);
        return;
      }

      const copyBtn = e.target.closest('.btn-copy-code');
      if (copyBtn) {
        handleCopyCode(copyBtn);
        return;
      }

      const stepHead = e.target.closest('.step-head');
      if (stepHead) {
        const card = stepHead.closest('.step-card');
        const key = card && card.getAttribute('data-step-key');
        const detail = card && card.querySelector('.step-detail');
        if (card && detail) {
          const nextHidden = !detail.hidden;
          detail.hidden = nextHidden;
          card.classList.toggle('expanded', !nextHidden);
          if (key) {
            if (nextHidden) expandedSteps.delete(key);
            else expandedSteps.add(key);
          }
        }
      }
    });

    function handleCopyCode(btn) {
      const codeEl = btn.closest('.code-block') && btn.closest('.code-block').querySelector('pre code');
      if (!codeEl) return;
      const text = codeEl.textContent || '';
      const orig = btn.textContent;
      const doneText = btn.getAttribute('data-copied-label') || 'Copied';

      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(() => {
          btn.textContent = doneText;
          setTimeout(() => { btn.textContent = orig; }, 1400);
        }).catch((err) => {
          console.warn('[TabAgent-Lite ui] Clipboard write failed:', err.message);
        });
      }
    }

    function formatRunStatus(running, lang) {
      if (!running) return { text: I18n.t(lang, 'status_ready'), busy: false };
      if (running.phase === 'connecting') {
        return { text: I18n.t(lang, 'status_connecting'), busy: true };
      }
      if (running.phase === 'thinking') {
        const text = running.maxSteps
          ? I18n.t(lang, 'status_thinking_limited', { step: running.step || 1, maxSteps: running.maxSteps })
          : I18n.t(lang, 'status_thinking_unlimited', { step: running.step || 1 });
        return { text, busy: true };
      }
      if (running.phase === 'executing_tool') {
        return { text: I18n.t(lang, 'status_executing_tool', { tool: running.detail || '' }), busy: true };
      }
      return { text: I18n.t(lang, 'status_running'), busy: true };
    }

    function renderTopbar(state, activeConv) {
      const lang = state.lang;
      const mode = activeConv ? activeConv.mode : state.currentMode;

      titleEl.textContent = (activeConv && activeConv.title) || I18n.t(lang, 'conv_untitled');
      modePillEl.textContent = I18n.t(lang, mode === MODES.CHAT ? 'mode_chat_badge' : 'mode_control_badge');
      modePillEl.className = `topbar-mode-pill ${mode === MODES.CHAT ? 'mode-chat' : 'mode-control'}`;

      const modelName = state.config && state.config.model;
      modelBtnEl.textContent = modelName || I18n.t(lang, 'topbar_model_unset');
      modelBtnEl.classList.toggle('unset', !modelName);
      modelBtnEl.title = I18n.t(lang, 'topbar_model_title');

      const isActiveRun = state.running && activeConv && state.running.conversationId === activeConv.id;
      const status = formatRunStatus(isActiveRun ? state.running : null, lang);
      runStatusEl.textContent = status.text;
      runStatusEl.className = `status-pill ${status.busy ? 'status-busy' : 'status-idle'}`;
    }

    function renderWelcome(mode, lang) {
      const isChat = mode === MODES.CHAT;
      const prefix = isChat ? 'chip_chat' : 'chip_ctrl';
      const chips = [1, 2, 3].map((i) => ({
        label: I18n.t(lang, `${prefix}_${i}_label`),
        prompt: I18n.t(lang, `${prefix}_${i}_prompt`),
      }));

      streamEl.innerHTML = [
        '<div class="welcome-box">',
        '  <div class="welcome-head">',
        '    <img src="icons/icon128.png" alt="TabAgent-Lite" class="welcome-logo">',
        `    <div class="welcome-title-row"><h2>${escapeHtml(I18n.t(lang, 'welcome_title'))}</h2>`,
        `    <span class="version-pill">${escapeHtml(I18n.t(lang, 'welcome_version'))}</span></div>`,
        '  </div>',
        `  <p class="welcome-desc">${escapeHtml(I18n.t(lang, isChat ? 'welcome_desc_chat' : 'welcome_desc_control'))}</p>`,
        '  <div class="prompt-chips">',
        ...chips.map((c) => `    <button type="button" class="prompt-chip" data-prompt="${escapeHtml(c.prompt)}">${escapeHtml(c.label)}</button>`),
        '  </div>',
        '</div>',
      ].join('\n');
    }

    function buildStepCard(step, msgId, lang) {
      const key = `${msgId}:${step.toolCallId || step.step}`;
      const isExpanded = expandedSteps.has(key);
      const isRunning = step.status === 'running';
      const isOk = !isRunning && Boolean(step.ok);

      const card = document.createElement('div');
      card.className = `step-card${isRunning ? ' step-running' : (isOk ? ' step-ok' : ' step-err')}${isExpanded ? ' expanded' : ''}`;
      card.setAttribute('data-step-key', key);

      const badgeText = isRunning
        ? I18n.t(lang, 'step_running')
        : (isOk ? I18n.t(lang, 'step_done', { ms: step.durationMs || 0 }) : I18n.t(lang, 'step_failed'));
      const badgeCls = isRunning ? 'step-badge-running' : (isOk ? 'step-badge-ok' : 'step-badge-err');
      const argsPreview = step.args ? JSON.stringify(step.args) : '{}';

      const detailLines = [`# ${I18n.t(lang, 'step_args')}\n${JSON.stringify(step.args || {}, null, 2)}`];
      if (!isRunning) {
        const outHeader = isOk ? I18n.t(lang, 'step_result') : I18n.t(lang, 'step_error');
        detailLines.push(`\n# ${outHeader}\n${JSON.stringify(step.result == null ? {} : step.result, null, 2)}`);
      }

      card.innerHTML = [
        '<div class="step-head">',
        '  <div class="step-title">',
        '    <span class="step-chevron">▸</span>',
        `    <span class="step-tool">${escapeHtml(step.name || 'tool')}</span>`,
        `    <span class="step-args-preview">${escapeHtml(argsPreview)}</span>`,
        '  </div>',
        `  <span class="step-badge ${badgeCls}">${escapeHtml(badgeText)}</span>`,
        '</div>',
        `<pre class="step-detail"${isExpanded ? '' : ' hidden'}>${escapeHtml(detailLines.join('\n'))}</pre>`,
      ].join('');
      return card;
    }

    function buildUserRow(msg) {
      const row = document.createElement('div');
      row.className = 'msg-row user';

      if (Array.isArray(msg.skills) && msg.skills.length > 0) {
        const tags = document.createElement('div');
        tags.className = 'msg-skill-tags';
        for (const name of msg.skills) {
          const pill = document.createElement('span');
          pill.className = 'skill-tag';
          pill.textContent = `@${name}`;
          tags.appendChild(pill);
        }
        row.appendChild(tags);
      }

      const bubble = document.createElement('div');
      bubble.className = 'msg-bubble';
      bubble.textContent = msg.content || '';
      row.appendChild(bubble);
      return row;
    }

    function buildAssistantRow(msg, lang) {
      const row = document.createElement('div');
      row.className = 'msg-row assistant';

      if (Array.isArray(msg.steps) && msg.steps.length > 0) {
        const stepsWrap = document.createElement('div');
        stepsWrap.className = 'steps-container';
        for (const s of msg.steps) {
          stepsWrap.appendChild(buildStepCard(s, msg.id, lang));
        }
        row.appendChild(stepsWrap);
      }

      const bubble = document.createElement('div');
      bubble.className = `msg-bubble${msg.isError ? ' msg-error' : ''}${msg.pending ? ' msg-pending' : ''}`;

      if (msg.pending) {
        const activeStep = Array.isArray(msg.steps) ? msg.steps.find((s) => s.status === 'running') : null;
        bubble.textContent = activeStep
          ? I18n.t(lang, 'bubble_executing', { name: activeStep.name })
          : I18n.t(lang, 'bubble_thinking');
      } else if (msg.isError) {
        bubble.textContent = msg.content || I18n.t(lang, 'msg_unknown_error');
      } else {
        bubble.innerHTML = renderMarkdown(msg.content || I18n.t(lang, 'bubble_done_fallback'), I18n.t(lang, 'btn_copy'));
        const copiedLabel = I18n.t(lang, 'btn_copied');
        bubble.querySelectorAll('.btn-copy-code').forEach((btn) => btn.setAttribute('data-copied-label', copiedLabel));
      }

      row.appendChild(bubble);
      return row;
    }

    function render(state, options) {
      const activeConv = (state.conversations || []).find((c) => c.id === state.activeConversationId) || null;
      renderTopbar(state, activeConv);

      const messages = activeConv && Array.isArray(activeConv.messages) ? activeConv.messages : [];
      if (messages.length === 0) {
        renderWelcome(activeConv ? activeConv.mode : state.currentMode, state.lang);
        return;
      }

      const wasNearBottom = streamEl.scrollHeight - streamEl.scrollTop - streamEl.clientHeight < 90;
      streamEl.innerHTML = '';
      const frag = document.createDocumentFragment();
      for (const msg of messages) {
        frag.appendChild(msg.role === 'user' ? buildUserRow(msg) : buildAssistantRow(msg, state.lang));
      }
      streamEl.appendChild(frag);

      if ((options && options.scrollToBottom) || wasNearBottom) {
        streamEl.scrollTop = streamEl.scrollHeight;
      }
    }

    return { render };
  }

  root.UiMessages = Object.freeze({ create: createMessagesController });
})(typeof self !== 'undefined' ? self : window);
