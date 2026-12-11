/* Manual GitHub Actions queries; Apple credentials stay in each subject's GitHub Environment. */
(() => {
  'use strict';
  const WORKFLOW = 'config-platform-appstore-status.yml';
  const SCRIPT = '.github/scripts/config_platform_appstore.py';
  const snapshots = new Map();
  let context;
  let detailApp;
  let fetching = false;
  const hydration = new Map();
  const catalogCache = new Map();
  const mediaCache = new Map();
  const changeCache = new Map();
  const CATALOG_CACHE_PREFIX = 'config-platform.asc-catalog.v1:';
  let cacheWarningShown = false;
  const $ = (id) => document.getElementById(id);
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  const states = {
    PREPARE_FOR_SUBMISSION: '准备提交', READY_FOR_REVIEW: '准备审核', WAITING_FOR_REVIEW: '等待审核',
    IN_REVIEW: '正在审核中', REJECTED: '已拒绝', METADATA_REJECTED: '已拒绝',
    DEVELOPER_REJECTED: '开发者撤回', PENDING_DEVELOPER_RELEASE: '等待开发者发布',
    PENDING_APPLE_RELEASE: '等待 Apple 发布', PROCESSING_FOR_APP_STORE: '正在处理上架',
    PROCESSING_FOR_DISTRIBUTION: '正在处理分发', READY_FOR_SALE: '已上线', READY_FOR_DISTRIBUTION: '已上线',
    REMOVED_FROM_SALE: '已下架', DEVELOPER_REMOVED_FROM_SALE: '开发者已下架', INVALID_BINARY: '构建版本无效',
    WAITING_FOR_EXPORT_COMPLIANCE: '等待出口合规', PENDING_CONTRACT: '等待协议生效', ACCEPTED: '审核通过',
    REPLACED_WITH_NEW_VERSION: '已被新版本替代', NOT_APPLICABLE: '不适用', UNKNOWN: '未知状态'
  };
  const basePath = (app) => app?.commonFileName || app?.fileName || app?.path || '';
  const repository = (connection = context.connection()) => String(connection?.repo || '').toLowerCase();
  const snapshotKey = (app, repo = repository()) => `${repo}:${basePath(app)}`;
  const environment = (app) => context.subjects().find((subject) => subject.id === app?.subjectId)?.appStoreConnect?.environment || '';
  const identityMatches = (app, item) => item && item.subjectId === (app.subjectId || '') && item.environment === environment(app) && item.packageName === (app.packageName || '').trim() && item.appStoreUrl === (app.appStoreUrl || '').trim();
  const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');
  const decode = (value) => new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\s/g, '')), (character) => character.charCodeAt(0)));
  const encode = (value) => {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    return btoa(binary);
  };

  const catalogKey = (connection, subjectId, environment) => CATALOG_CACHE_PREFIX + JSON.stringify([repository(connection), subjectId, environment]);
  const imageUrl = (value) => {
    try { const url = new URL(value); return url.protocol === 'https:' && url.hostname.endsWith('.mzstatic.com') ? url.href : ''; }
    catch { return ''; }
  };
  const catalogApps = (apps) => (Array.isArray(apps) ? apps : []).filter((app) => app && /^\d+$/.test(app.appId) && typeof app.bundleId === 'string' && app.bundleId).map((app) => ({ appId: String(app.appId), bundleId: app.bundleId, name: String(app.name || app.appId), iconUrl: imageUrl(app.iconUrl) }));

  function cachedCatalog(connection, subjectId, environment) {
    const key = catalogKey(connection, subjectId, environment);
    if (catalogCache.has(key)) return catalogCache.get(key);
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved?.subjectId === subjectId && saved.environment === environment && saved.checkedAt && Array.isArray(saved.apps)) {
        saved.apps = catalogApps(saved.apps);
        catalogCache.set(key, saved);
        return saved;
      }
    } catch { /* A missing or damaged local entry can be fetched again. */ }
    return null;
  }

  function rememberCatalog(connection, result) {
    if (!result?.subjectId || !result.environment || !result.checkedAt || !Array.isArray(result.apps)) return null;
    const previous = cachedCatalog(connection, result.subjectId, result.environment);
    if (previous && Date.parse(previous.lastAttemptAt || previous.checkedAt) > Date.parse(result.lastAttemptAt || result.checkedAt)) return previous;
    const keepPrevious = result.error && previous && Date.parse(previous.checkedAt) > Date.parse(result.checkedAt);
    const saved = { subjectId: result.subjectId, environment: result.environment, checkedAt: keepPrevious ? previous.checkedAt : result.checkedAt, lastAttemptAt: result.lastAttemptAt || result.checkedAt, error: result.error || '', apps: keepPrevious ? previous.apps : catalogApps(result.apps) };
    const key = catalogKey(connection, saved.subjectId, saved.environment);
    catalogCache.set(key, saved);
    try { localStorage.setItem(key, JSON.stringify(saved)); }
    catch {
      if (!cacheWarningShown) {
        cacheWarningShown = true;
        context.notify('浏览器本地存储不可用，账号应用列表暂存于本次页面', 'error');
      }
    }
    return saved;
  }

  function applyCatalogs(connection, catalogs) {
    for (const result of Object.values(catalogs || {})) {
      const saved = rememberCatalog(connection, result);
      if (saved && picker && !picker.loading && repository(picker.connection) === repository(connection) && picker.subjectId === saved.subjectId && picker.environment === saved.environment) {
        Object.assign(picker, { apps: saved.apps, checkedAt: saved.checkedAt, lastError: saved.error, loaded: true });
        renderAccountApps();
      }
    }
    if (repository(connection) === repository()) context.renderList();
  }

  async function github(connection, method, path, body) {
    let response;
    try {
      response = await fetch(`https://api.github.com/repos/${connection.repo}${path}`, {
        method, cache: 'no-store', signal: AbortSignal.timeout(30000),
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${connection.token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch { throw new Error('连接 GitHub 失败，请检查网络后重试'); }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(response.status === 403 ? 'GitHub 权限不足：查询需要 Actions 读写，安装流程还需要 Workflows 和 Contents 写入权限' : payload.message || `GitHub 请求失败 (${response.status})`);
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  async function file(connection, path) {
    try { return await github(connection, 'GET', `/contents/${encodePath(path)}`); }
    catch (error) { if (error.status === 404) return null; throw error; }
  }

  function value(app) {
    if (!app?.subjectId) return { label: '未分配主体', tone: 'muted' };
    const saved = snapshots.get(snapshotKey(app));
    const status = identityMatches(app, saved) ? saved : null;
    if (status?.data) {
      const release = status.data.release;
      const latestState = status.data.latest?.state;
      const submission = latestState === 'PREPARE_FOR_SUBMISSION'
        ? { label: '准备提交', tone: 'preparing' }
        : latestState === 'IN_REVIEW'
          ? { label: '正在审核中', tone: 'reviewing' }
          : ['REJECTED', 'METADATA_REJECTED'].includes(latestState)
            ? { label: '已拒绝', tone: 'warning' }
            : null;
      return {
        ...status,
        label: release === 'online' ? '已上线' : release === 'removed' ? '已下架' : release === 'unreleased' ? submission?.label || '未上线' : '状态未知',
        tone: release === 'online' ? 'online' : release === 'removed' ? 'offline' : release === 'unreleased' ? submission?.tone || 'offline' : 'muted'
      };
    }
    if (status?.error) return { ...status, label: '获取失败', tone: 'warning' };
    if (!environment(app)) return { label: '未配置账号', tone: 'muted' };
    if (!app.packageName && !app.appStoreUrl) return { label: '缺少应用标识', tone: 'muted' };
    return { label: fetching ? '获取中…' : '尚未获取', tone: 'muted' };
  }

  function listMarkup(app) {
    const status = value(app);
    const title = status.error || (status.data ? `App Store Connect · ${new Date(status.data.checkedAt).toLocaleString()}` : status.label);
    const latest = status.data?.latest;
    const previous = status.data?.previous;
    const versionMarkup = latest ? `<span class="asc-version-statuses"><span><b>最新</b> ${escape(latest.version || '—')} · ${escape(states[latest.state] || latest.state || '未知状态')}</span>${previous ? `<span><b>上个</b> ${escape(previous.version || '—')} · ${escape(states[previous.state] || previous.state || '未知状态')}</span>` : ''}</span>` : '';
    return `<span class="asc-list-status ${status.tone}" title="${escape(title)}">${escape(status.label)}${status.error && status.data ? ' · 更新失败' : ''}</span>${versionMarkup}`;
  }

  function renderTotals() {
    let online = 0;
    let offline = 0;
    let preparing = 0;
    let reviewing = 0;
    let rejected = 0;
    if (context.connection()) {
      for (const app of context.apps()) {
        const status = value(app);
        const release = status.data?.release;
        if (release === 'online') online += 1;
        else if (release === 'removed' || release === 'unreleased') offline += 1;
        const state = status.data?.latest?.state;
        if (state === 'PREPARE_FOR_SUBMISSION') preparing += 1;
        else if (state === 'IN_REVIEW') reviewing += 1;
        else if (['REJECTED', 'METADATA_REJECTED'].includes(state)) rejected += 1;
      }
    }
    $('headerOnlineCount').textContent = String(online);
    $('headerOfflineCount').textContent = String(offline);
    $('headerPreparingCount').textContent = String(preparing);
    $('headerReviewingCount').textContent = String(reviewing);
    $('headerRejectedCount').textContent = String(rejected);
  }

  function iconMarkup(app) {
    const status = value(app);
    let icon = imageUrl(status.data?.iconUrl) || imageUrl(cachedMedia(app)?.iconUrl);
    if (!icon && app?.subjectId) {
      const catalog = cachedCatalog(context.connection(), app.subjectId, environment(app));
      let appId = '';
      try { appId = window.desktopAPI.appStoreReference(app.appStoreUrl).appId; } catch { /* Bundle ID can still match. */ }
      icon = catalog?.apps.find((item) => appId ? item.appId === appId : item.bundleId === app.packageName)?.iconUrl || '';
    }
    return `<span class="file-icon app-logo" aria-hidden="true">${icon ? `<img src="${escape(icon)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ''}</span>`;
  }

  function renderDetail(app) {
    detailApp = app;
    const element = $('ascAppStatus');
    element.hidden = !app;
    if (!app) return;
    const status = value(app);
    const latest = status.data?.latest;
    const previous = status.data?.previous;
    const live = status.data?.live;
    const rejected = latest && ['REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'].includes(latest.state);
    element.innerHTML = `<div class="asc-status-heading"><div class="asc-detail-identity">${iconMarkup(app)}<h4>App Store Connect</h4></div><button type="button" class="text-button" id="refreshAscStatus" ${fetching ? 'disabled' : ''}>${fetching ? '获取中…' : '获取审核状态'}</button></div>
      <dl class="asc-status-values"><div><dt>上线状态</dt><dd class="${status.tone}">${escape(status.label)}</dd></div><div><dt>线上版本</dt><dd>${escape(live?.version || '—')}</dd></div><div><dt>最新版本</dt><dd>${escape(latest?.version || '—')}</dd></div><div><dt>最新状态</dt><dd class="${rejected ? 'warning' : ''}">${escape(latest ? states[latest.state] || latest.state : status.data ? '尚无 iOS 版本' : '—')}</dd></div><div><dt>上个版本</dt><dd>${escape(previous?.version || '—')}</dd></div><div><dt>上个状态</dt><dd>${escape(previous ? states[previous.state] || previous.state : '—')}</dd></div></dl>
      ${status.data ? `<p class="asc-update-time">${escape(new Date(status.data.checkedAt).toLocaleString())} 更新</p>` : ''}
      ${status.error ? `<p class="asc-status-error" role="alert">${escape(status.error)}${status.data ? '，当前保留上次查询结果' : ''}</p>` : !environment(app) ? '<p class="asc-update-time">在主体设置中填写 GitHub Environment</p>' : ''}`;
    renderMedia(app);
  }

  function reviewHistory(app) {
    const status = value(app);
    const records = Array.isArray(status.data?.history) && status.data.history.length
      ? status.data.history
      : [status.data?.latest, status.data?.previous].filter(Boolean);
    $('reviewHistoryTitle').textContent = `${app?.name || '当前 App'} · 审核历史`;
    $('reviewHistoryList').innerHTML = records.length ? records.map((record, index) => `<article class="review-history-item"><div class="review-history-heading"><strong>${index === 0 ? '当前版本' : '上一个版本'} · ${escape(record.version || '未知版本')}</strong><span class="asc-history-state">${escape(states[record.state] || record.state || '未知状态')}</span></div><time>记录时间：${escape(record.createdDate ? new Date(record.createdDate).toLocaleString() : '—')}</time></article>`).join('') : '<p class="asc-update-time">暂无审核记录，请先获取审核状态。</p>';
    $('reviewHistoryDialog').showModal();
  }

  function repaint() {
    context.renderList();
    if (detailApp) renderDetail(detailApp);
  }

  function applyResults(connection, result) {
    for (const [path, item] of Object.entries(result.apps || {})) {
      snapshots.set(`${repository(connection)}:${path}`, item);
      const app = context.apps().find((candidate) => basePath(candidate) === path);
      const media = item?.data?.media;
      if (app && media && Array.isArray(media.images)) {
        const key = mediaKey(app, connection);
        const saved = { ...media, images: media.images.filter((image) => imageUrl(image?.url)) };
        mediaCache.set(key, saved);
        saveLocal(key, saved);
      }
    }
    applyCatalogs(connection, result.catalogs);
    if (Array.isArray(result.changes)) applyChanges(connection, result.changes);
    if (repository(connection) === repository()) repaint();
  }

  function storedJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || 'null') || fallback; } catch { return fallback; }
  }

  function saveLocal(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Keep the in-memory result available. */ }
  }

  const changesKey = (repo = repository()) => `config-platform.asc-changes.v1:${repo}`;
  const readChangesKey = () => `config-platform.asc-changes-read.v1:${repository()}`;

  function currentChanges() {
    if (!context.connection()) return [];
    const repo = repository();
    if (!changeCache.has(repo)) changeCache.set(repo, storedJson(changesKey(repo), []));
    return changeCache.get(repo).filter((event) => event.type === 'online-count' || context.apps().some((app) => basePath(app) === event.path && app.subjectId === event.subjectId && environment(app) === event.environment));
  }

  function applyChanges(connection, changes) {
    if (!Array.isArray(changes)) return;
    const repo = repository(connection);
    const previous = changeCache.get(repo) || storedJson(changesKey(repo), []);
    const combined = new Map(previous.map((event) => [event.id, event]));
    for (const event of changes) if (event && typeof event.id === 'string' && ['online-count', 'review'].includes(event.type)) combined.set(event.id, event);
    const events = [...combined.values()].sort((a, b) => String(a.checkedAt).localeCompare(String(b.checkedAt))).slice(-200);
    changeCache.set(repo, events);
    saveLocal(changesKey(repo), events);
    if (repo === repository()) renderChanges();
  }

  function renderChanges() {
    const events = currentChanges();
    const read = new Set(storedJson(readChangesKey(), []));
    const unread = events.filter((event) => !read.has(event.id)).length;
    $('statusChangesCount').hidden = !unread;
    $('statusChangesCount').textContent = String(unread);
    $('openStatusChangesBtn').classList.toggle('has-unread', unread > 0);
    $('openStatusChangesBtn').setAttribute('aria-label', unread ? `${unread} 条未读状态变化` : '查看状态变化');
    $('statusChangesList').innerHTML = events.length ? [...events].reverse().map((event) => {
      const message = event.type === 'online-count' ? `已上线数量：${event.before} → ${event.after}` : `${event.name}：${states[event.before] || event.before} → ${states[event.after] || event.after}`;
      return `<article class="status-change-item ${read.has(event.id) ? '' : 'unread'}"><strong>${escape(message)}</strong><time>${escape(new Date(event.checkedAt).toLocaleString())}</time>${event.path ? `<button type="button" class="text-button" data-change-path="${escape(event.path)}">查看应用</button>` : ''}</article>`;
    }).join('') : '<p class="asc-update-time">暂无状态变化</p>';
  }

  const mediaKey = (app, connection = context.connection()) => `config-platform.asc-media.v1:${JSON.stringify([repository(connection), basePath(app), app.subjectId || '', environment(app), app.packageName || '', app.appStoreUrl || ''])}`;
  let mediaFetching = false;

  function cachedMedia(app) {
    const key = mediaKey(app);
    if (!mediaCache.has(key)) {
      const saved = storedJson(key, null);
      if (saved) mediaCache.set(key, saved);
    }
    return mediaCache.get(key);
  }

  function renderMedia(app) {
    const button = $('fetchAppMediaBtn');
    const filters = $('appMediaFilters');
    const localeSelect = $('appMediaLocale');
    const deviceSelect = $('appMediaDevice');
    if (!app) {
      $('appMediaGallery').innerHTML = '';
      $('appMediaMessage').textContent = '';
      filters.hidden = true;
      return;
    }
    button.disabled = mediaFetching;
    button.textContent = mediaFetching ? '获取中…' : '获取宣传图';
    const saved = cachedMedia(app);
    if (!mediaFetching) $('appMediaMessage').textContent = saved ? `${saved.images.length} 张 · ${new Date(saved.checkedAt).toLocaleString()} 更新` : '';
    const images = Array.isArray(saved?.images) ? saved.images : [];
    const locales = [...new Set(images.map((item) => String(item.locale || '').trim()).filter(Boolean))].sort();
    const devices = [...new Set(images.map((item) => String(item.device || '').trim()).filter(Boolean))].sort();
    const previousLocale = localeSelect.value;
    const previousDevice = deviceSelect.value;
    localeSelect.innerHTML = '<option value="">全部语言</option>' + locales.map((locale) => `<option value="${escape(locale)}">${escape(locale)}</option>`).join('');
    deviceSelect.innerHTML = '<option value="">全部设备</option>' + devices.map((device) => `<option value="${escape(device)}">${escape(device)}</option>`).join('');
    localeSelect.value = locales.includes(previousLocale) ? previousLocale : '';
    deviceSelect.value = devices.includes(previousDevice) ? previousDevice : '';
    filters.hidden = images.length === 0;
    const visibleImages = images.filter((item) => (!localeSelect.value || item.locale === localeSelect.value) && (!deviceSelect.value || item.device === deviceSelect.value));
    $('appMediaGallery').innerHTML = visibleImages.map((item) => {
      const url = imageUrl(item.url);
      if (!url) return '';
      const index = images.indexOf(item);
      return `<figure class="app-media-item"><a href="${escape(url)}" target="_blank" rel="noopener noreferrer" aria-label="查看宣传图"><img src="${escape(url)}" alt="${escape(item.device || '应用')} 宣传图" loading="lazy" referrerpolicy="no-referrer" /></a><figcaption><span>${escape(item.device || '')} ${escape(item.locale || '')}</span><button type="button" class="text-button" data-download-media="${index}">下载</button></figcaption></figure>`;
    }).join('');
  }

  async function fetchMedia() {
    if (mediaFetching || !detailApp) return;
    const app = { ...detailApp };
    const connection = { ...context.connection() };
    if (!connection.repo || !environment(app)) return context.notify('请先保存应用的主体账号配置', 'error');
    const key = mediaKey(app, connection);
    const current = () => detailApp && mediaKey(detailApp) === key;
    let runUrl = `https://github.com/${connection.repo}/actions/workflows/${WORKFLOW}`;
    mediaFetching = true;
    renderMedia(app);
    $('appMediaMessage').textContent = '正在获取宣传图…';
    const progress = (message) => {
      if (!current()) return;
      $('appMediaMessage').replaceChildren(document.createTextNode(message + ' '));
      const link = document.createElement('a');
      link.href = runUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = '查看 Action';
      $('appMediaMessage').appendChild(link);
    };
    let errorMessage = '';
    try {
      await ensureWorkflow(connection);
      const info = await github(connection, 'GET', '');
      const requestId = crypto.randomUUID();
      await github(connection, 'POST', `/actions/workflows/${WORKFLOW}/dispatches`, {
        ref: info.default_branch, inputs: { request_id: requestId, targets: JSON.stringify([basePath(app)]), mode: 'media' }
      });
      const started = Date.now();
      progress('正在排队获取宣传图…');
      while (Date.now() - started < 20 * 60 * 1000) {
        await delay(6000);
        const result = await file(connection, `.appstore-connect/media/runs/${requestId}.json`);
        if (result?.content) {
          const payload = JSON.parse(decode(result.content));
          const item = payload.apps?.[basePath(app)];
          if (payload.requestId !== requestId || !identityMatches(app, item)) throw new Error('应用或账号配置已改变，请重新获取宣传图');
          if (item.error || !item.data) throw new Error(item.error || '未获取到宣传图');
          const saved = { ...item.data, images: (item.data.images || []).filter((image) => imageUrl(image.url)) };
          mediaCache.set(key, saved);
          saveLocal(key, saved);
          if (repository(connection) === repository()) repaint();
          if (!saved.images.length) errorMessage = '当前应用没有可获取的商店截图';
          return;
        }
        const runs = await github(connection, 'GET', `/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&per_page=50`);
        const run = runs.workflow_runs?.find((item) => item.display_title === `App Store status · ${requestId}`);
        if (run) {
          runUrl = run.html_url;
          if (run.status === 'completed' && run.conclusion !== 'success') throw new Error(`获取失败（${run.conclusion}），请查看 Action`);
          progress(run.status === 'waiting' ? '等待账号 Environment 审批' : run.status === 'queued' ? '正在排队获取宣传图…' : '正在获取宣传图…');
        }
      }
      throw new Error('宣传图获取超时，请查看 Action 后重试');
    } catch (error) { errorMessage = error.message; }
    finally {
      mediaFetching = false;
      if (detailApp) renderMedia(detailApp);
      if (current() && errorMessage) progress(errorMessage);
    }
  }

  async function downloadMedia(index, button) {
    const item = detailApp && cachedMedia(detailApp)?.images[Number(index)];
    const url = imageUrl(item?.url);
    if (!url) return;
    const appName = detailApp?.name || 'app';
    button.disabled = true;
    button.textContent = '下载中…';
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000), credentials: 'omit' });
      if (!response.ok) throw new Error('下载失败');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const extension = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
      anchor.href = objectUrl;
      anchor.download = `${String(appName).replace(/[\\/:*?"<>|]/g, '-')}-${Number(index) + 1}.${extension}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      context.notify('已打开原图，可长按或右键保存');
    } finally { button.disabled = false; button.textContent = '下载'; }
  }

  // Navigation reads saved results only. It never dispatches a workflow or queries Apple.
  async function hydrate() {
    const connection = context.connection();
    renderChanges();
    if (!connection) return;
    const repo = repository(connection);
    if (hydration.has(repo)) return hydration.get(repo);
    const task = (async () => {
      const results = await Promise.allSettled([
        file(connection, '.appstore-connect/latest.json').then((saved) => { if (saved?.content) applyResults(connection, JSON.parse(decode(saved.content))); }),
        file(connection, '.appstore-connect/catalogs/latest.json').then((saved) => { if (saved?.content) applyCatalogs(connection, JSON.parse(decode(saved.content)).catalogs); }),
        file(connection, '.appstore-connect/changes.json').then((saved) => { if (saved?.content) applyChanges(connection, JSON.parse(decode(saved.content)).changes || []); })
      ]);
      const failed = results.find((result) => result.status === 'rejected');
      if (failed && repository(connection) === repository()) showNotice(`读取上次查询结果失败：${failed.reason.message}`);
    })();
    hydration.set(repo, task);
    try { await task; } finally { hydration.delete(repo); }
  }

  function showNotice(message, runUrl) {
    const notice = $('ascFetchNotice');
    notice.hidden = !message;
    notice.innerHTML = message ? `<span>${escape(message)}</span>${runUrl ? ` <a href="${escape(runUrl)}" target="_blank" rel="noopener noreferrer">查看 Action</a>` : ''}<button type="button" class="text-button" id="dismissAscNotice" aria-label="关闭状态提示">关闭</button>` : '';
  }

  const delay = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

  async function refresh(apps = context.apps(), allSubjects = false, showHistory = false) {
    if (fetching) return;
    const connection = context.connection();
    if (!connection) { context.notify('请先配置 GitHub 连接', 'error'); return; }
    if (!allSubjects && !apps.length) { context.notify('当前没有应用', 'error'); return; }
    if (!(allSubjects ? context.subjects().some((subject) => subject.appStoreConnect?.environment) : apps.some((app) => environment(app)))) { context.notify('请先在主体设置中填写 GitHub Environment', 'error'); return; }
    const paths = [...new Set(apps.map(basePath).filter(Boolean))];
    const serialized = JSON.stringify(allSubjects ? [] : paths);
    if (serialized.length > 60000) { context.notify('应用数量过多，请在详情中单独获取', 'error'); return; }
    fetching = true;
    const button = $('fetchAppStatusesBtn');
    button.disabled = true;
    button.textContent = '获取中…';
    repaint();
    const requestId = crypto.randomUUID();
    let runUrl = `https://github.com/${connection.repo}/actions/workflows/${WORKFLOW}`;
    try {
      await ensureWorkflow(connection);
      let workflow;
      try { workflow = await github(connection, 'GET', `/actions/workflows/${WORKFLOW}`); }
      catch (error) {
        if (error.status === 404) throw new Error('尚未安装查询流程，请在主体设置中点击“安装查询流程”');
        throw error;
      }
      if (workflow.state !== 'active') throw new Error('GitHub 查询流程已停用，请在 Actions 中启用');
      const info = await github(connection, 'GET', '');
      const startedAt = Date.now();
      await github(connection, 'POST', `/actions/workflows/${WORKFLOW}/dispatches`, { ref: info.default_branch, inputs: { request_id: requestId, targets: serialized } });
      showNotice('GitHub Actions 正在排队或查询，结果完成后自动显示', runUrl);
      // A dispatch may queue for an environment approval. Report it without losing the run link.
      while (Date.now() - startedAt < 20 * 60 * 1000) {
        await delay(6000);
        if (repository(connection) !== repository()) return;
        const result = await file(connection, `.appstore-connect/runs/${requestId}.json`);
        if (result?.content) {
          const payload = JSON.parse(decode(result.content));
          if (payload.requestId !== requestId) throw new Error('查询结果标识不匹配，请重试');
          applyResults(connection, payload);
          if (showHistory && detailApp) reviewHistory(detailApp);
          const failed = paths.filter((path) => payload.apps?.[path]?.error || !payload.apps?.[path]).length;
          const subjectIds = new Set(allSubjects ? context.subjects().map((subject) => subject.id) : apps.map((app) => app.subjectId));
          const catalogFailed = [...subjectIds].filter((id) => context.subjects().some((subject) => subject.id === id && subject.appStoreConnect?.environment) && (!payload.catalogs?.[id] || payload.catalogs[id].error)).length;
          const errors = [failed ? `${failed} 个应用状态失败` : '', catalogFailed ? `${catalogFailed} 个账号列表更新失败，保留已有缓存` : ''].filter(Boolean).join('；');
          showNotice(errors ? `获取完成，${errors}` : '', runUrl);
          context.notify(errors || 'App 状态已获取，账号应用列表已缓存', errors ? 'error' : undefined);
          return;
        }
        const runs = await github(connection, 'GET', `/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&per_page=50`);
        const run = runs.workflow_runs?.find((item) => item.display_title === `App Store status · ${requestId}`);
        if (!run) continue;
        runUrl = run.html_url;
        if (run.status === 'waiting') showNotice('Action 正等待 Environment 审批，请在 GitHub 中处理', runUrl);
        else showNotice(run.status === 'queued' ? 'GitHub Actions 正在排队' : 'GitHub Actions 正在查询和保存状态', runUrl);
        if (run.status === 'completed' && run.conclusion !== 'success') throw new Error(`Action 未完成（${run.conclusion}），请查看运行记录`);
      }
      throw new Error('Action 仍在排队或等待审批，可在 GitHub 查看；完成后刷新列表读取结果');
    } catch (error) {
      if (repository(connection) === repository()) {
        showNotice(error.message, runUrl);
        context.notify(error.message, 'error');
      }
    } finally {
      fetching = false;
      button.disabled = false;
      button.textContent = '获取 App 状态';
      repaint();
    }
  }

  // Shared by manual installation and the account picker so older repositories upgrade in place.
  async function ensureWorkflow(connection) {
      for (const [source, path] of [['config_platform_appstore.py', SCRIPT], ['appstore-connect-status.yml', `.github/workflows/${WORKFLOW}`]]) {
        const response = await fetch(new URL(`github-actions/${source}`, document.baseURI), { cache: 'no-store' });
        if (!response.ok) throw new Error('查询流程模板读取失败，请刷新网页');
        const text = await response.text();
        const previous = await file(connection, path);
        const previousText = previous?.content ? decode(previous.content) : '';
        if (previousText && !previousText.includes('# Config Platform App Store Connect Status v1')) throw new Error(`${path} 已有其他内容，请手动处理，未覆盖`);
        if (previousText === text) continue;
        await github(connection, 'PUT', `/contents/${encodePath(path)}`, { message: 'Install App Store Connect status workflow', content: encode(text), ...(previous?.sha ? { sha: previous.sha } : {}) });
      }
  }

  async function installWorkflow() {
    const connection = context.connection();
    if (!connection) return;
    const button = $('ascInstallWorkflow');
    button.disabled = true;
    const repo = connection.repo;
    $('ascAccountMessage').textContent = '正在安装查询流程…';
    try {
      await ensureWorkflow(connection);
      if (repository(connection) === repository()) $('ascAccountMessage').textContent = `查询流程已安装到 ${repo}；请配置 Environment Secrets 后点击顶部获取`;
    } catch (error) {
      if (repository(connection) === repository()) $('ascAccountMessage').textContent = error.message;
    } finally { button.disabled = false; }
  }

  let picker = null;
  let pickerSequence = 0;

  function pickerMessage(message, runUrl = '') {
    $('accountAppMessage').textContent = message;
    $('accountAppRunLink').hidden = !runUrl;
    if (runUrl) $('accountAppRunLink').href = runUrl;
  }

  function renderAccountApps() {
    const list = $('accountAppList');
    if (!picker) return;
    const search = $('accountAppSearch').value.trim().toLocaleLowerCase();
    const apps = picker.apps.filter((app) => `${app.name} ${app.appId} ${app.bundleId}`.toLocaleLowerCase().includes(search));
    list.innerHTML = apps.map((app) => `<button type="button" class="account-app-option account-app-with-logo" data-account-app="${escape(app.appId)}"><span class="file-icon app-logo" aria-hidden="true">${imageUrl(app.iconUrl) ? `<img src="${escape(imageUrl(app.iconUrl))}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ''}</span><span class="account-app-copy"><strong>${escape(app.name)}</strong><span>${escape(app.bundleId)}</span><span>商店 ID ${escape(app.appId)}</span></span></button>`).join('');
    if (picker.loaded) {
      const count = apps.length ? `${apps.length} 个 App` : search ? '没有匹配的 App' : '该账号没有可访问的 App';
      const time = picker.checkedAt ? ` · 缓存于 ${new Date(picker.checkedAt).toLocaleString()}` : '';
      pickerMessage(`${count}${time}${picker.loading ? ' · 正在重新获取…' : picker.lastError ? ` · ${picker.lastError}，保留缓存` : ''}`, picker.lastError ? picker.runUrl : '');
    }
  }

  async function loadAccountApps() {
    if (!picker || picker.loading) return;
    const selected = picker;
    const sequence = ++pickerSequence;
    const current = () => picker === selected && sequence === pickerSequence && $('accountAppDialog').open && repository(selected.connection) === repository();
    const accountUnchanged = () => context.subjects().some((subject) => subject.id === selected.subjectId && subject.appStoreConnect?.environment === selected.environment);
    selected.loading = true;
    selected.lastError = '';
    $('accountAppList').setAttribute('aria-busy', 'true');
    $('reloadAccountAppsBtn').disabled = true;
    if (selected.loaded) renderAccountApps();
    else { $('accountAppList').innerHTML = ''; pickerMessage('正在获取账号应用…'); }
    let runUrl = '';
    try {
      await ensureWorkflow(selected.connection);
      if (!current()) return;
      if (!accountUnchanged()) throw new Error('主体账号已变更，请关闭后重新选择');
      const info = await github(selected.connection, 'GET', '');
      if (!current()) return;
      const workflow = await github(selected.connection, 'GET', `/actions/workflows/${WORKFLOW}`);
      if (workflow.state !== 'active') throw new Error('GitHub 查询流程已停用，请在 Actions 中启用');
      if (!current()) return;
      const requestId = crypto.randomUUID();
      runUrl = `https://github.com/${selected.connection.repo}/actions/workflows/${WORKFLOW}`;
      await github(selected.connection, 'POST', `/actions/workflows/${WORKFLOW}/dispatches`, {
        ref: info.default_branch, inputs: { request_id: requestId, targets: '[]', mode: 'catalog', subject_id: selected.subjectId }
      });
      const started = Date.now();
      if (!current()) return;
      pickerMessage('正在排队获取账号应用…', runUrl);
      while (current() && Date.now() - started < 20 * 60 * 1000) {
        await delay(6000);
        if (!current()) return;
        if (!accountUnchanged()) throw new Error('主体账号已变更，请关闭后重新选择');
        const saved = await file(selected.connection, `.appstore-connect/catalogs/runs/${requestId}.json`);
        if (!current()) return;
        if (saved?.content) {
          const result = JSON.parse(decode(saved.content));
          if (result.requestId !== requestId || result.subjectId !== selected.subjectId || result.environment !== selected.environment) throw new Error('账号应用列表不匹配，请重新获取');
          const cached = rememberCatalog(selected.connection, result);
          if (cached) Object.assign(selected, { apps: cached.apps, checkedAt: cached.checkedAt, loaded: true });
          if (result.error) throw new Error(result.error);
          selected.apps = cached?.apps || catalogApps(result.apps);
          selected.checkedAt = cached?.checkedAt || result.checkedAt;
          selected.loaded = true;
          return;
        }
        const runs = await github(selected.connection, 'GET', `/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&per_page=50`);
        if (!current()) return;
        const run = runs.workflow_runs?.find((item) => item.display_title === `App Store status · ${requestId}`);
        if (run) {
          runUrl = run.html_url;
          if (run.status === 'completed' && run.conclusion !== 'success') throw new Error(`获取失败（${run.conclusion}），请查看 Action 后重试`);
          pickerMessage(run.status === 'waiting' ? '等待账号 Environment 审批，请在 GitHub 中处理' : run.status === 'queued' ? '正在排队获取账号应用…' : '正在获取并保存账号应用列表…', runUrl);
        }
      }
      if (current()) throw new Error('获取超时，请查看 Action 后重新获取');
    } catch (error) {
      if (current()) {
        selected.lastError = error.message;
        selected.runUrl = runUrl;
        if (!selected.loaded) pickerMessage(error.message, runUrl);
      }
    } finally {
      selected.loading = false;
      if (current()) {
        $('accountAppList').setAttribute('aria-busy', 'false');
        $('reloadAccountAppsBtn').disabled = false;
        if (selected.loaded) renderAccountApps();
      }
    }
  }

  async function openAppPicker(subjectId, onSelect) {
    const connection = context.connection();
    const subject = context.subjects().find((item) => item.id === subjectId);
    if (!connection) return context.notify('请先配置 GitHub 连接', 'error');
    if (!subject?.appStoreConnect?.environment) return context.notify('请先在所属主体中保存 App Store Connect 账号配置', 'error');
    pickerSequence += 1;
    const saved = cachedCatalog(connection, subjectId, subject.appStoreConnect.environment);
    picker = { connection: { ...connection }, subjectId, environment: subject.appStoreConnect.environment, onSelect, apps: saved?.apps || [], checkedAt: saved?.checkedAt, lastError: saved?.error || '', loading: false, loaded: Boolean(saved) };
    $('accountAppTitle').textContent = `${subject.name} · 选择 App`;
    $('accountAppSearch').value = '';
    $('accountAppDialog').showModal();
    $('accountAppSearch').focus();
    $('reloadAccountAppsBtn').disabled = false;
    $('accountAppList').setAttribute('aria-busy', 'false');
    if (saved) renderAccountApps();
    else await loadAccountApps();
  }

  function openSubject(subject) {
    $('ascEnvironment').value = subject?.appStoreConnect?.environment || '';
    $('ascEnvironment').placeholder = '填写 GitHub 中的环境名称，支持中文';
    $('ascAccountMessage').textContent = '';
    const repo = context.connection()?.repo;
    $('ascEnvironmentLink').href = repo ? `https://github.com/${repo}/settings/environments` : 'https://github.com';
  }

  window.appStoreConnect = {
    bind(value) {
      context = value;
      $('ascInstallWorkflow').addEventListener('click', installWorkflow);
      $('fetchAppMediaBtn').addEventListener('click', () => void fetchMedia());
      $('appMediaGallery').addEventListener('click', (event) => {
        const button = event.target.closest('[data-download-media]');
        if (button) void downloadMedia(button.dataset.downloadMedia, button);
      });
      document.addEventListener('error', (event) => {
        if (event.target.matches?.('.app-logo img')) event.target.remove();
      }, true);
      $('appMediaLocale').addEventListener('change', () => { if (detailApp) renderMedia(detailApp); });
      $('appMediaDevice').addEventListener('change', () => { if (detailApp) renderMedia(detailApp); });
      $('openStatusChangesBtn').addEventListener('click', () => { renderChanges(); $('statusChangesDialog').showModal(); });
      $('closeStatusChangesBtn').addEventListener('click', () => $('statusChangesDialog').close());
      $('closeReviewHistoryBtn').addEventListener('click', () => $('reviewHistoryDialog').close());
      $('readStatusChangesBtn').addEventListener('click', () => {
        saveLocal(readChangesKey(), currentChanges().map((event) => event.id));
        renderChanges();
      });
      $('statusChangesList').addEventListener('click', (event) => {
        const button = event.target.closest('[data-change-path]');
        if (button && context.apps().some((app) => basePath(app) === button.dataset.changePath)) {
          $('statusChangesDialog').close();
          context.openApp(button.dataset.changePath);
        }
      });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) void hydrate(); });
      setInterval(() => { if (!document.hidden && context.connection() && !fetching) void hydrate(); }, 5 * 60 * 1000);
      $('closeAccountAppBtn').addEventListener('click', () => $('accountAppDialog').close());
      $('accountAppDialog').addEventListener('close', () => { pickerSequence += 1; picker = null; });
      $('accountAppSearch').addEventListener('input', renderAccountApps);
      $('reloadAccountAppsBtn').addEventListener('click', () => void loadAccountApps());
      $('accountAppList').addEventListener('click', (event) => {
        const button = event.target.closest('[data-account-app]');
        const app = picker?.apps.find((item) => item.appId === button?.dataset.accountApp);
        if (!app || !picker) return;
        const selected = picker;
        if (repository(selected.connection) !== repository() || !context.subjects().some((subject) => subject.id === selected.subjectId && subject.appStoreConnect?.environment === selected.environment)) {
          pickerMessage('主体账号已变更，请关闭后重新选择');
          return;
        }
        $('accountAppDialog').close();
        selected.onSelect(app);
      });
      $('ascAppStatus').addEventListener('click', (event) => { if (event.target.closest('#refreshAscStatus') && detailApp) void refresh([detailApp], false, true); });
      $('fetchAppStatusesBtn').addEventListener('click', () => {
        const subjectId = context.subjectId();
        if (!subjectId || subjectId === '__all__') {
          void refresh(undefined, true);
          return;
        }
        if (subjectId === '__unassigned__') {
          context.notify('未分配主体的应用无法查询 App Store Connect 状态', 'error');
          return;
        }
        void refresh(context.apps().filter((app) => app.subjectId === subjectId));
      });
      $('ascFetchNotice').addEventListener('click', (event) => { if (event.target.closest('#dismissAscNotice')) showNotice(''); });
    },
    listMarkup, iconMarkup, renderTotals, renderDetail, hydrate, openSubject, openAppPicker,
    subjectConfig() { return $('ascEnvironment').value.trim() ? { environment: $('ascEnvironment').value.trim() } : null; },
    clearDetail() { detailApp = null; renderChanges(); renderMedia(null); }
  };
})();
