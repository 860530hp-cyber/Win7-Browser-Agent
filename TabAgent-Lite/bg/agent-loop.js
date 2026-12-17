/**
 * TabAgent-Lite Agent Execution Loop Layer (v1.3.0)
 * Responsibilities:
 * - Execute Pure Chat mode (no tools, no content.js, no tab reads)
 * - Execute Control mode ReAct loop with auto tab matching, skills & context folding
 * - Manage run lifecycle and AbortController cancellation
 * Dependencies: protocol.js, i18n.js, storage.js, bg/llm.js, bg/prompts.js, bg/tabs-router.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const { MODES, MSG, normalizeMode, parseMaxStepsSetting } = root.Protocol;
  const I18n = globalScope.TabAgentI18n;
  const Storage = root.Storage;
  const BgLlm = root.BgLlm;
  const BgPrompts = root.BgPrompts;
  const BgTabs = root.BgTabs;

  const activeRuns = new Map(); // runId -> AbortController

  function safePost(port, payload) {
    try {
      port.postMessage(payload);
    } catch (err) {
      console.warn('[TabAgent-Lite agent] Port postMessage failed:', err.message);
    }
  }

  function truncateToolOutput(obj, maxChars = 18000) {
    const str = JSON.stringify(obj);
    if (str.length <= maxChars) return str;
    if (obj && typeof obj === 'object' && typeof obj.tree === 'string') {
      const copy = {
        ...obj,
        tree: `${obj.tree.slice(0, 12000)}\n...(truncated)`,
        pageText: String(obj.pageText || '').slice(0, 2000),
      };
      return JSON.stringify(copy).slice(0, maxChars);
    }
    return `${str.slice(0, maxChars)}...(truncated)`;
  }

  function trimOldToolOutputsIfNeeded(messages, lang, maxTotalChars = 120000) {
    let total = 0;
    for (const m of messages) {
      total += typeof m.content === 'string' ? m.content.length : 0;
    }
    if (total <= maxTotalChars) return;

    const protectTailFrom = Math.max(2, messages.length - 8);
    for (let i = 1; i < protectTailFrom && total > maxTotalChars; i++) {
      const msg = messages[i];
      if (msg.role === 'tool' && typeof msg.content === 'string' && msg.content.length > 600) {
        const compact = JSON.stringify({
          ok: true,
          tool: msg.name,
          note: I18n.t(lang, 'bg_snapshot_folded'),
        });
        total -= msg.content.length - compact.length;
        msg.content = compact;
      }
    }
  }

  function extractToolCalls(assistantMsg, round) {
    if (Array.isArray(assistantMsg.tool_calls) && assistantMsg.tool_calls.length > 0) {
      return assistantMsg.tool_calls;
    }
    if (assistantMsg.function_call) {
      return [{ id: `legacy_call_${round}`, type: 'function', function: assistantMsg.function_call }];
    }
    return [];
  }

  function parseToolArguments(tc, lang) {
    try {
      const rawArgs = tc.function && typeof tc.function.arguments === 'string'
        ? tc.function.arguments.trim()
        : '';
      return { args: rawArgs ? JSON.parse(rawArgs) : {}, parseError: null };
    } catch (err) {
      return { args: {}, parseError: I18n.t(lang, 'bg_bad_tool_args', { error: err.message }) };
    }
  }

  async function executeSingleToolCall({ tc, round, stepNum, maxStepsDisplay, runId, context, enabledSkills, port }) {
    const lang = context.lang;
    const fnName = tc.function && tc.function.name;
    const callId = tc.id || `call_${stepNum}`;
    const { args, parseError } = parseToolArguments(tc, lang);

    safePost(port, { type: MSG.RUN_STATUS, runId, phase: 'executing_tool', step: round, maxSteps: maxStepsDisplay, detail: fnName });
    safePost(port, { type: MSG.TOOL_CALL_START, runId, step: stepNum, toolCallId: callId, name: fnName, args });

    const startedAt = Date.now();
    let result;
    if (parseError) {
      result = { ok: false, error: parseError };
    } else {
      try {
        result = fnName === 'read_skill'
          ? BgPrompts.executeReadSkill(args.name, enabledSkills, lang)
          : await BgTabs.executeBrowserTool(fnName, args, context);
      } catch (err) {
        result = { ok: false, error: err && err.message ? err.message : String(err) };
      }
    }

    const durationMs = Date.now() - startedAt;
    const ok = Boolean(result && result.ok !== false);
    const stepRecord = { step: stepNum, toolCallId: callId, name: fnName, args, ok, result, durationMs };

    safePost(port, { type: MSG.TOOL_CALL_RESULT, runId, ...stepRecord });
    return {
      stepRecord,
      toolMessage: { role: 'tool', tool_call_id: callId, name: fnName, content: truncateToolOutput(result) },
    };
  }

  async function runChatMode({ runId, cfg, lang, prompt, history, explicitSkills, signal, port }) {
    safePost(port, { type: MSG.RUN_STATUS, runId, phase: 'thinking', step: 1, maxSteps: null });
    const messages = BgPrompts.buildTurnMessages({
      mode: MODES.CHAT,
      lang,
      prompt,
      history,
      explicitSkills,
      enabledSkills: [],
      openTabsInfo: null,
    });

    const assistantMsg = await BgLlm.callChatCompletion({
      apiUrl: cfg.apiUrl,
      apiKey: cfg.apiKey,
      model: cfg.model,
      messages,
      tools: null,
      signal,
      lang,
    });

    safePost(port, {
      type: MSG.RUN_COMPLETE,
      runId,
      content: assistantMsg.content || I18n.t(lang, 'bg_done_fallback'),
      steps: [],
    });
  }

  async function runControlMode({ runId, cfg, lang, prompt, history, explicitSkills, enabledSkills, senderWindowId, signal, port }) {
    const parsedSteps = parseMaxStepsSetting(cfg.maxSteps);
    const maxSteps = parsedSteps.effective;
    const maxStepsDisplay = Number.isFinite(maxSteps) ? maxSteps : null;

    const openTabsInfo = await BgTabs.collectOpenTabsContext(senderWindowId);
    const context = { targetTabId: openTabsInfo.defaultTabId, senderWindowId, lang };

    const loopMessages = BgPrompts.buildTurnMessages({
      mode: MODES.CONTROL,
      lang,
      prompt,
      history,
      openTabsInfo,
      explicitSkills,
      enabledSkills,
    });

    const executedSteps = [];
    let toolStepCounter = 0;

    for (let round = 1; round <= maxSteps; round++) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      safePost(port, { type: MSG.RUN_STATUS, runId, phase: 'thinking', step: round, maxSteps: maxStepsDisplay });
      trimOldToolOutputsIfNeeded(loopMessages, lang);

      const assistantMsg = await BgLlm.callChatCompletion({
        apiUrl: cfg.apiUrl,
        apiKey: cfg.apiKey,
        model: cfg.model,
        messages: loopMessages,
        tools: BgPrompts.CONTROL_TOOLS,
        signal,
        lang,
      });

      const toolCalls = extractToolCalls(assistantMsg, round);
      if (toolCalls.length === 0) {
        safePost(port, {
          type: MSG.RUN_COMPLETE,
          runId,
          content: assistantMsg.content || I18n.t(lang, 'bg_done_fallback'),
          steps: executedSteps,
        });
        return;
      }

      loopMessages.push({ role: 'assistant', content: assistantMsg.content == null ? null : assistantMsg.content, tool_calls: toolCalls });

      for (const tc of toolCalls) {
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
        const stepNum = ++toolStepCounter;
        const { stepRecord, toolMessage } = await executeSingleToolCall({
          tc, round, stepNum, maxStepsDisplay, runId, context, enabledSkills, port,
        });
        executedSteps.push(stepRecord);
        loopMessages.push(toolMessage);
      }
    }

    safePost(port, {
      type: MSG.RUN_COMPLETE,
      runId,
      content: I18n.t(lang, 'bg_max_steps_reached', { maxSteps }),
      steps: executedSteps,
    });
  }

  async function startRun({ runId, mode, prompt, history, attachedSkills, lang: reqLang, senderWindowId, port }) {
    const controller = new AbortController();
    activeRuns.set(runId, controller);

    const lang = reqLang === 'zh' || reqLang === 'en'
      ? reqLang
      : I18n.resolveLanguage(await Storage.getLanguagePref());

    try {
      const [cfg, allSkills] = await Promise.all([Storage.getConfig(), Storage.getSkills()]);
      if (!cfg.apiUrl || !cfg.model) {
        throw new Error(I18n.t(lang, 'bg_missing_config'));
      }

      const enabledSkills = allSkills.filter((s) => s.enabled);
      const explicitSkills = BgPrompts.resolveExplicitSkills(prompt, attachedSkills, enabledSkills);
      const runMode = normalizeMode(mode);

      if (runMode === MODES.CHAT) {
        await runChatMode({ runId, cfg, lang, prompt, history, explicitSkills, signal: controller.signal, port });
      } else {
        await runControlMode({ runId, cfg, lang, prompt, history, explicitSkills, enabledSkills, senderWindowId, signal: controller.signal, port });
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        safePost(port, { type: MSG.RUN_ABORTED, runId });
      } else {
        safePost(port, {
          type: MSG.RUN_ERROR,
          runId,
          error: err && err.message ? err.message : String(err),
        });
      }
    } finally {
      activeRuns.delete(runId);
    }
  }

  function stopRun(runId) {
    const ctrl = activeRuns.get(runId);
    if (ctrl) ctrl.abort();
  }

  root.BgAgent = Object.freeze({
    startRun,
    stopRun,
  });
})(typeof self !== 'undefined' ? self : window);
