/**
 * TabAgent-Lite Composer & @Skill Autocomplete UI Module (v1.3.0)
 * Pure DOM view for floating prompt composer, Chat/Control mode switch & @skill popup.
 * Dependencies: protocol.js, i18n.js, skills.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const { MODES } = root.Protocol;
  const I18n = globalScope.TabAgentI18n;
  const Skills = root.Skills;

  function createComposerController(handlers) {
    const formEl = document.getElementById('chat-form');
    const inputEl = document.getElementById('chat-input');
    const btnModeChat = document.getElementById('btn-mode-chat');
    const btnModeControl = document.getElementById('btn-mode-control');
    const btnInsertAt = document.getElementById('btn-insert-at');
    const btnSend = document.getElementById('btn-send');
    const btnStop = document.getElementById('btn-stop');
    const mountedStripEl = document.getElementById('composer-mounted-skills');
    const popupEl = document.getElementById('at-skill-popup');
    const popupListEl = document.getElementById('at-skill-list');

    let latestSkills = [];
    let latestLang = 'en';
    let isRunning = false;
    let atMatch = null;
    let candidates = [];
    let selectedIndex = 0;

    function autoResize() {
      inputEl.style.height = 'auto';
      inputEl.style.height = `${Math.min(inputEl.scrollHeight, 168)}px`;
    }

    function hidePopup() {
      atMatch = null;
      candidates = [];
      selectedIndex = 0;
      popupEl.hidden = true;
    }

    function renderMountedStrip() {
      const mentions = Skills.extractSkillMentions(inputEl.value, latestSkills);
      if (mentions.length === 0) {
        mountedStripEl.hidden = true;
        mountedStripEl.innerHTML = '';
        return;
      }
      mountedStripEl.hidden = false;
      mountedStripEl.innerHTML = '';
      const label = document.createElement('span');
      label.className = 'mounted-label';
      label.textContent = I18n.t(latestLang, 'mounted_skills_label');
      mountedStripEl.appendChild(label);

      for (const s of mentions) {
        const pill = document.createElement('span');
        pill.className = 'skill-tag';
        pill.textContent = `@${s.name}`;
        mountedStripEl.appendChild(pill);
      }
    }

    function renderPopup() {
      if (!atMatch) {
        popupEl.hidden = true;
        return;
      }
      popupListEl.innerHTML = '';
      if (candidates.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'at-empty';
        empty.textContent = I18n.t(latestLang, 'at_popup_empty');
        popupListEl.appendChild(empty);
        popupEl.hidden = false;
        return;
      }

      selectedIndex = Math.min(Math.max(selectedIndex, 0), candidates.length - 1);
      candidates.forEach((skill, idx) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `at-item${idx === selectedIndex ? ' selected' : ''}`;
        item.setAttribute('data-idx', String(idx));

        const name = document.createElement('span');
        name.className = 'at-item-name';
        name.textContent = `@${skill.name}`;
        item.appendChild(name);

        if (skill.description) {
          const desc = document.createElement('span');
          desc.className = 'at-item-desc';
          desc.textContent = skill.description;
          item.appendChild(desc);
        }
        popupListEl.appendChild(item);
      });
      popupEl.hidden = false;

      const activeBtn = popupListEl.querySelector('.at-item.selected');
      if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
        activeBtn.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      }
    }

    function refreshAtMenu() {
      const cursor = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl.value.length;
      const found = Skills.findActiveAtQuery(inputEl.value, cursor);
      if (!found) {
        hidePopup();
        return;
      }
      atMatch = found;
      candidates = Skills.filterSkillCandidates(latestSkills, found.query);
      selectedIndex = 0;
      renderPopup();
    }

    function selectCandidate(index) {
      const chosen = candidates[index];
      if (!chosen || !atMatch) return;
      const { nextText, nextCursor } = Skills.applySkillCompletion(inputEl.value, atMatch, chosen.name);
      inputEl.value = nextText;
      inputEl.focus();
      inputEl.setSelectionRange(nextCursor, nextCursor);
      autoResize();
      hidePopup();
      renderMountedStrip();
    }

    function triggerSubmit() {
      if (isRunning) return;
      const text = inputEl.value.trim();
      if (!text) return;
      const mentions = Skills.extractSkillMentions(text, latestSkills);
      handlers.onSubmit(text, mentions.map((s) => s.name));
    }

    // Event bindings
    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      triggerSubmit();
    });

    inputEl.addEventListener('input', () => {
      autoResize();
      refreshAtMenu();
      renderMountedStrip();
    });

    inputEl.addEventListener('click', refreshAtMenu);
    inputEl.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
        refreshAtMenu();
      }
    });

    inputEl.addEventListener('keydown', (e) => {
      if (!popupEl.hidden && candidates.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          selectedIndex = (selectedIndex + 1) % candidates.length;
          renderPopup();
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          selectedIndex = (selectedIndex - 1 + candidates.length) % candidates.length;
          renderPopup();
          return;
        }
        if ((e.key === 'Enter' || e.key === 'Tab') && !e.isComposing) {
          e.preventDefault();
          selectCandidate(selectedIndex);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          hidePopup();
          return;
        }
      } else if (!popupEl.hidden && e.key === 'Escape') {
        e.preventDefault();
        hidePopup();
        return;
      }

      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        triggerSubmit();
      }
    });

    popupListEl.addEventListener('mousedown', (e) => {
      const item = e.target.closest('.at-item');
      if (!item) return;
      e.preventDefault();
      selectCandidate(Number(item.getAttribute('data-idx')));
    });

    document.addEventListener('click', (e) => {
      if (!popupEl.hidden && !popupEl.contains(e.target) && e.target !== inputEl && e.target !== btnInsertAt) {
        hidePopup();
      }
    });

    btnInsertAt.addEventListener('click', () => {
      const pos = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl.value.length;
      const before = inputEl.value.slice(0, pos);
      const after = inputEl.value.slice(pos);
      const needsSpace = before.length > 0 && !/\s$/.test(before);
      const insert = needsSpace ? ' @' : '@';
      inputEl.value = `${before}${insert}${after}`;
      const nextPos = pos + insert.length;
      inputEl.focus();
      inputEl.setSelectionRange(nextPos, nextPos);
      autoResize();
      refreshAtMenu();
    });

    btnModeChat.addEventListener('click', () => handlers.onChangeMode(MODES.CHAT));
    btnModeControl.addEventListener('click', () => handlers.onChangeMode(MODES.CONTROL));
    btnStop.addEventListener('click', () => handlers.onStop());

    function render(state) {
      latestSkills = state.skills || [];
      latestLang = state.lang;
      isRunning = Boolean(state.running);

      const mode = state.currentMode;
      btnModeChat.classList.toggle('active', mode === MODES.CHAT);
      btnModeControl.classList.toggle('active', mode === MODES.CONTROL);
      btnModeChat.disabled = isRunning;
      btnModeControl.disabled = isRunning;
      btnModeChat.title = I18n.t(latestLang, 'mode_chat_title');
      btnModeControl.title = I18n.t(latestLang, 'mode_control_title');

      inputEl.placeholder = I18n.t(
        latestLang,
        mode === MODES.CHAT ? 'composer_placeholder_chat' : 'composer_placeholder_control'
      );
      btnSend.disabled = isRunning;
      btnSend.hidden = isRunning;
      btnStop.hidden = !isRunning;

      renderMountedStrip();
    }

    function setInputValue(text) {
      inputEl.value = String(text || '');
      autoResize();
      hidePopup();
      renderMountedStrip();
      inputEl.focus();
    }

    function clearInput() {
      inputEl.value = '';
      autoResize();
      hidePopup();
      renderMountedStrip();
    }

    return { render, setInputValue, clearInput };
  }

  root.UiComposer = Object.freeze({ create: createComposerController });
})(typeof self !== 'undefined' ? self : window);
