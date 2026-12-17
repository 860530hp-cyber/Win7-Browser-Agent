/**
 * TabAgent-Lite Skills Management Drawer UI Module (v1.3.0)
 * Pure DOM rendering & events for skill CRUD, enable/disable toggles & JSON import/export.
 * Dependencies: i18n.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const I18n = globalScope.TabAgentI18n;

  function createSkillsDrawerController(handlers) {
    const drawerEl = document.getElementById('skills-drawer');
    const btnClose = document.getElementById('btn-close-skills');
    const btnAdd = document.getElementById('btn-skill-new');
    const btnImport = document.getElementById('btn-skill-import');
    const btnExport = document.getElementById('btn-skill-export');
    const importInputEl = document.getElementById('skill-import-file');
    const feedbackEl = document.getElementById('skills-feedback');

    const formCardEl = document.getElementById('skill-form-card');
    const formTitleEl = document.getElementById('skill-form-title');
    const nameInputEl = document.getElementById('skill-input-name');
    const descInputEl = document.getElementById('skill-input-desc');
    const contentInputEl = document.getElementById('skill-input-content');
    const enabledInputEl = document.getElementById('skill-input-enabled');
    const btnSave = document.getElementById('btn-skill-save');
    const btnCancel = document.getElementById('btn-skill-cancel');
    const listEl = document.getElementById('skills-list');

    let latestLang = 'en';
    let latestSkills = [];
    let editingId = null;
    let feedbackTimer = null;

    function openForm(skill) {
      editingId = skill ? skill.id : null;
      formTitleEl.textContent = I18n.t(latestLang, skill ? 'skill_form_edit' : 'skill_form_new');
      nameInputEl.value = skill ? skill.name : '';
      descInputEl.value = skill ? (skill.description || '') : '';
      contentInputEl.value = skill ? skill.content : '';
      enabledInputEl.checked = skill ? Boolean(skill.enabled) : true;
      formCardEl.hidden = false;
      nameInputEl.focus();
    }

    function closeForm() {
      editingId = null;
      formCardEl.hidden = true;
    }

    function showFeedback(text, ok) {
      if (feedbackTimer) clearTimeout(feedbackTimer);
      feedbackEl.textContent = text;
      feedbackEl.className = `feedback ${ok ? 'ok' : 'err'}`;
      feedbackEl.hidden = false;
      feedbackTimer = setTimeout(() => {
        feedbackEl.hidden = true;
      }, 3200);
    }

    // Event bindings
    btnClose.addEventListener('click', () => handlers.onClose());
    btnAdd.addEventListener('click', () => openForm(null));
    btnCancel.addEventListener('click', closeForm);
    btnExport.addEventListener('click', () => handlers.onExportSkills());
    btnImport.addEventListener('click', () => {
      importInputEl.value = '';
      importInputEl.click();
    });

    importInputEl.addEventListener('change', () => {
      const file = importInputEl.files && importInputEl.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => handlers.onImportSkillsText(String(reader.result || ''));
      reader.onerror = () => showFeedback(I18n.t(latestLang, 'skill_import_invalid', { error: 'File read failed' }), false);
      reader.readAsText(file, 'utf-8');
    });

    btnSave.addEventListener('click', () => {
      handlers.onSaveSkill({
        name: nameInputEl.value,
        description: descInputEl.value,
        content: contentInputEl.value,
        enabled: enabledInputEl.checked,
      }, editingId);
    });

    listEl.addEventListener('click', (e) => {
      const editBtn = e.target.closest('.btn-skill-edit');
      if (editBtn) {
        const id = editBtn.getAttribute('data-skill-id');
        const found = latestSkills.find((s) => s.id === id);
        if (found) openForm(found);
        return;
      }
      const delBtn = e.target.closest('.btn-skill-delete');
      if (delBtn) {
        const id = delBtn.getAttribute('data-skill-id');
        if (id) handlers.onDeleteSkill(id);
      }
    });

    listEl.addEventListener('change', (e) => {
      const toggle = e.target.closest('.skill-toggle-input');
      if (!toggle) return;
      const id = toggle.getAttribute('data-skill-id');
      if (id) handlers.onToggleSkill(id);
    });

    function buildSkillCard(skill, lang) {
      const card = document.createElement('div');
      card.className = `skill-card${skill.enabled ? '' : ' is-disabled'}`;

      const top = document.createElement('div');
      top.className = 'skill-card-head';

      const nameBadge = document.createElement('span');
      nameBadge.className = 'skill-tag';
      nameBadge.textContent = `@${skill.name}`;
      top.appendChild(nameBadge);

      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'switch-label';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'skill-toggle-input';
      checkbox.checked = Boolean(skill.enabled);
      checkbox.setAttribute('data-skill-id', skill.id);
      toggleLabel.appendChild(checkbox);
      const toggleText = document.createElement('span');
      toggleText.textContent = I18n.t(lang, 'field_skill_enabled');
      toggleLabel.appendChild(toggleText);
      top.appendChild(toggleLabel);
      card.appendChild(top);

      if (skill.description) {
        const desc = document.createElement('div');
        desc.className = 'skill-card-desc';
        desc.textContent = skill.description;
        card.appendChild(desc);
      }

      const preview = document.createElement('pre');
      preview.className = 'skill-card-preview';
      preview.textContent = skill.content.length > 160 ? `${skill.content.slice(0, 160)}…` : skill.content;
      card.appendChild(preview);

      const actions = document.createElement('div');
      actions.className = 'skill-card-actions';
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mini btn-skill-edit';
      editBtn.setAttribute('data-skill-id', skill.id);
      editBtn.textContent = I18n.t(lang, 'btn_edit');
      actions.appendChild(editBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini btn-mini-danger btn-skill-delete';
      delBtn.setAttribute('data-skill-id', skill.id);
      delBtn.textContent = I18n.t(lang, 'btn_delete');
      actions.appendChild(delBtn);

      card.appendChild(actions);
      return card;
    }

    function render(state) {
      latestLang = state.lang;
      latestSkills = state.skills || [];
      drawerEl.hidden = state.activeDrawer !== 'skills';

      listEl.innerHTML = '';
      if (latestSkills.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'skills-empty';
        empty.textContent = I18n.t(latestLang, 'skills_empty');
        listEl.appendChild(empty);
        return;
      }

      const frag = document.createDocumentFragment();
      for (const skill of latestSkills) {
        frag.appendChild(buildSkillCard(skill, latestLang));
      }
      listEl.appendChild(frag);
    }

    return { render, closeForm, showFeedback };
  }

  root.UiSkillsDrawer = Object.freeze({ create: createSkillsDrawerController });
})(typeof self !== 'undefined' ? self : window);
