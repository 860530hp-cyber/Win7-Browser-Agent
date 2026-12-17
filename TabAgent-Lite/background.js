/**
 * TabAgent-Lite MV3 Service Worker Entry (v1.3.0)
 * Loads modular layers in acyclic dependency order and dispatches Port / Runtime messages.
 * Compatibility: Windows 7 Chrome 109 MV3 (no chrome.sidePanel / chrome.runtime.getContexts)
 */
importScripts(
  'protocol.js',
  'i18n.js',
  'storage.js',
  'bg/llm.js',
  'bg/prompts.js',
  'bg/tabs-router.js',
  'bg/agent-loop.js'
);

(function () {
  'use strict';

  const CONTENT_SCRIPT_VERSION = '1.3.0';
  const { PORT_NAME, MSG } = self.TabAgent.Protocol;
  const BgLlm = self.TabAgent.BgLlm;
  const BgTabs = self.TabAgent.BgTabs;
  const BgAgent = self.TabAgent.BgAgent;

  BgTabs.registerTabListeners();

  function safePost(port, payload) {
    try {
      port.postMessage(payload);
    } catch (err) {
      console.warn('[TabAgent-Lite bg] Port postMessage failed:', err.message);
    }
  }

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== PORT_NAME) return;
    const senderWindowId = port.sender && port.sender.tab ? port.sender.tab.windowId : null;

    port.onMessage.addListener((msg) => {
      if (!msg || !msg.type) return;
      if (msg.type === MSG.PING) {
        safePost(port, { type: MSG.PONG });
        return;
      }
      if (msg.type === MSG.RUN_AGENT) {
        void BgAgent.startRun({
          runId: msg.runId,
          mode: msg.mode,
          prompt: msg.prompt,
          history: msg.history,
          attachedSkills: msg.attachedSkills,
          lang: msg.lang,
          senderWindowId,
          port,
        });
        return;
      }
      if (msg.type === MSG.STOP_RUN && msg.runId) {
        BgAgent.stopRun(msg.runId);
      }
    });
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return false;

    if (message.type === MSG.FETCH_MODELS) {
      BgLlm.fetchModelList({
        apiUrl: message.apiUrl,
        apiKey: message.apiKey || '',
        lang: message.lang,
      })
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: err && err.message ? err.message : String(err) }));
      return true;
    }

    return false;
  });
})();
