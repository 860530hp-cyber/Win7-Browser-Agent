(function () {
  'use strict';

  const I18n = self.TabAgentI18n;
  const CONFIG_KEY = 'tabagent_config';
  const TARGET_TAB_KEY = 'tabagent_target_tab_id';

  const configStatusEl = document.getElementById('config-status');
  const currentTabTitleEl = document.getElementById('current-tab-title');
  const btnOpenChat = document.getElementById('btn-open-chat');
  const btnOpenSettings = document.getElementById('btn-open-settings');

  let activeWebTabId = null;
  let currentLang = I18n.detectBrowserLanguage();

  function isControllableUrl(url) {
    return typeof url === 'string' && /^(https?|file):/i.test(url);
  }

  function applyPopupLanguage(lang) {
    currentLang = lang === 'zh' ? 'zh' : 'en';
    document.documentElement.lang = currentLang === 'zh' ? 'zh-CN' : 'en';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = I18n.t(currentLang, key);
    });
  }

  async function init() {
    applyPopupLanguage(currentLang);
    try {
      const [langInfo, configResult, tabs] = await Promise.all([
        I18n.loadLanguagePreference(),
        chrome.storage.local.get([CONFIG_KEY]),
        chrome.tabs.query({ active: true, currentWindow: true }),
      ]);

      applyPopupLanguage(langInfo.lang);

      const cfg = configResult[CONFIG_KEY] || {};
      if (cfg.apiUrl && cfg.model) {
        configStatusEl.textContent = cfg.model;
        configStatusEl.className = 'badge badge-ok';
      } else {
        configStatusEl.textContent = I18n.t(currentLang, 'popup_not_configured');
        configStatusEl.className = 'badge badge-warn';
      }

      const activeTab = tabs && tabs[0];
      if (activeTab && isControllableUrl(activeTab.url)) {
        activeWebTabId = activeTab.id;
        currentTabTitleEl.textContent = activeTab.title || activeTab.url;
        currentTabTitleEl.title = activeTab.url;
      } else {
        currentTabTitleEl.textContent = activeTab
          ? I18n.t(currentLang, 'popup_restricted_tab')
          : I18n.t(currentLang, 'popup_no_tab');
        currentTabTitleEl.title = activeTab ? (activeTab.url || '') : '';
      }
    } catch (err) {
      currentTabTitleEl.textContent = I18n.t(currentLang, 'popup_read_failed');
      console.error('[TabAgent-Lite popup]', err);
    }
  }

  async function openWorkbench(focusSettings) {
    if (activeWebTabId != null) {
      await chrome.storage.local.set({ [TARGET_TAB_KEY]: activeWebTabId });
      await chrome.runtime.sendMessage({ type: 'SET_TARGET_TAB', tabId: activeWebTabId }).catch(() => {});
    }

    const baseChatUrl = chrome.runtime.getURL('chat.html');
    const targetUrl = focusSettings ? `${baseChatUrl}?view=settings` : baseChatUrl;

    const allTabs = await chrome.tabs.query({});
    const existing = allTabs.find((t) => typeof t.url === 'string' && t.url.startsWith(baseChatUrl));

    if (existing) {
      await chrome.windows.update(existing.windowId, { focused: true }).catch(() => {});
      await chrome.tabs.update(existing.id, { active: true });
      await chrome.runtime.sendMessage({
        type: 'WORKBENCH_ACTIVATE',
        focusSettings: Boolean(focusSettings),
        targetTabId: activeWebTabId,
      }).catch(() => {});
    } else {
      await chrome.tabs.create({ url: targetUrl, active: true });
    }

    window.close();
  }

  btnOpenChat.addEventListener('click', () => {
    void openWorkbench(false);
  });

  btnOpenSettings.addEventListener('click', () => {
    void openWorkbench(true);
  });

  void init();
})();
