(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const clone = (value) => JSON.parse(JSON.stringify(value));

  const ui = {
    appShell: $('.app-shell'),
    topbar: $('#topbar'),
    connectionSelect: $('#connectionSelect'),
    manageConnectionsBtn: $('#manageConnectionsBtn'),
    repoCaption: $('#repoCaption'),
    appList: $('#appList'),
    appListPanel: $('#appListPanel'),
    toggleAppListBtn: $('#toggleAppListBtn'),
    appCount: $('#appCount'),
    subjectSelect: $('#subjectSelect'),
    openAgreementsBtn: $('#openAgreementsBtn'),
    manageSubjectsBtn: $('#manageSubjectsBtn'),
    refreshAppsBtn: $('#refreshAppsBtn'),
    createAppBtn: $('#createAppBtn'),
    welcomeCreateBtn: $('#welcomeCreateBtn'),
    welcomeState: $('#welcomeState'),
    editor: $('#editor'),
    backToAppsBtn: $('#backToAppsBtn'),
    editorFooter: $('#editorFooter'),
    toggleEditorFooterBtn: $('#toggleEditorFooterBtn'),
    editorSections: $('.editor-sections'),
    formGrid: $('.form-grid'),
    editorTitle: $('#editorTitle'),
    editorMetaText: $('#editorMetaText'),
    versionStatusBadge: $('#versionStatusBadge'),
    saveState: $('#saveState'),
    deleteAppBtn: $('#deleteAppBtn'),
    saveAppBottomBtn: $('#saveAppBottomBtn'),
    appDisplayName: $('#appDisplayName'),
    appPackageName: $('#appPackageName'),
    appStoreId: $('#appStoreId'),
    fetchStoreInfoBtn: $('#fetchStoreInfoBtn'),
    copyStoreLinkBtn: $('#copyStoreLinkBtn'),
    appSubjectSelect: $('#appSubjectSelect'),
    appAdToggle: $('#appAdToggle'),
    appOnToggle: $('#appOnToggle'),
    appVersion: $('#appVersion'),
    updateVersionBtn: $('#updateVersionBtn'),
    versionManager: $('#versionManager'),
    versionStatusHint: $('#versionStatusHint'),
    syncVersionsBtn: $('#syncVersionsBtn'),
    versionList: $('#versionList'),
    createVersionBtn: $('#createVersionBtn'),
    revenueUrl: $('#revenueUrl'),
    revenueKey: $('#revenueKey'),
    revenueOffername: $('#revenueOffername'),
    revenuePayname: $('#revenuePayname'),
    payList: $('#payList'),
    payEmpty: $('#payEmpty'),
    payCountBadge: $('#payCountBadge'),
    switchList: $('#switchList'),
    switchEmpty: $('#switchEmpty'),
    otherList: $('#otherList'),
    otherEmpty: $('#otherEmpty'),
    connectionModal: $('#connectionModal'),
    connectionModalTitle: $('#connectionModalTitle'),
    connectionForm: $('#connectionForm'),
    connectionId: $('#connectionId'),
    connectionName: $('#connectionName'),
    connectionToken: $('#connectionToken'),
    connectionRepo: $('#connectionRepo'),
    connectionError: $('#connectionError'),
    deleteConnectionBtn: $('#deleteConnectionBtn'),
    newConnectionBtn: $('#newConnectionBtn'),
    importConnectionsBtn: $('#importConnectionsBtn'),
    exportConnectionsBtn: $('#exportConnectionsBtn'),
    localPath: $('#localPath'),
    createAppModal: $('#createAppModal'),
    createAppForm: $('#createAppForm'),
    newAppName: $('#newAppName'),
    newAppPackage: $('#newAppPackage'),
    newAppStoreId: $('#newAppStoreId'),
    newAppFileName: $('#newAppFileName'),
    createAppError: $('#createAppError'),
    subjectModal: $('#subjectModal'),
    subjectModalTitle: $('#subjectModalTitle'),
    subjectForm: $('#subjectForm'),
    subjectId: $('#subjectId'),
    subjectName: $('#subjectName'),
    subjectError: $('#subjectError'),
    generateDefaultAgreementsBtn: $('#generateDefaultAgreementsBtn'),
    syncSubjectBtn: $('#syncSubjectBtn'),
    newSubjectBtn: $('#newSubjectBtn'),
    agreementUrlModal: $('#agreementUrlModal'),
    agreementUrlForm: $('#agreementUrlForm'),
    agreementUrlTitle: $('#agreementUrlTitle'),
    agreementUrlInput: $('#agreementUrlInput'),
    agreementUrlError: $('#agreementUrlError'),
    agreementEditorModal: $('#agreementEditorModal'),
    agreementEditorForm: $('#agreementEditorForm'),
    agreementEditorTitle: $('#agreementEditorTitle'),
    agreementEditorUrl: $('#agreementEditorUrl'),
    agreementEditorFrame: $('#agreementEditorFrame'),
    agreementEditorLoading: $('#agreementEditorLoading'),
    agreementEditorSave: $('#agreementEditorSave'),
    agreementPreviewFrame: $('#agreementPreviewFrame'),
    agreementEditorToolbar: $('#agreementEditorToolbar'),
    agreementEditorError: $('#agreementEditorError'),
    createVersionModal: $('#createVersionModal'),
    createVersionForm: $('#createVersionForm'),
    newVersionNumber: $('#newVersionNumber'),
    createVersionError: $('#createVersionError'),
    addPayBtn: $('#addPayBtn'),
    addSwitchBtn: $('#addSwitchBtn'),
    addOtherBtn: $('#addOtherBtn'),
    enableAllSwitchBtn: $('#enableAllSwitchBtn'),
    disableAllSwitchBtn: $('#disableAllSwitchBtn'),
    payEditModal: $('#payEditModal'),
    payEditForm: $('#payEditForm'),
    payEditIndex: $('#payEditIndex'),
    payEditName: $('#payEditName'),
    payEditPayid: $('#payEditPayid'),
    payEditTag: $('#payEditTag'),
    payEditPrice: $('#payEditPrice'),
    payEditOldprice: $('#payEditOldprice'),
    payEditPlanIndex: $('#payEditPlanIndex'),
    payEditShowToggle: $('#payEditShowToggle'),
    payEditDefaultToggle: $('#payEditDefaultToggle'),
    payEditViptype: $('#payEditViptype'),
    payEditTip: $('#payEditTip'),
    payEditTip2: $('#payEditTip2'),
    payEditError: $('#payEditError'),
    rawConfig: $('#rawConfig'),
    rawConfigHint: $('.raw-hint'),
    clearRawConfigBtn: $('#clearRawConfigBtn'),
    applyRawConfigBtn: $('#applyRawConfigBtn'),
    previewBtn: $('#previewBtn'),
    testRequestBtn: $('#testRequestBtn'),
    testRequestPath: $('#testRequestPath'),
    requestPath: $('#requestPath'),
    toggleRequestPathBtn: $('#toggleRequestPathBtn'),
    copyConnectionKeyBtn: $('#copyConnectionKeyBtn'),
    previewModal: $('#previewModal'),
    previewContent: $('#previewContent'),
    copyPreviewContentBtn: $('#copyPreviewContentBtn'),
    loadingOverlay: $('#loadingOverlay'),
    loadingText: $('#loadingText'),
    toast: $('#toast')
  };

  const agreementEditor = new window.AgreementEditor(ui.agreementEditorFrame);
  const agreementPreview = new window.AgreementEditor(ui.agreementPreviewFrame);
  let agreementEditorSequence = 0;
  let agreementPreviewSequence = 0;

  const state = {
    connections: [],
    activeConnectionId: null,
    apps: [],
    subjects: [],
    activeSubjectId: null,
    selectedPath: null,
    current: null,
    currentMetadata: null,
    currentSha: null,
    saving: false,
    loadingCount: 0,
    toastTimer: null,
    loadAppSequence: 0,
    validationAttempted: false
    ,currentVersion: null,
    commonFilePath: null
  };

  const ALL_SUBJECTS = '__all__';
  const UNASSIGNED_SUBJECT = '__unassigned__';
  const AGREEMENT_FIELDS = [
    ['userAgreement', '用户协议'],
    ['technicalSupport', '技术支持'],
    ['privacyPolicy', '隐私政策'],
    ['membershipAgreement', '会员协议']
  ];
  const DEFAULT_AGREEMENT_PATHS = {
    userAgreement: 'user-agreement.html',
    technicalSupport: 'technical-support.html',
    privacyPolicy: 'privacy-policy.html',
    membershipAgreement: 'membership-agreement.html'
  };
  let agreementDraft = {};
  let editingAgreementKey = null;
  let editingAgreementUrlKey = null;

  const emptyDocument = () => ({
    app: { ad: 1, on: 1, version: '1.0.0' },
    switch: [],
    other: [],
    taku: { appid: '', appkey: '', banner: '', insert: '', open: '', reward: '' },
    paylist: [],
    revenue: { url: 'https://api.rc-backup.com/', key: '', offername: 'offer', payname: 'pay' }
  });

  function activeConnection() {
    return state.connections.find((connection) => connection.id === state.activeConnectionId) || null;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
  }

  function showToast(message, type = '') {
    clearTimeout(state.toastTimer);
    ui.toast.textContent = message;
    ui.toast.className = `toast show ${type}`;
    state.toastTimer = setTimeout(() => { ui.toast.className = 'toast'; }, 3200);
  }

  function showError(target, error) {
    const message = error?.message || String(error);
    if (target) target.textContent = message;
    showToast(message, 'error');
  }

  function beginLoading(message = '正在处理…') {
    state.loadingCount += 1;
    ui.loadingText.textContent = message;
    ui.loadingOverlay.hidden = false;
  }

  function endLoading() {
    state.loadingCount = Math.max(0, state.loadingCount - 1);
    if (!state.loadingCount) ui.loadingOverlay.hidden = true;
  }

  async function request(task, message) {
    beginLoading(message);
    try { return await task(); } finally { endLoading(); }
  }

  function openModal(element) {
    element.hidden = false;
    requestAnimationFrame(() => element.querySelector('input:not([type="hidden"])')?.focus());
  }

  function closeModal(element) {
    element.hidden = true;
    if (element === ui.agreementEditorModal) {
      agreementEditorSequence += 1;
      agreementEditor.clear();
    }
    if (element === ui.previewModal) {
      agreementPreviewSequence += 1;
      agreementPreview.clear();
      ui.agreementPreviewFrame.hidden = true;
      ui.previewContent.hidden = false;
      ui.copyPreviewContentBtn.hidden = false;
    }
  }

  function renderConnectionSelect() {
    ui.connectionSelect.innerHTML = '';
    if (!state.connections.length) {
      ui.connectionSelect.innerHTML = '<option value="">未连接配置</option>';
      ui.connectionSelect.disabled = true;
      ui.repoCaption.textContent = '还没有连接配置';
      return;
    }
    ui.connectionSelect.disabled = false;
    state.connections.forEach((connection) => {
      const option = document.createElement('option');
      option.value = connection.id;
      option.textContent = connection.name;
      option.selected = connection.id === state.activeConnectionId;
      ui.connectionSelect.appendChild(option);
    });
    const connection = activeConnection();
    ui.repoCaption.textContent = connection ? `${connection.name} · 当前连接` : '';
  }

  function selectedSubject() {
    return state.subjects.find((subject) => subject.id === state.activeSubjectId) || null;
  }

  function renderSubjectSelect() {
    if (!ui.subjectSelect) return;
    ui.subjectSelect.innerHTML = '';
    if (!state.subjects.length) {
      ui.subjectSelect.innerHTML = `<option value="${ALL_SUBJECTS}">全部主体</option>`;
      ui.subjectSelect.disabled = true;
      return;
    }
    ui.subjectSelect.disabled = false;
    if (!state.activeSubjectId) state.activeSubjectId = ALL_SUBJECTS;
    const options = [
      `<option value="${ALL_SUBJECTS}">全部主体</option>`,
      ...state.subjects.map((subject) => `<option value="${escapeHtml(subject.id)}">${escapeHtml(subject.name)}</option>`),
      `<option value="${UNASSIGNED_SUBJECT}">未分配主体</option>`
    ];
    ui.subjectSelect.innerHTML = options.join('');
    ui.subjectSelect.value = state.activeSubjectId || ALL_SUBJECTS;
  }

  function renderAppSubjectSelect() {
    if (!ui.appSubjectSelect) return;
    ui.appSubjectSelect.innerHTML = '<option value="">请选择主体</option>';
    state.subjects.forEach((subject) => {
      const option = document.createElement('option');
      option.value = subject.id;
      option.textContent = subject.name;
      ui.appSubjectSelect.appendChild(option);
    });
    ui.appSubjectSelect.value = state.currentMetadata?.subjectId || (selectedSubject()?.id || '');
    ui.appSubjectSelect.disabled = !state.subjects.length;
  }

  function agreementInput(key) {
    return ui.subjectForm?.querySelector(`[data-agreement="${key}"]`);
  }

  function agreementValue(subject, key) {
    const value = subject?.agreements?.[key];
    if (value && typeof value === 'object') return { url: String(value.url || ''), content: String(value.content || '') };
    return { url: String(value || ''), content: '' };
  }

  function createDraftSubjectId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `subject-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function openAgreementUrlEditor(key) {
    const label = AGREEMENT_FIELDS.find(([field]) => field === key)?.[1] || '协议';
    editingAgreementUrlKey = key;
    ui.agreementUrlTitle.textContent = `修改${label}链接`;
    ui.agreementUrlError.textContent = '';
    ui.agreementUrlInput.value = agreementInput(key)?.value.trim() || '';
    openModal(ui.agreementUrlModal);
  }

  function defaultAgreementSourceUrl(key) {
    const fileName = DEFAULT_AGREEMENT_PATHS[key];
    if (location.protocol !== 'file:' && /github\.io$/i.test(location.hostname)) return new URL(`legal/${fileName}`, `${location.origin}${location.pathname.replace(/[^/]*$/, '')}`).href;
    return `https://xhsuser.github.io/confightml/legal/${fileName}`;
  }

  function agreementFetchSources(key, url) {
    const sources = [url];
    try {
      const candidate = new URL(url);
      const fallback = defaultAgreementSourceUrl(key);
      const fallbackUrl = new URL(fallback);
      const fileName = DEFAULT_AGREEMENT_PATHS[key];
      if (candidate.origin === fallbackUrl.origin && candidate.pathname.endsWith(`/${fileName}`) && candidate.pathname !== fallbackUrl.pathname) sources.push(fallback);
    } catch {
      // Invalid URLs are reported by the fetch step below.
    }
    return sources;
  }

  async function fetchAgreementPage(key, url) {
    const connection = activeConnection();
    if (window.desktopAPI.getAgreementPage && connection) {
      return window.desktopAPI.getAgreementPage(connection.id, key, url);
    }
    const requestUrl = new URL(url);
    requestUrl.searchParams.set('_config_ts', String(Date.now()));
    const response = await fetch(requestUrl.href, { cache: 'no-store', headers: { Accept: 'text/html' } });
    if (!response.ok) throw new Error(`协议页面读取失败 (${response.status})`);
    return { html: await response.text(), url };
  }

  function saveAgreementUrlEditor(event) {
    event.preventDefault();
    if (!editingAgreementUrlKey) return;
    const value = ui.agreementUrlInput.value.trim();
    if (!/^https?:\/\//i.test(value)) {
      return showError(ui.agreementUrlError, new Error('链接需以 http:// 或 https:// 开头'));
    }
    agreementInput(editingAgreementUrlKey).value = value;
    agreementDraft[editingAgreementUrlKey] = '';
    closeModal(ui.agreementUrlModal);
    if (activeConnection() && ui.subjectId.value.trim()) {
      syncSubjectConfig().catch((error) => showError(ui.subjectError, error));
    } else showToast('协议链接已更新，请保存主体');
  }

  function openSubjectModal(subject = null) {
    ui.subjectError.textContent = '';
    ui.subjectModalTitle.textContent = subject ? '编辑主体' : '创建主体';
    ui.subjectId.value = subject?.id || '';
    ui.subjectName.value = subject?.name || '';
    void window.appStoreConnect.openSubject(subject);
    agreementDraft = {};
    AGREEMENT_FIELDS.forEach(([key]) => {
      const value = agreementValue(subject, key);
      agreementInput(key).value = value.url;
    });
    openModal(ui.subjectModal);
  }

  function subjectFormValue() {
    return {
      id: ui.subjectId.value.trim(),
      name: ui.subjectName.value.trim(),
      appStoreConnect: window.appStoreConnect.subjectConfig(),
      agreements: Object.fromEntries(AGREEMENT_FIELDS.map(([key]) => [key, { url: agreementInput(key).value.trim() }]))
    };
  }

  function setAgreementEditorBusy(busy) {
    ui.agreementEditorSave.disabled = busy;
    ui.agreementEditorToolbar.querySelectorAll('button').forEach((button) => { button.disabled = busy; });
    ui.agreementEditorFrame.setAttribute('aria-busy', String(busy));
  }

  async function openAgreementEditor(key) {
    const sequence = ++agreementEditorSequence;
    editingAgreementKey = key;
    const label = AGREEMENT_FIELDS.find(([field]) => field === key)?.[1] || '协议';
    const url = agreementInput(key)?.value.trim() || '';
    ui.agreementEditorTitle.textContent = `编辑${label}`;
    ui.agreementEditorUrl.value = url;
    ui.agreementEditorError.textContent = '';
    ui.agreementEditorLoading.textContent = '正在读取网页…';
    ui.agreementEditorLoading.hidden = false;
    agreementEditor.clear();
    setAgreementEditorBusy(true);
    openModal(ui.agreementEditorModal);
    if (!url) {
      ui.agreementEditorLoading.textContent = '请先填写协议链接';
      return;
    }
    try {
      const page = await fetchAgreementPage(key, url);
      if (sequence !== agreementEditorSequence) return;
      await agreementEditor.load(page.html, page.url || url);
      if (sequence !== agreementEditorSequence) return;
      ui.agreementEditorLoading.hidden = true;
      setAgreementEditorBusy(false);
    } catch (error) {
      if (sequence !== agreementEditorSequence) return;
      ui.agreementEditorLoading.textContent = '网页读取失败，请关闭后重试';
      showError(ui.agreementEditorError, error);
    }
  }

  function handleAgreementEditorToolbar(event) {
    const button = event.target.closest('[data-editor-command]');
    if (!button || button.disabled) return;
    event.preventDefault();
    let value = button.dataset.editorValue || null;
    if (button.dataset.editorCommand === 'createLink') {
      value = window.prompt('请输入链接地址', 'https://');
      if (!value) return;
      if (!/^https?:\/\//i.test(value)) return showError(ui.agreementEditorError, new Error('链接需以 http:// 或 https:// 开头'));
    }
    agreementEditor.command(button.dataset.editorCommand, value);
  }

  async function saveAgreementEditor(event) {
    event.preventDefault();
    if (!editingAgreementKey || ui.agreementEditorSave.disabled) return;
    const key = editingAgreementKey;
    const url = ui.agreementEditorUrl.value.trim();
    if (!url) return showError(ui.agreementEditorError, new Error('请先填写协议链接'));
    setAgreementEditorBusy(true);
    ui.agreementEditorError.textContent = '';
    try {
      const content = agreementEditor.content();
      await request(() => window.desktopAPI.saveAgreementPage(activeConnection().id, key, url, content), '正在保存协议 HTML…');
      agreementDraft[key] = '';
      closeModal(ui.agreementEditorModal);
      showToast('协议 HTML 已保存');
    } catch (error) { showError(ui.agreementEditorError, error); }
    finally { if (!ui.agreementEditorModal.hidden) setAgreementEditorBusy(false); }
  }

  function defaultAgreementUrl(key, pathName = '') {
    const fileName = DEFAULT_AGREEMENT_PATHS[key];
    const generatedPathName = pathName || createDraftSubjectId().replace(/-/g, '').slice(0, 12);
    const pathSegment = encodeURIComponent(generatedPathName);
    if (location.protocol !== 'file:' && /github\.io$/i.test(location.hostname)) return new URL(`${pathSegment}/${fileName}`, `${location.origin}${location.pathname.replace(/[^/]*$/, '')}`).href;
    return `https://xhsuser.github.io/confightml/${pathSegment}/${fileName}`;
  }

  function uniqueAgreementPathName(value) {
    const base = String(value || '').trim().replace(/[\\/?#%]+/g, '-').replace(/\s+/g, '-').replace(/^\.+|\.+$/g, '') || createDraftSubjectId().replace(/-/g, '').slice(0, 12);
    const currentId = ui.subjectId.value.trim();
    const used = state.subjects.some((subject) => {
      if (subject?.id === currentId) return false;
      return AGREEMENT_FIELDS.some(([key]) => {
        const agreement = subject?.agreements?.[key];
        const url = typeof agreement === 'object' ? agreement?.url : agreement;
        try {
          const parts = new URL(String(url || '')).pathname.split('/').filter(Boolean);
          return parts.length > 1 && decodeURIComponent(parts.at(-2)) === base;
        } catch { return false; }
      });
    });
    return used ? `${base}-${createDraftSubjectId().replace(/-/g, '').slice(0, 8)}` : base;
  }

  function generateDefaultAgreements() {
    const missing = AGREEMENT_FIELDS.filter(([key]) => !agreementInput(key).value.trim());
    if (!missing.length) return showToast('四个协议链接均已存在');
    const enteredName = window.prompt('请输入协议链接名称，留空将随机生成', '');
    const pathName = uniqueAgreementPathName(enteredName);
    missing.forEach(([key]) => {
      const input = agreementInput(key);
      input.value = defaultAgreementUrl(key, pathName);
    });
    showToast(`已生成协议链接：${pathName}`);
  }

  function notifySubjectSaved(result, successMessage) {
    if (result?.agreementPageError) {
      const message = `主体配置已保存，但协议页面同步失败：${result.agreementPageError}`;
      ui.subjectError.textContent = message;
      showToast(message, 'error');
      return;
    }
    showToast(successMessage);
  }

  async function syncSubjectConfig() {
    ui.subjectError.textContent = '';
    try {
      const input = subjectFormValue();
      const result = await request(() => window.desktopAPI.saveSubject(activeConnection().id, input), '正在同步主体协议配置…');
      state.subjects = result.subjects || state.subjects;
      state.activeSubjectId = result.subject.id;
      if (!ui.subjectId.value.trim()) {
        ui.subjectId.value = result.subject.id;
        void window.appStoreConnect.openSubject(result.subject);
      }
      renderSubjectSelect();
      renderAppSubjectSelect();
      notifySubjectSaved(result, '主体协议配置已同步');
    } catch (error) { showError(ui.subjectError, error); }
  }

  function openAgreements() {
    if (!activeConnection()) return openConnectionModal();
    if (!state.subjects.length) return openSubjectModal();
    const subject = selectedSubject();
    if (!subject) return showToast('请先选择具体主体', 'error');
    openSubjectModal(subject);
  }

  async function handleSubjectSubmit(event) {
    event.preventDefault();
    ui.subjectError.textContent = '';
    try {
      const input = subjectFormValue();
      const result = await request(() => window.desktopAPI.saveSubject(activeConnection().id, input), '正在保存主体…');
      state.subjects = result.subjects || [...state.subjects.filter((item) => item.id !== result.subject.id), result.subject];
      state.activeSubjectId = result.subject.id;
      renderSubjectSelect();
      renderAppSubjectSelect();
      closeModal(ui.subjectModal);
      await loadApps();
      notifySubjectSaved(result, input.id ? '主体已更新' : '主体已创建');
    } catch (error) { showError(ui.subjectError, error); }
  }

  function handleAgreementAction(event) {
    const button = event.target.closest('[data-agreement-action]');
    if (!button) return;
    if (button.dataset.agreementAction === 'edit-url') { openAgreementUrlEditor(button.dataset.agreementKey); return; }
    if (button.dataset.agreementAction === 'clear') {
      agreementInput(button.dataset.agreementKey).value = '';
      agreementDraft[button.dataset.agreementKey] = '';
      showToast('协议链接和内容已清空');
      return;
    }
    const value = agreementInput(button.dataset.agreementKey)?.value.trim();
    if (button.dataset.agreementAction === 'edit') { openAgreementEditor(button.dataset.agreementKey); return; }
    if (!value) return showError(ui.subjectError, new Error('请先填写协议链接'));
    if (button.dataset.agreementAction === 'preview') {
      previewAgreement(button.dataset.agreementKey, value);
    }
    if (button.dataset.agreementAction === 'copy') copyText(value).then(() => showToast('协议链接已复制')).catch((error) => showError(ui.subjectError, error));
  }

  async function previewAgreement(key, url) {
    const sequence = ++agreementPreviewSequence;
    try {
      const page = await request(() => fetchAgreementPage(key, url), '正在读取协议网页…');
      if (sequence !== agreementPreviewSequence) return;
      const label = AGREEMENT_FIELDS.find(([field]) => field === key)?.[1] || '协议';
      ui.previewModal.querySelector('.eyebrow').textContent = 'AGREEMENT PREVIEW';
      ui.previewModal.querySelector('h2').textContent = `${label} · 预览`;
      ui.previewContent.hidden = true;
      ui.agreementPreviewFrame.hidden = false;
      ui.copyPreviewContentBtn.hidden = true;
      openModal(ui.previewModal);
      await agreementPreview.load(page.html, page.url || url, false);
    } catch (error) { showError(ui.subjectError, error); }
  }

  function renderAppList() {
    window.appStoreConnect.renderTotals();
    const filtered = state.apps.filter((app) => {
      const subjectMatch = !state.activeSubjectId || state.activeSubjectId === ALL_SUBJECTS
        || (state.activeSubjectId === UNASSIGNED_SUBJECT ? !app.subjectId : app.subjectId === state.activeSubjectId);
      return subjectMatch;
    });
    ui.appCount.textContent = `${filtered.length} / ${state.apps.length} 个应用`;
    if (!filtered.length) {
      ui.appList.innerHTML = `<div class="empty-state compact"><div class="empty-icon" aria-hidden="true">${state.apps.length ? '⌕' : '⌁'}</div><p>${state.apps.length ? '没有匹配的应用' : '还没有应用配置'}</p></div>`;
      return;
    }
    ui.appList.innerHTML = filtered.map((app) => `
      <button class="app-item ${app.path === state.selectedPath ? 'active' : ''}" data-app-path="${escapeHtml(app.path)}" title="${escapeHtml(app.name)}" ${app.path === state.selectedPath ? 'aria-current="page"' : ''}>
        ${window.appStoreConnect.iconMarkup(app)}
        <span class="app-item-summary"><span class="app-item-name">${escapeHtml(app.name)}</span>${window.appStoreConnect.listMarkup(app)}<span class="app-item-subject">${escapeHtml(state.subjects.find((subject) => subject.id === app.subjectId)?.name || '未分配主体')}</span></span>
      </button>`).join('');
  }

  function setAppListExpanded(expanded) {
    ui.appListPanel.hidden = !expanded;
    ui.toggleAppListBtn.setAttribute('aria-expanded', String(expanded));
    ui.toggleAppListBtn.setAttribute('title', expanded ? '收起应用列表' : '展开应用列表');
    ui.toggleAppListBtn.textContent = expanded ? '⌃' : '⌄';
  }

  function toggleRequestPath() {
    const expanded = ui.requestPath.hidden;
    ui.requestPath.hidden = !expanded;
    ui.toggleRequestPathBtn.setAttribute('aria-expanded', String(expanded));
    ui.toggleRequestPathBtn.setAttribute('title', expanded ? '隐藏配置路径' : '显示配置路径');
    ui.toggleRequestPathBtn.textContent = expanded ? '收起路径' : '路径';
  }

  function toggleEditorFooter() {
    const expanded = ui.editorFooter.hidden;
    ui.editorFooter.hidden = !expanded;
    ui.editorFooter.style.setProperty('display', expanded ? 'flex' : 'none', 'important');
    ui.toggleEditorFooterBtn.setAttribute('aria-expanded', String(expanded));
    ui.toggleEditorFooterBtn.setAttribute('title', expanded ? '隐藏底部工具栏' : '显示底部工具栏');
    ui.toggleEditorFooterBtn.textContent = expanded ? '⌄' : '⌃';
  }

  function resetEditorFooter() {
    ui.editorFooter.hidden = false;
    ui.editorFooter.style.setProperty('display', 'flex', 'important');
    ui.toggleEditorFooterBtn.setAttribute('aria-expanded', 'true');
    ui.toggleEditorFooterBtn.setAttribute('title', '隐藏底部工具栏');
    ui.toggleEditorFooterBtn.textContent = '⌄';
  }

  function setEditorVisible(visible) {
    ui.welcomeState.hidden = visible || ui.appShell.classList.contains('app-detail-active');
    ui.editor.hidden = !visible;
  }

  function setDetailPage(active) {
    ui.appShell.classList.toggle('app-detail-active', active);
    ui.topbar.hidden = active;
    ui.topbar.setAttribute('aria-hidden', String(active));
    document.title = active && state.currentMetadata?.name
      ? `${state.currentMetadata.name} · 配置平台`
      : '配置平台';
  }

  function appPathFromHash() {
    const match = location.hash.match(/^#app=(.+)$/);
    if (!match) return null;
    try { return decodeURIComponent(match[1]); } catch { return null; }
  }

  function setAppRoute(filePath, replace = false) {
    const nextUrl = `${location.pathname}${location.search}#app=${encodeURIComponent(filePath)}`;
    history[replace ? 'replaceState' : 'pushState']({ app: filePath }, '', nextUrl);
  }

  function clearAppRoute(replace = false) {
    const nextUrl = `${location.pathname}${location.search}`;
    history[replace ? 'replaceState' : 'pushState']({}, '', nextUrl);
  }

  function showAppsHome({ replaceRoute = false } = {}) {
    state.selectedPath = null;
    state.current = null;
    state.currentMetadata = null;
    window.appStoreConnect.clearDetail();
    state.currentSha = null;
    state.commonFilePath = null;
    setDetailPage(false);
    setEditorVisible(false);
    renderAppList();
    clearAppRoute(replaceRoute);
  }

  function openApp(filePath, { replaceRoute = false } = {}) {
    if (!filePath) return;
    setAppRoute(filePath, replaceRoute);
    resetEditorFooter();
    setDetailPage(true);
    loadApp(filePath);
  }

  function activateSection(section, focusTab = false) {
    const selected = ui.editorSections.querySelector(`[data-section="${section}"]`);
    if (!selected) return;
    ui.editorSections.querySelectorAll('[data-section]').forEach((tab) => {
      const active = tab === selected;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    ui.formGrid.querySelectorAll('[data-config-section]').forEach((panel) => {
      panel.hidden = panel.dataset.configSection !== section;
    });
    ui.formGrid.scrollTop = 0;
    if (focusTab) selected.focus();
  }

  const sectionLayout = window.matchMedia('(max-width: 900px)');
  function updateSectionOrientation() {
    ui.editorSections.setAttribute('aria-orientation', sectionLayout.matches ? 'horizontal' : 'vertical');
  }
  sectionLayout.addEventListener('change', updateSectionOrientation);
  updateSectionOrientation();

  function setToggleButton(button, value, onText = '开启', offText = '关闭') {
    if (!button) return;
    const enabled = Number(value) === 1;
    button.dataset.value = enabled ? '1' : '0';
    button.classList.toggle('on', enabled);
    button.setAttribute('aria-pressed', String(enabled));
    const label = button.querySelector('strong');
    if (label) label.textContent = enabled ? onText : offText;
  }

  function vipTypeLabel(value) {
    return ({ 1: '周会员', 2: '月会员', 3: '年会员', 9: '永久会员' })[Number(value)] || '周会员';
  }

  const switchTypes = [
    { value: 0, label: '开屏' },
    { value: 1, label: '插屏' },
    { value: 2, label: '横幅广告' },
    { value: 3, label: '激励视频' }
  ];

  function renderPayList() {
    const list = Array.isArray(state.current?.paylist) ? state.current.paylist : [];
    ui.payCountBadge.textContent = list.length;
    ui.payEmpty.hidden = list.length > 0;
    if (!list.length) { ui.payList.innerHTML = ''; return; }
    ui.payList.innerHTML = `
      <div class="pay-head"><span>套餐名称 *</span><span>支付 ID *</span><span>会员类型</span><span>售价</span><span>显示</span><span>默认</span><span>操作</span></div>
      ${list.map((item, index) => `
        <div class="pay-row" data-pay-index="${index}">
          <input class="pay-name-field" data-pay-field="name" data-required-field="套餐名称" value="${escapeHtml(item.name)}" placeholder="套餐名称 *" aria-label="套餐名称" required />
          <input class="pay-id-field" data-pay-field="payid" data-required-field="支付 ID" value="${escapeHtml(item.payid)}" placeholder="支付 ID *" aria-label="支付 ID" inputmode="text" required />
          <span class="pay-viptype">${escapeHtml(vipTypeLabel(item.viptype ?? 1))}</span>
          <input class="pay-money-field" data-pay-field="price" value="${escapeHtml(item.price)}" placeholder="14.0" inputmode="decimal" />
          <button type="button" class="switch-control compact ${Number(item.show ?? 1) === 1 ? 'on' : ''}" data-pay-toggle="show" data-value="${Number(item.show ?? 1) === 1 ? 1 : 0}" data-on-text="是" data-off-text="否" aria-label="是否显示套餐" aria-pressed="${Number(item.show ?? 1) === 1}"><span class="switch-knob"></span><strong>${Number(item.show ?? 1) === 1 ? '是' : '否'}</strong></button>
          <button type="button" class="switch-control compact ${Number(item.default ?? 0) === 1 ? 'on' : ''}" data-pay-toggle="default" data-value="${Number(item.default ?? 0) === 1 ? 1 : 0}" data-on-text="是" data-off-text="否" aria-label="设为默认套餐" aria-pressed="${Number(item.default ?? 0) === 1}"><span class="switch-knob"></span><strong>${Number(item.default ?? 0) === 1 ? '是' : '否'}</strong></button>
          <input type="hidden" data-pay-field="oldprice" value="${escapeHtml(item.oldprice)}" />
          <input type="hidden" data-pay-field="tag" value="${escapeHtml(item.tag)}" />
          <input type="hidden" data-pay-field="tip" value="${escapeHtml(item.tip)}" />
          <input type="hidden" data-pay-field="tip2" value="${escapeHtml(item.tip2)}" />
          <span class="row-actions"><button class="row-action edit" data-pay-action="edit" title="编辑">编辑</button><button class="row-action" data-pay-action="up" title="上移">↑</button><button class="row-action" data-pay-action="down" title="下移">↓</button><button class="row-action delete" data-pay-action="delete" title="删除">×</button></span>
        </div>`).join('')}`;
  }

  function renderSwitchList() {
    const list = Array.isArray(state.current?.switch) ? state.current.switch : [];
    ui.switchEmpty.hidden = list.length > 0;
    ui.switchList.innerHTML = list.map((item, index) => {
      const selectedType = item.type == null ? '' : String(item.type);
      const unknownType = selectedType !== '' && !switchTypes.some(({ value }) => String(value) === selectedType);
      return `
      <div class="switch-row" data-switch-index="${index}">
        <span class="switch-index" aria-label="开关索引 ${index}"><small>索引</small><strong>${index}</strong></span>
        <input class="switch-key-field" data-switch-field="key" data-required-field="开关名称" value="${escapeHtml(item.key)}" placeholder="开关名称 *" aria-label="开关名称" required />
        <input class="switch-tip-field" data-switch-field="tip" value="${escapeHtml(item.tip)}" placeholder="开关描述" aria-label="开关描述" />
        <select class="switch-type-field" data-switch-field="type" data-required-field="开关类型" aria-label="开关类型" required>
          <option value="" ${selectedType === '' ? 'selected' : ''}>选择类型</option>
          ${unknownType ? `<option value="${escapeHtml(selectedType)}" selected>未知类型</option>` : ''}
          ${switchTypes.map(({ value, label }) => `<option value="${value}" ${selectedType === String(value) ? 'selected' : ''}>${label}</option>`).join('')}
        </select>
        <button type="button" class="switch-control ${Number(item.open) === 1 ? 'on' : ''}" data-toggle="switch" data-value="${Number(item.open) === 1 ? 1 : 0}" data-on-text="开启" data-off-text="关闭" aria-pressed="${Number(item.open) === 1}"><span class="switch-knob"></span><strong>${Number(item.open) === 1 ? '开启' : '关闭'}</strong></button>
        <span class="switch-row-actions"><button type="button" class="row-action" data-switch-action="up" title="上移" aria-label="上移开关">↑</button><button type="button" class="row-action" data-switch-action="down" title="下移" aria-label="下移开关">↓</button><button type="button" class="row-action delete" data-switch-action="delete" title="删除" aria-label="删除开关">×</button></span>
      </div>`;
    }).join('');
    markDuplicateSwitchKeys();
  }

  function markDuplicateSwitchKeys() {
    const inputs = $$('.switch-row [data-switch-field="key"]');
    const counts = new Map();
    inputs.forEach((input) => {
      const key = input.value.trim();
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    });
    inputs.forEach((input) => {
      const duplicate = Boolean(input.value.trim() && counts.get(input.value.trim()) > 1);
      const missing = state.validationAttempted && !input.value.trim();
      if (duplicate || missing) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
    return [...counts.values()].some((count) => count > 1);
  }

  function renderOtherList() {
    const list = Array.isArray(state.current?.other) ? state.current.other : [];
    ui.otherEmpty.hidden = list.length > 0;
    ui.otherList.innerHTML = list.map((item, index) => `
      <div class="other-row" data-other-index="${index}">
        <label class="field"><span>字段名称</span><input data-other-field="key" value="${escapeHtml(item.key)}" type="text" placeholder="请输入字段名称" /></label>
        <label class="field"><span>内容</span><input data-other-field="value" value="${escapeHtml(item.value)}" type="text" placeholder="请输入内容" /></label>
        <label class="field"><span>信息描述</span><input data-other-field="tip" value="${escapeHtml(item.tip)}" type="text" placeholder="请输入描述" /></label>
        <button type="button" class="row-action delete" data-other-action="delete" title="删除这条信息" aria-label="删除这条信息">×</button>
      </div>`).join('');
  }

  function renderEditor() {
    if (!state.current) { window.appStoreConnect.clearDetail(); setEditorVisible(false); return; }
    state.validationAttempted = false;
    ui.editorSections.querySelectorAll('.has-error').forEach((tab) => tab.classList.remove('has-error'));
    if (Array.isArray(state.current)) state.current = { paylist: state.current };
    const document = state.current;
    document.app ||= {};
    document.revenue ||= {};
    document.taku ||= {};
    document.paylist ||= [];
    document.switch = Array.isArray(document.switch) ? document.switch : [];
    document.other = Array.isArray(document.other) ? document.other : [];
    ui.appDisplayName.value = state.currentMetadata?.name ?? '';
    ui.appPackageName.value = state.currentMetadata?.packageName ?? '';
    try { ui.appStoreId.value = window.desktopAPI.appStoreReference(state.currentMetadata?.appStoreUrl).appId; }
    catch { ui.appStoreId.value = state.currentMetadata?.appStoreUrl || ''; }
    renderAppSubjectSelect();
    setToggleButton(ui.appAdToggle, document.app.ad ?? 1, '开启', '关闭');
    setToggleButton(ui.appOnToggle, document.app.on ?? 1, '开启', '关闭');
    ui.appVersion.value = document.app.version ?? '';
    ui.revenueUrl.value = document.revenue.url ?? '';
    ui.revenueKey.value = document.revenue.key ?? '';
    ui.revenueOffername.value = document.revenue.offername ?? '';
    ui.revenuePayname.value = document.revenue.payname ?? '';
    $$('[data-taku]').forEach((element) => { element.value = document.taku[element.dataset.taku] ?? ''; });
    renderPayList();
    renderSwitchList();
    renderOtherList();
    ui.rawConfig.value = JSON.stringify(configOutput(document), null, 2);
    const reviewing = state.currentMetadata?.commonFileName && state.currentMetadata.status !== 'online';
    ui.rawConfigHint.textContent = reviewing ? '套餐数组' : '内容需为一个对象';
    ui.rawConfig.placeholder = reviewing ? '请输入套餐数组' : '请输入对象内容';
    ui.testRequestPath.value = state.selectedPath ? state.selectedPath.replace(/\.json$/i, '') : '';
    ui.editorTitle.textContent = state.currentMetadata?.name || '应用配置';
    ui.editorMetaText.textContent = '已加载';
    const editingVersion = Boolean(state.currentMetadata?.commonFileName);
    ui.versionStatusBadge.hidden = !editingVersion;
    ui.versionStatusBadge.textContent = editingVersion ? (state.currentMetadata.status === 'online' ? '配置已上线' : '配置审核中') : '';
    ui.versionStatusBadge.className = `editor-version-status ${state.currentMetadata.status === 'online' ? 'online' : 'review'}`;
    ui.saveState.textContent = '';
    ui.saveState.className = 'save-state';
    setDetailPage(true);
    setEditorVisible(true);
    renderVersionManager();
    window.appStoreConnect.renderDetail(state.currentMetadata);
    void window.appStoreConnect.hydrate([state.currentMetadata]);
  }

  function renderVersionManager() {
    const versions = Array.isArray(state.currentMetadata?.versions) ? state.currentMetadata.versions : [];
    ui.versionList.innerHTML = versions.length ? versions.map((item) => {
      const online = item.status === 'online';
      return `<div class="version-row" data-version-file="${escapeHtml(item.fileName)}"><div class="version-row-main"><strong>${escapeHtml(item.version)}</strong><span class="version-status ${online ? 'online' : 'review'}">${online ? '已上线' : '审核中'}</span><small>${escapeHtml(item.fileName)}</small></div><div class="version-row-actions"><button type="button" class="text-button" data-version-action="edit">修改</button><button type="button" class="text-button" data-version-action="preview">预览</button><button type="button" class="text-button" data-version-action="request">测试请求</button><button type="button" class="text-button" data-version-action="status">${online ? '退回审核' : '上线'}</button><button type="button" class="text-button danger-text" data-version-action="delete">删除</button></div></div>`;
    }).join('') : '<div class="version-list-empty">还没有版本</div>';
    ui.versionStatusHint.textContent = versions.length ? `共 ${versions.length} 个版本，版本文件按状态同步通用 JSON` : '通用 JSON：保存所有配置的完整内容';
  }

  function syncFormToDocument() {
    if (!state.current) return;
    state.current.app ||= {};
    state.current.revenue ||= {};
    state.current.taku ||= {};
    state.currentMetadata = {
      ...(state.currentMetadata || {}),
      name: ui.appDisplayName.value.trim(),
      packageName: ui.appPackageName.value.trim(),
      appStoreUrl: currentStoreReference().url,
      subjectId: ui.appSubjectSelect.value
    };
    state.current.app.ad = Number(ui.appAdToggle?.dataset.value) === 1 ? 1 : 0;
    state.current.app.on = Number(ui.appOnToggle?.dataset.value) === 1 ? 1 : 0;
    state.current.app.version = ui.appVersion.value.trim();
    state.current.revenue.url = ui.revenueUrl.value.trim();
    state.current.revenue.key = ui.revenueKey.value.trim();
    state.current.revenue.offername = ui.revenueOffername.value.trim();
    state.current.revenue.payname = ui.revenuePayname.value.trim();
    $$('[data-taku]').forEach((element) => { state.current.taku[element.dataset.taku] = element.value.trim(); });
    state.current.paylist = $$('.pay-row').map((row) => {
      const item = { ...(state.current.paylist[Number(row.dataset.payIndex)] || {}) };
      row.querySelectorAll('[data-pay-field]').forEach((field) => {
        item[field.dataset.payField] = field.value.trim();
      });
      item.show = Number(row.querySelector('[data-pay-toggle="show"]')?.dataset.value) === 1 ? 1 : 0;
      item.default = Number(row.querySelector('[data-pay-toggle="default"]')?.dataset.value) === 1 ? 1 : 0;
      return item;
    });
    state.current.switch = $$('.switch-row').map((row) => {
      const item = { ...(state.current.switch[Number(row.dataset.switchIndex)] || {}) };
      item.key = row.querySelector('[data-switch-field="key"]').value.trim();
      item.tip = row.querySelector('[data-switch-field="tip"]').value.trim();
      item.open = Number(row.querySelector('[data-toggle="switch"]')?.dataset.value) === 1 ? 1 : 0;
      const type = row.querySelector('[data-switch-field="type"]').value;
      if (type === '') delete item.type;
      else item.type = Number(type);
      return item;
    });
    state.current.other = $$('.other-row').map((row) => ({
      key: row.querySelector('[data-other-field="key"]').value,
      value: row.querySelector('[data-other-field="value"]').value,
      tip: row.querySelector('[data-other-field="tip"]').value
    }));
  }

  function configOutput(document) {
    if (state.currentMetadata?.commonFileName && state.currentMetadata.status !== 'online') {
      return clone(Array.isArray(document) ? document : (Array.isArray(document?.paylist) ? document.paylist : []));
    }
    return window.configJSON.omitEmptyFields(document);
  }

  function normaliseDocument() {
    syncFormToDocument();
    const document = state.current;
    document.app ||= {};
    document.revenue ||= {};
    document.taku ||= {};
    document.paylist ||= [];
    document.switch ||= [];
    document.other ||= [];
    state.validationAttempted = true;
    const missing = refreshRequiredFields();
    const duplicateKeys = markDuplicateSwitchKeys();
    updateInvalidTabs();
    if (missing.length) {
      focusInvalidField(missing[0].field);
      throw new Error(`请填写或选择${missing[0].label}${missing.length > 1 ? `，还有 ${missing.length - 1} 项未完成` : ''}`);
    }
    if (document.app.version && !/^\d+(?:\.\d+){0,2}$/.test(document.app.version)) {
      ui.appVersion.setAttribute('aria-invalid', 'true');
      updateInvalidTabs();
      focusInvalidField(ui.appVersion);
      throw new Error('当前版本需填写类似 1、1.0 或 1.0.0');
    }
    if (duplicateKeys) {
      focusInvalidField(ui.switchList.querySelector('[data-switch-field="key"][aria-invalid="true"]'));
      throw new Error('开关 key 不能重复');
    }
    document.switch.forEach((item) => {
      if (item.key && !/^[A-Za-z0-9_-]+$/.test(item.key)) throw new Error('开关名称只能使用英文、数字、下划线或短横线');
      if (item.type != null && ![0, 1, 2, 3].includes(item.type)) throw new Error('开关类型不正确');
    });
    let defaultFound = false;
    document.paylist = document.paylist.map((item) => {
      const next = validatePayItem({ ...item, show: Number(item.show) ? 1 : 0, default: Number(item.default) ? 1 : 0 });
      if (next.default === 1 && defaultFound) next.default = 0;
      if (next.default === 1) defaultFound = true;
      return next;
    });
    const output = configOutput(document);
    ui.rawConfig.value = JSON.stringify(output, null, 2);
    return output;
  }

  function requiredFieldLabel(field) {
    const payRow = field.closest('[data-pay-index]');
    if (payRow) return `第 ${Number(payRow.dataset.payIndex) + 1} 个套餐的${field.dataset.requiredField}`;
    const switchRow = field.closest('[data-switch-index]');
    if (switchRow) return `索引 ${switchRow.dataset.switchIndex} 的${field.dataset.requiredField}`;
    return field.dataset.requiredField;
  }

  function refreshRequiredFields() {
    const missing = [];
    ui.formGrid.querySelectorAll('[data-required-field], #appVersion').forEach((field) => {
      const empty = !field.value.trim();
      const invalidVersion = field === ui.appVersion && !empty && !/^\d+(?:\.\d+){0,2}$/.test(field.value.trim());
      if (empty && field !== ui.appVersion) missing.push({ field, label: requiredFieldLabel(field) });
      if (state.validationAttempted && ((empty && field !== ui.appVersion) || invalidVersion)) field.setAttribute('aria-invalid', 'true');
      else if (!field.matches('[data-switch-field="key"]')) field.removeAttribute('aria-invalid');
    });
    return missing;
  }

  function updateInvalidTabs() {
    ui.editorSections.querySelectorAll('[data-section]').forEach((tab) => {
      const panel = ui.formGrid.querySelector(`[data-config-section="${tab.dataset.section}"]`);
      tab.classList.toggle('has-error', Boolean(panel?.querySelector('[aria-invalid="true"]')));
    });
  }

  function focusInvalidField(field) {
    if (!field) return;
    activateSection(field.closest('[data-config-section]').dataset.configSection);
    field.focus();
  }

  function validatePayItem(item) {
    const next = { ...item, index: item.index === '' || item.index == null ? 0 : Number(item.index), viptype: item.viptype == null || item.viptype === '' ? 1 : Number(item.viptype) };
    if (!String(next.name || '').trim()) throw new Error('套餐名称为必填项');
    if (!String(next.payid || '').trim()) throw new Error('支付 ID 为必填项');
    if (!Number.isInteger(next.index) || next.index < 0) throw new Error('套餐序号只能填写纯数字');
    if (![1, 2, 3, 9].includes(next.viptype)) throw new Error('会员类型不正确');
    if (next.payid && !/^[A-Za-z0-9.]+$/.test(next.payid)) throw new Error('支付 ID 只能使用英文、数字和点号');
    if (next.price && !/^\d+(?:\.\d{1,2})?$/.test(next.price)) throw new Error('售价只能填写金额，例如 14 或 14.00');
    if (next.oldprice && !/^\d+(?:\.\d{1,2})?$/.test(next.oldprice)) throw new Error('原价只能填写金额，例如 28 或 28.00');
    return next;
  }

  async function loadApps({ selectFirst = false } = {}) {
    window.appStoreConnect.clearDetail();
    state.loadAppSequence += 1;
    const connection = activeConnection();
    if (!connection) {
      state.apps = [];
      state.subjects = [];
      state.activeSubjectId = null;
      state.selectedPath = null;
      state.current = null;
      state.currentMetadata = null;
      renderConnectionSelect(); renderAppList(); setDetailPage(false); renderEditor();
      return;
    }
    ui.refreshAppsBtn.disabled = true;
    try {
      state.subjects = await request(() => window.desktopAPI.listSubjects(connection.id), '正在读取主体列表…');
      if (![ALL_SUBJECTS, UNASSIGNED_SUBJECT].includes(state.activeSubjectId) && !state.subjects.some((subject) => subject.id === state.activeSubjectId)) state.activeSubjectId = ALL_SUBJECTS;
      renderSubjectSelect();
      state.apps = await request(() => window.desktopAPI.listApps(connection.id), '正在读取应用列表…');
      if (selectFirst) {
        state.selectedPath = state.apps[0]?.path || null;
        state.current = null;
        state.currentMetadata = null;
      } else if (state.selectedPath && !state.apps.some((app) => app.path === state.selectedPath)) {
        state.selectedPath = null;
        state.current = null;
        state.currentMetadata = null;
        setDetailPage(false);
      }
      renderAppList();
      void window.appStoreConnect.hydrate();
      if (state.selectedPath) await loadApp(state.selectedPath); else renderEditor();
    } catch (error) {
      state.apps = [];
      state.selectedPath = null;
      state.current = null;
      state.currentMetadata = null;
      renderAppList(); renderEditor();
      showError(null, error);
    } finally { ui.refreshAppsBtn.disabled = false; }
  }

  async function loadApp(filePath) {
    const connection = activeConnection();
    if (!connection) return;
    const loadSequence = ++state.loadAppSequence;
    state.selectedPath = filePath;
    state.current = null;
    state.currentMetadata = null;
    state.currentSha = null;
    renderAppList();
    ui.editorMetaText.textContent = '正在加载…';
    setEditorVisible(false);
    try {
      const result = await request(() => window.desktopAPI.getApp(connection.id, filePath), '正在读取应用配置…');
      if (loadSequence !== state.loadAppSequence || activeConnection()?.id !== connection.id) return;
      state.current = result.document;
      state.currentMetadata = result.metadata || { name: filePath.replace(/\.json$/i, '') };
      state.currentSha = result.sha;
      state.commonFilePath = result.metadata?.commonFileName || filePath;
      renderEditor();
    } catch (error) {
      if (loadSequence === state.loadAppSequence) showError(null, error);
    }
  }

  function openConnectionModal(connection = null) {
    ui.connectionError.textContent = '';
    ui.connectionModalTitle.textContent = connection ? '编辑连接配置' : '添加连接配置';
    ui.connectionId.value = connection?.id || '';
    ui.connectionName.value = connection?.name || '应用';
    ui.connectionToken.value = connection?.token || '';
    ui.connectionRepo.value = connection?.repo ? `https://github.com/${connection.repo}` : 'https://github.com/XHSUser/URL';
    ui.deleteConnectionBtn.hidden = !connection;
    openModal(ui.connectionModal);
  }

  function openCreateModal() {
    ui.createAppError.textContent = '';
    ui.newAppName.value = '';
    ui.newAppPackage.value = '';
    ui.newAppStoreId.value = '';
    ui.newAppFileName.value = '';
    if (!activeConnection()) { openConnectionModal(); return; }
    if (!state.subjects.length) {
      showToast('请先创建主体', 'error');
      openSubjectModal();
      return;
    }
    if (!selectedSubject()) {
      showToast('请先选择具体主体', 'error');
      return;
    }
    openModal(ui.createAppModal);
  }

  function openCreateVersionModal() {
    if (!state.current || !state.commonFilePath) return;
    ui.createVersionError.textContent = '';
    ui.newVersionNumber.value = '';
    openModal(ui.createVersionModal);
  }

  async function handleCreateVersion(event) {
    event.preventDefault();
    ui.createVersionError.textContent = '';
    try {
      const result = await request(() => window.desktopAPI.createVersion(activeConnection().id, state.commonFilePath, ui.newVersionNumber.value), '正在创建审核版本…');
      closeModal(ui.createVersionModal);
      showToast(`版本 ${result.version} 已创建，当前为审核中`);
      await loadApps();
    } catch (error) { showError(ui.createVersionError, error); }
  }

  async function syncAllVersions() {
    if (!state.commonFilePath) return;
    const versions = Array.isArray(state.currentMetadata?.versions) ? state.currentMetadata.versions : [];
    if (!versions.length) return showToast('当前还没有可同步的版本');
    if (!window.confirm(`确定同步全部 ${versions.length} 个版本吗？已上线版本同步完整配置，审核中版本只同步 paylist。`)) return;
    try {
      const result = await request(() => window.desktopAPI.syncVersions(activeConnection().id, state.commonFilePath), '正在同步全部版本…');
      showToast(`已同步 ${result.results.length} 个版本`);
      await loadApps();
    } catch (error) { showError(null, error); }
  }

  async function toggleVersionStatus(version) {
    if (!version || !state.commonFilePath) return;
    const nextStatus = version.status === 'online' ? 'review' : 'online';
    const action = nextStatus === 'online' ? '上线' : '退回审核';
    if (!window.confirm(`确定将版本 ${version.version} ${action}吗？${nextStatus === 'online' ? '上线后会把通用 JSON 的全部内容复制到版本文件。' : '退回后版本文件只保留 paylist。'}`)) return;
    try {
      await request(() => window.desktopAPI.setVersionStatus(activeConnection().id, state.commonFilePath, version.fileName, nextStatus), `正在${action}…`);
      showToast(`版本已${action}`);
      await loadApps();
    } catch (error) { showError(null, error); }
  }

  async function deleteVersion(version) {
    if (!version || !state.commonFilePath || !window.confirm(`确定删除版本 ${version.version} 吗？删除后无法恢复。`)) return;
    try {
      await request(() => window.desktopAPI.deleteVersion(activeConnection().id, state.commonFilePath, version.fileName), '正在删除版本…');
      showToast(`版本 ${version.version} 已删除`);
      await loadApps();
    } catch (error) { showError(null, error); }
  }

  async function loadVersion(filePath) {
    const connection = activeConnection();
    if (!connection) return;
    try {
      const result = await request(() => window.desktopAPI.getApp(connection.id, filePath), '正在读取版本配置…');
      state.selectedPath = filePath;
      state.current = result.document;
      state.currentMetadata = result.metadata || {};
      state.currentSha = result.sha;
      state.commonFilePath = result.metadata?.commonFileName || state.commonFilePath;
      renderAppList();
      renderEditor();
      ui.editorTitle.textContent = `${state.currentMetadata.name || '应用配置'} · ${state.currentMetadata.version || filePath}`;
      showToast(`已打开版本 ${state.currentMetadata.version || filePath}`);
    } catch (error) { showError(null, error); }
  }

  async function previewVersion(version) {
    try {
      const result = await request(() => window.desktopAPI.testRequest(activeConnection().id, version.fileName), '正在读取版本预览…');
      ui.previewContent.textContent = JSON.stringify(result.document, null, 2);
      ui.copyPreviewContentBtn.hidden = false;
      ui.previewModal.querySelector('.eyebrow').textContent = 'VERSION PREVIEW';
      ui.previewModal.querySelector('h2').textContent = `${version.version} · 配置预览`;
      openModal(ui.previewModal);
    } catch (error) { showError(null, error); }
  }

  async function requestVersion(version) {
    try {
      const result = await request(() => window.desktopAPI.testRequest(activeConnection().id, version.fileName), '正在测试版本请求…');
      ui.previewContent.textContent = JSON.stringify(result.document, null, 2);
      ui.copyPreviewContentBtn.hidden = false;
      ui.previewModal.querySelector('.eyebrow').textContent = 'VERSION REQUEST';
      ui.previewModal.querySelector('h2').textContent = `${version.version} · 请求结果`;
      openModal(ui.previewModal);
      showToast('版本请求成功');
    } catch (error) { showError(null, error); }
  }

  function applyRawConfig() {
    if (!state.current) return;
    try {
      const parsed = JSON.parse(ui.rawConfig.value);
      const reviewing = state.currentMetadata?.commonFileName && state.currentMetadata.status !== 'online';
      if (!parsed || typeof parsed !== 'object' || (Array.isArray(parsed) && !reviewing)) throw new Error(reviewing ? '内容需为套餐数组或包含 paylist 的对象' : '内容需为一个对象');
      state.current = Array.isArray(parsed) ? { paylist: parsed } : parsed;
      renderEditor();
      showToast('文本配置已应用');
    } catch (error) { showError(null, error); }
  }

  function clearRawConfig() {
    ui.rawConfig.value = '';
    showToast('直接配置已清空');
  }

  async function copyPreviewContent() {
    const content = ui.previewContent.textContent.trim();
    if (!content) return showError(null, new Error('当前没有可复制的内容'));
    try {
      await copyText(content);
      showToast('内容已复制');
    } catch (error) { showError(null, error); }
  }

  function previewCurrent() {
    if (!state.current) return;
    try {
      const document = normaliseDocument();
      ui.previewContent.textContent = JSON.stringify(document, null, 2);
      ui.copyPreviewContentBtn.hidden = false;
      ui.previewModal.querySelector('.eyebrow').textContent = 'PREVIEW';
      ui.previewModal.querySelector('h2').textContent = '配置预览';
      openModal(ui.previewModal);
    } catch (error) { showError(null, error); }
  }

  async function saveCurrentApp() {
    if (!state.current || !state.selectedPath || state.saving) return;
    try {
      const document = normaliseDocument();
      state.saving = true;
      ui.saveState.textContent = '保存中…';
      ui.saveState.className = 'save-state';
      ui.saveAppBottomBtn.disabled = true;
      const result = await request(() => window.desktopAPI.saveApp({
        connectionId: activeConnection().id,
        filePath: state.selectedPath,
        document,
        sha: state.currentSha,
        message: `更新应用配置 ${state.selectedPath}`,
        metadata: state.currentMetadata
      }), '正在保存配置…');
      state.currentSha = result.sha || state.currentSha;
      ui.saveState.textContent = '已保存';
      ui.saveState.className = 'save-state success';
      ui.editorMetaText.textContent = '已保存';
      showToast('配置已保存');
      await loadApps();
    } catch (error) {
      ui.saveState.textContent = '保存失败';
      ui.saveState.className = 'save-state error';
      showError(null, error);
    } finally { state.saving = false; ui.saveAppBottomBtn.disabled = false; }
  }

  async function handleConnectionSubmit(event) {
    event.preventDefault();
    ui.connectionError.textContent = '';
    try {
      const result = await request(() => window.desktopAPI.saveConnection({
        id: ui.connectionId.value || undefined,
        name: ui.connectionName.value,
        token: ui.connectionToken.value,
        repo: ui.connectionRepo.value
      }), '正在保存连接配置…');
      state.connections = result.state.connections;
      state.activeConnectionId = result.state.activeConnectionId;
      closeModal(ui.connectionModal);
      renderConnectionSelect();
      showAppsHome({ replaceRoute: true });
      await loadApps();
      showToast('连接配置已保存');
    } catch (error) { showError(ui.connectionError, error); }
  }

  async function deleteConnection() {
    const connection = state.connections.find((item) => item.id === ui.connectionId.value);
    if (!connection) return;
    if (!window.confirm(`确定删除“${connection.name}”的连接配置吗？本机保存的访问令牌会移除，远程应用配置不会被删除。`)) return;
    ui.deleteConnectionBtn.disabled = true;
    try {
      const saved = await request(() => window.desktopAPI.deleteConnection(connection.id), '正在删除连接配置…');
      state.connections = saved.connections;
      state.activeConnectionId = saved.activeConnectionId;
      state.selectedPath = null;
      state.current = null;
      state.currentMetadata = null;
      state.currentSha = null;
      renderConnectionSelect();
      showAppsHome({ replaceRoute: true });
      await loadApps();
      if (state.connections.length) closeModal(ui.connectionModal);
      else openConnectionModal();
      showToast('连接配置已删除');
    } catch (error) { showError(ui.connectionError, error); }
    finally { ui.deleteConnectionBtn.disabled = false; }
  }

  async function handleCreateApp(event) {
    event.preventDefault();
    ui.createAppError.textContent = '';
    const connection = activeConnection();
    if (!connection) { closeModal(ui.createAppModal); openConnectionModal(); return; }
    try {
      const result = await request(() => window.desktopAPI.createApp(connection.id, {
        name: ui.newAppName.value,
        packageName: ui.newAppPackage.value,
        appStoreUrl: ui.newAppStoreId.value,
        fileName: ui.newAppFileName.value,
        subjectId: selectedSubject()?.id
      }), '正在创建应用…');
      closeModal(ui.createAppModal);
      state.selectedPath = null;
      state.current = null;
      state.currentMetadata = null;
      state.currentSha = null;
      await loadApps();
      openApp(result.path);
      showToast('应用已创建');
    } catch (error) { showError(ui.createAppError, error); }
  }

  async function deleteCurrentApp() {
    if (!state.current || !state.selectedPath || state.saving) return;
    const appName = state.currentMetadata?.name || state.selectedPath;
    if (!window.confirm(`确定要删除“${appName}”吗？删除后会同步移除远程配置，无法在应用内撤销。`)) return;
    if (!window.confirm(`请再次确认：永久删除“${appName}”？此操作无法恢复。`)) return;
    try {
      state.saving = true;
      const connection = activeConnection();
      await request(() => window.desktopAPI.deleteApp(connection.id, state.selectedPath), '正在删除应用…');
      showToast('应用已删除');
      state.current = null;
      state.currentMetadata = null;
      state.currentSha = null;
      state.selectedPath = null;
      showAppsHome();
      await loadApps();
    } catch (error) { showError(null, error); }
    finally { state.saving = false; }
  }

  async function testRequest() {
    const connection = activeConnection();
    const requestedPath = state.selectedPath || ui.testRequestPath.value.trim();
    if (!connection) return showError(null, new Error('请先选择连接配置'));
    if (!requestedPath) return showError(null, new Error('请输入配置路径'));
    const filePath = requestedPath.toLowerCase().endsWith('.json') ? requestedPath : `${requestedPath}.json`;
    try {
      const result = await request(() => window.desktopAPI.testRequest(connection.id, filePath), '正在测试请求…');
      ui.previewContent.textContent = JSON.stringify(result.document, null, 2);
      ui.copyPreviewContentBtn.hidden = false;
      ui.previewModal.querySelector('.eyebrow').textContent = 'REQUEST RESULT';
      ui.previewModal.querySelector('h2').textContent = '测试请求结果';
      openModal(ui.previewModal);
      showToast('请求成功');
    } catch (error) { showError(null, error); }
  }

  function currentStoreReference() {
    const reference = window.desktopAPI.appStoreReference(ui.appStoreId.value);
    try {
      const previous = window.desktopAPI.appStoreReference(state.currentMetadata?.appStoreUrl);
      if (reference.appId && reference.appId === previous.appId) return previous;
    } catch { /* An old non-store URL can be replaced with a valid store ID. */ }
    return reference;
  }

  let fetchingStoreInfo = false;
  async function fetchStoreInfo(updateVersion = false) {
    if (fetchingStoreInfo || state.saving || !state.current) return;
    const connectionId = activeConnection()?.id;
    const filePath = state.selectedPath;
    const loadSequence = state.loadAppSequence;
    let reference;
    try {
      reference = currentStoreReference();
      if (!reference.appId) throw new Error('请输入商店 ID');
    } catch (error) {
      showError(null, error);
      ui.appStoreId.focus();
      return;
    }
    fetchingStoreInfo = true;
    ui.fetchStoreInfoBtn.disabled = true;
    ui.updateVersionBtn.disabled = true;
    ui.fetchStoreInfoBtn.textContent = '获取中…';
    try {
      await request(async () => {
        const result = await window.desktopAPI.lookupAppStoreVersion(reference.url);
        if (activeConnection()?.id !== connectionId || state.loadAppSequence !== loadSequence) return;
        if (currentStoreReference().appId !== reference.appId) throw new Error('商店 ID 已改变，请重新获取');
        const enteredPackage = ui.appPackageName.value.trim();
        if (enteredPackage && enteredPackage !== result.bundleId) throw new Error('商店 ID 与当前包名不一致，请确认后重试');
        const updates = await window.desktopAPI.saveAppStoreInfo(connectionId, filePath, reference.url, result);
        if (activeConnection()?.id !== connectionId || state.loadAppSequence !== loadSequence) return;
        Object.assign(state.currentMetadata, updates);
        const commonPath = state.commonFilePath || filePath;
        const app = state.apps.find((item) => (item.path || item.fileName || item.file) === commonPath);
        if (app) Object.assign(app, updates);
        if (!ui.appPackageName.value.trim()) ui.appPackageName.value = updates.packageName;
        ui.appStoreId.value = result.appId;
        renderAppList();
        window.appStoreConnect.renderDetail(state.currentMetadata);
        if (updateVersion) {
          if (!/^\d+(?:\.\d+){0,2}$/.test(result.version)) throw new Error('商店信息已保存，但未获取到有效版本号');
          ui.appVersion.value = result.version;
          showToast(`商店信息已保存，版本已更新为 ${result.version}，请保存配置`);
        } else showToast('商店信息已保存');
      }, '正在获取并保存商店信息…');
    } catch (error) { showError(null, error); }
    finally {
      fetchingStoreInfo = false;
      ui.fetchStoreInfoBtn.disabled = false;
      ui.updateVersionBtn.disabled = false;
      ui.fetchStoreInfoBtn.textContent = '获取';
    }
  }

  async function copyStoreLink() {
    try {
      const reference = currentStoreReference();
      if (!reference.appId) throw new Error('请输入商店 ID');
      await copyText(reference.url);
      showToast('商店链接已复制');
    } catch (error) { showError(null, error); }
  }

  function selectAccountApp() {
    if (!state.current || fetchingStoreInfo || state.saving) return;
    const connectionId = activeConnection()?.id;
    const sequence = state.loadAppSequence;
    const subjectId = ui.appSubjectSelect.value;
    void window.appStoreConnect.openAppPicker(subjectId, (app) => {
      if (activeConnection()?.id !== connectionId || state.loadAppSequence !== sequence || ui.appSubjectSelect.value !== subjectId) {
        showToast('当前应用或主体已改变，请重新选择 App', 'error');
        return;
      }
      ui.appStoreId.value = app.appId;
      ui.appPackageName.value = app.bundleId;
      ui.appStoreId.removeAttribute('aria-invalid');
      ui.appPackageName.removeAttribute('aria-invalid');
      ui.saveState.textContent = '待保存';
      ui.saveState.className = 'save-state';
      showToast('商店 ID 和包名已填充，请保存配置');
    });
  }

  function buildRequestUrl(connection, filePath) {
    const encodedPath = String(filePath).split('/').map((part) => encodeURIComponent(part)).join('/');
    return `https://api.github.com/repos/${connection.repo}/contents/${encodedPath}`;
  }

  async function copyText(value) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(value);
        return;
      } catch (_) { /* Some embedded WebViews deny clipboard writes. */ }
    }
    const helper = document.createElement('textarea');
    helper.value = value;
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    try {
      helper.focus();
      helper.select();
      if (!document.execCommand('copy')) throw new Error('复制失败');
    } finally { helper.remove(); }
  }

  async function copyConnectionKey() {
    const token = activeConnection()?.token;
    if (!token) return showError(null, new Error('当前连接没有访问令牌'));
    try {
      await copyText(token);
      showToast('访问令牌已复制');
    } catch (error) { showError(null, error); }
  }

  async function copyTestRequestUrl() {
    const connection = activeConnection();
    const filePath = state.selectedPath || ui.testRequestPath.value.trim();
    if (!connection) return showError(null, new Error('请先选择连接配置'));
    if (!filePath) return showError(null, new Error('当前没有配置路径'));
    const requestPath = filePath.toLowerCase().endsWith('.json') ? filePath : `${filePath}.json`;
    const fullUrl = buildRequestUrl(connection, requestPath);
    try {
      await copyText(fullUrl);
      showToast('第三方请求地址已复制');
    } catch (error) { showError(null, error); }
  }

  function addPay() {
    if (!state.current) return;
    syncFormToDocument();
    state.current.paylist.push({ name: '', payid: '', price: '', oldprice: '', tag: '', show: 1, default: state.current.paylist.length ? 0 : 1, index: 0, viptype: 1, tip: '', tip2: '' });
    renderPayList();
  }

  function addSwitch() {
    if (!state.current) return;
    syncFormToDocument();
    state.current.switch.push({ key: '', tip: '', type: 0, open: 0 });
    renderSwitchList();
  }

  function addOther() {
    if (!state.current) return;
    syncFormToDocument();
    state.current.other.push({ key: '', value: '', tip: '' });
    renderOtherList();
    ui.otherList.lastElementChild?.querySelector('input')?.focus();
  }

  function setAllSwitches(open) {
    $$('.switch-row [data-toggle="switch"]').forEach((button) => {
      setToggleButton(button, open ? 1 : 0, '开启', '关闭');
    });
  }

  function openPayEditor(index) {
    syncFormToDocument();
    const item = state.current?.paylist?.[index];
    if (!item) return;
    ui.payEditError.textContent = '';
    ui.payEditIndex.value = index;
    ui.payEditName.value = item.name ?? '';
    ui.payEditPayid.value = item.payid ?? '';
    ui.payEditTag.value = item.tag ?? '';
    ui.payEditPrice.value = item.price ?? '';
    ui.payEditOldprice.value = item.oldprice ?? '';
    ui.payEditPlanIndex.value = item.index ?? 0;
    setToggleButton(ui.payEditShowToggle, item.show ?? 1, '显示', '隐藏');
    setToggleButton(ui.payEditDefaultToggle, item.default ?? 0, '是', '否');
    ui.payEditViptype.value = String(item.viptype ?? 1);
    ui.payEditTip.value = item.tip ?? '';
    ui.payEditTip2.value = item.tip2 ?? '';
    openModal(ui.payEditModal);
  }

  function handlePayEditSubmit(event) {
    event.preventDefault();
    ui.payEditError.textContent = '';
    try {
      const index = Number(ui.payEditIndex.value);
      const current = state.current.paylist[index] || {};
      const updated = validatePayItem({
        ...current,
        name: ui.payEditName.value.trim(),
        payid: ui.payEditPayid.value.trim(),
        tag: ui.payEditTag.value.trim(),
        price: ui.payEditPrice.value.trim(),
        oldprice: ui.payEditOldprice.value.trim(),
        index: ui.payEditPlanIndex.value.trim(),
        show: Number(ui.payEditShowToggle.dataset.value) === 1 ? 1 : 0,
        default: Number(ui.payEditDefaultToggle.dataset.value) === 1 ? 1 : 0,
        viptype: Number(ui.payEditViptype.value),
        tip: ui.payEditTip.value.trim(),
        tip2: ui.payEditTip2.value.trim()
      });
      if (updated.default === 1) {
        state.current.paylist = state.current.paylist.map((item, itemIndex) => ({ ...item, default: itemIndex === index ? 1 : 0 }));
      }
      state.current.paylist[index] = updated;
      renderPayList();
      closeModal(ui.payEditModal);
      showToast('套餐已更新，请保存配置');
    } catch (error) { showError(ui.payEditError, error); }
  }

  function handlePayAction(event) {
    const toggle = event.target.closest('[data-pay-toggle]');
    if (toggle) {
      const row = toggle.closest('[data-pay-index]');
      if (!row) return;
      const index = Number(row.dataset.payIndex);
      const next = Number(toggle.dataset.value) === 1 ? 0 : 1;
      setToggleButton(toggle, next, toggle.dataset.onText || '是', toggle.dataset.offText || '否');
      syncFormToDocument();
      if (toggle.dataset.payToggle === 'default' && next === 1) {
        state.current.paylist = state.current.paylist.map((item, itemIndex) => ({ ...item, default: itemIndex === index ? 1 : 0 }));
        renderPayList();
      }
      return;
    }
    const button = event.target.closest('[data-pay-action]');
    if (!button) return;
    const row = button.closest('[data-pay-index]');
    if (!row) return;
    syncFormToDocument();
    const index = Number(row.dataset.payIndex);
    const action = button.dataset.payAction;
    if (action === 'edit') { openPayEditor(index); return; }
    if (action === 'delete') state.current.paylist.splice(index, 1);
    if (action === 'up' && index > 0) [state.current.paylist[index - 1], state.current.paylist[index]] = [state.current.paylist[index], state.current.paylist[index - 1]];
    if (action === 'down' && index < state.current.paylist.length - 1) [state.current.paylist[index + 1], state.current.paylist[index]] = [state.current.paylist[index], state.current.paylist[index + 1]];
    renderPayList();
  }

  function handleSwitchAction(event) {
    const button = event.target.closest('[data-switch-action]');
    if (!button) return;
    const row = button.closest('[data-switch-index]');
    if (!row) return;
    syncFormToDocument();
    const index = Number(row.dataset.switchIndex);
    const action = button.dataset.switchAction;
    if (action === 'delete') state.current.switch.splice(index, 1);
    if (action === 'up' && index > 0) [state.current.switch[index - 1], state.current.switch[index]] = [state.current.switch[index], state.current.switch[index - 1]];
    if (action === 'down' && index < state.current.switch.length - 1) [state.current.switch[index + 1], state.current.switch[index]] = [state.current.switch[index], state.current.switch[index + 1]];
    renderSwitchList();
  }

  function handleOtherAction(event) {
    const button = event.target.closest('[data-other-action="delete"]');
    if (!button) return;
    const row = button.closest('[data-other-index]');
    if (!row) return;
    syncFormToDocument();
    state.current.other.splice(Number(row.dataset.otherIndex), 1);
    renderOtherList();
  }

  function handleToggleClick(event) {
    const button = event.target.closest('[data-toggle], [data-pay-toggle]');
    if (!button) return;
    if (button.matches('[data-pay-toggle]')) return;
    const next = Number(button.dataset.value) === 1 ? 0 : 1;
    setToggleButton(button, next, button.dataset.onText || '开启', button.dataset.offText || '关闭');
  }

  function sanitiseInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.id === 'appVersion') target.value = target.value.replace(/[^0-9.]/g, '');
    if (target.matches('[data-pay-field="payid"]')) target.value = target.value.replace(/[^A-Za-z0-9.]/g, '');
    if (target.matches('[data-pay-field="price"], [data-pay-field="oldprice"]')) target.value = target.value.replace(/[^0-9.]/g, '');
    if (target.matches('[data-switch-field="key"]')) {
      target.value = target.value.replace(/[^A-Za-z0-9_-]/g, '');
      markDuplicateSwitchKeys();
    }
    if (target.id === 'payEditPayid') target.value = target.value.replace(/[^A-Za-z0-9.]/g, '');
    if (target.matches('#payEditPrice, #payEditOldprice')) target.value = target.value.replace(/[^0-9.]/g, '');
    if (target.id === 'payEditPlanIndex') target.value = target.value.replace(/[^0-9]/g, '');
    if (state.validationAttempted && target.matches('[data-required-field], #appVersion')) {
      refreshRequiredFields();
      markDuplicateSwitchKeys();
      updateInvalidTabs();
    }
  }

  async function init() {
    try {
      const saved = await window.desktopAPI.getState();
      state.connections = saved.connections || [];
      state.activeConnectionId = saved.activeConnectionId || state.connections[0]?.id || null;
      renderConnectionSelect();
      const localPath = await window.desktopAPI.getUserDataPath();
      ui.localPath.textContent = localPath;
      if (state.connections.length) {
        await loadApps();
        const requestedPath = appPathFromHash();
        if (requestedPath && state.apps.some((app) => app.path === requestedPath)) openApp(requestedPath, { replaceRoute: true });
        else if (requestedPath) clearAppRoute(true);
      } else { renderAppList(); setDetailPage(false); setEditorVisible(false); openConnectionModal(); }
    } catch (error) { showError(null, error); }
  }

  ui.connectionSelect.addEventListener('change', async () => {
    try {
      const saved = await request(() => window.desktopAPI.activateConnection(ui.connectionSelect.value), '正在切换连接…');
      state.connections = saved.connections;
      state.activeConnectionId = saved.activeConnectionId;
      state.activeSubjectId = null;
      showAppsHome({ replaceRoute: true });
      renderConnectionSelect(); await loadApps();
    } catch (error) { showError(null, error); }
  });
  ui.manageConnectionsBtn.addEventListener('click', () => openConnectionModal(activeConnection()));
  ui.openAgreementsBtn.addEventListener('click', openAgreements);
  ui.subjectSelect.addEventListener('change', async () => {
    state.activeSubjectId = ui.subjectSelect.value || null;
    showAppsHome({ replaceRoute: true });
    renderAppList();
    await loadApps();
  });
  ui.manageSubjectsBtn.addEventListener('click', () => openSubjectModal(selectedSubject() || state.subjects[0] || null));
  ui.generateDefaultAgreementsBtn.addEventListener('click', generateDefaultAgreements);
  ui.syncSubjectBtn.addEventListener('click', syncSubjectConfig);
  ui.newSubjectBtn.addEventListener('click', () => openSubjectModal());
  ui.subjectForm.addEventListener('submit', handleSubjectSubmit);
  ui.subjectForm.addEventListener('click', handleAgreementAction);
  ui.agreementUrlForm.addEventListener('submit', saveAgreementUrlEditor);
  ui.agreementEditorForm.addEventListener('submit', saveAgreementEditor);
  ui.agreementEditorToolbar.addEventListener('mousedown', (event) => { if (event.target.closest('button')) event.preventDefault(); });
  ui.agreementEditorToolbar.addEventListener('click', handleAgreementEditorToolbar);
  ui.deleteConnectionBtn.addEventListener('click', deleteConnection);
  ui.newConnectionBtn.addEventListener('click', () => openConnectionModal());
  window.appStoreConnect.bind({
    connection: activeConnection,
    apps: () => state.apps,
    subjects: () => state.subjects,
    subjectId: () => state.activeSubjectId,
    renderList: renderAppList,
    notify: showToast,
    openApp: (path) => openApp(path)
  });
  ui.refreshAppsBtn.addEventListener('click', () => loadApps());
  ui.appList.addEventListener('click', (event) => { const item = event.target.closest('[data-app-path]'); if (item) openApp(item.dataset.appPath); });
  ui.backToAppsBtn.addEventListener('click', () => showAppsHome());
  ui.toggleEditorFooterBtn.addEventListener('click', toggleEditorFooter);
  ui.toggleAppListBtn.addEventListener('click', () => setAppListExpanded(ui.appListPanel.hidden));
  ui.editorSections.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-section]');
    if (tab) activateSection(tab.dataset.section);
  });
  ui.editorSections.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const tabs = [...ui.editorSections.querySelectorAll('[data-section]')];
    const current = tabs.indexOf(document.activeElement);
    if (current < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
      : (current + (['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1) + tabs.length) % tabs.length;
    activateSection(tabs[next].dataset.section, true);
  });
  ui.createAppBtn.addEventListener('click', openCreateModal);
  ui.welcomeCreateBtn.addEventListener('click', openCreateModal);
  ui.createVersionBtn.addEventListener('click', openCreateVersionModal);
  ui.syncVersionsBtn.addEventListener('click', syncAllVersions);
  ui.createVersionForm.addEventListener('submit', handleCreateVersion);
  ui.versionList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-version-action]');
    const row = event.target.closest('[data-version-file]');
    if (!button || !row) return;
    const versions = Array.isArray(state.currentMetadata?.versions) ? state.currentMetadata.versions : [];
    const version = versions.find((item) => item.fileName === row.dataset.versionFile);
    if (!version) return;
    const action = button.dataset.versionAction;
    if (action === 'edit') loadVersion(version.fileName);
    if (action === 'preview') previewVersion(version);
    if (action === 'request') requestVersion(version);
    if (action === 'status') toggleVersionStatus(version);
    if (action === 'delete') deleteVersion(version);
  });
  ui.deleteAppBtn.addEventListener('click', deleteCurrentApp);
  ui.saveAppBottomBtn.addEventListener('click', saveCurrentApp);
  ui.updateVersionBtn.addEventListener('click', () => void fetchStoreInfo(true));
  ui.fetchStoreInfoBtn.addEventListener('click', () => void fetchStoreInfo());
  $('#selectAccountAppBtn').addEventListener('click', selectAccountApp);
  ui.copyStoreLinkBtn.addEventListener('click', copyStoreLink);
  ui.addPayBtn.addEventListener('click', addPay);
  ui.addSwitchBtn.addEventListener('click', addSwitch);
  ui.addOtherBtn.addEventListener('click', addOther);
  ui.enableAllSwitchBtn.addEventListener('click', () => setAllSwitches(true));
  ui.disableAllSwitchBtn.addEventListener('click', () => setAllSwitches(false));
  ui.applyRawConfigBtn.addEventListener('click', applyRawConfig);
  ui.clearRawConfigBtn.addEventListener('click', clearRawConfig);
  ui.previewBtn.addEventListener('click', previewCurrent);
  ui.testRequestBtn.addEventListener('click', testRequest);
  ui.copyPreviewContentBtn.addEventListener('click', copyPreviewContent);
  ui.testRequestPath.addEventListener('click', copyTestRequestUrl);
  ui.toggleRequestPathBtn.addEventListener('click', toggleRequestPath);
  ui.copyConnectionKeyBtn.addEventListener('click', copyConnectionKey);
  ui.payList.addEventListener('click', handlePayAction);
  ui.payEditForm.addEventListener('submit', handlePayEditSubmit);
  ui.switchList.addEventListener('click', handleSwitchAction);
  ui.otherList.addEventListener('click', handleOtherAction);
  document.addEventListener('click', handleToggleClick);
  document.addEventListener('input', sanitiseInput);
  ui.formGrid.addEventListener('change', (event) => {
    if (state.validationAttempted && event.target.matches('[data-required-field], #appVersion')) {
      refreshRequiredFields();
      markDuplicateSwitchKeys();
      updateInvalidTabs();
    }
  });
  ui.connectionForm.addEventListener('submit', handleConnectionSubmit);
  ui.createAppForm.addEventListener('submit', handleCreateApp);
  ui.importConnectionsBtn.addEventListener('click', async () => {
    try { const result = await request(() => window.desktopAPI.importConnections(), '正在导入连接配置…'); if (!result.canceled) { state.connections = result.state.connections; state.activeConnectionId = result.state.activeConnectionId; state.activeSubjectId = null; showAppsHome({ replaceRoute: true }); renderConnectionSelect(); await loadApps(); showToast('配置已导入'); } } catch (error) { showError(ui.connectionError, error); }
  });
  ui.exportConnectionsBtn.addEventListener('click', async () => { try { const result = await request(() => window.desktopAPI.exportConnections(), '正在导出连接配置…'); if (!result.canceled) showToast('配置已导出'); } catch (error) { showError(null, error); } });
  document.addEventListener('click', (event) => { const close = event.target.closest('[data-close-modal]'); if (close) closeModal(document.getElementById(close.dataset.closeModal)); });
  $$('.modal-backdrop').forEach((backdrop) => backdrop.addEventListener('click', (event) => {
    if (event.target !== backdrop || !state.connections.length) return;
    closeModal(backdrop);
  }));

  window.addEventListener('popstate', () => {
    const requestedPath = appPathFromHash();
    if (!requestedPath) return showAppsHome({ replaceRoute: true });
    if (state.apps.some((app) => app.path === requestedPath)) openApp(requestedPath, { replaceRoute: true });
    else showAppsHome({ replaceRoute: true });
  });

  init();
})();
