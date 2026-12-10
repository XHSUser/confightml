/* Read-only Apple status. Account keys are scoped by repository + subject, never written to GitHub. */
(() => {
  'use strict';
  const TTL = 5 * 60 * 1000;
  const profiles = new Map();
  const snapshots = new Map();
  const pending = new Map();
  const epochs = new Map();
  let context;
  let detailApp;
  let formScope;
  let formSequence = 0;
  let database;
  const $ = (id) => document.getElementById(id);
  const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  const states = {
    PREPARE_FOR_SUBMISSION: '准备提交', READY_FOR_REVIEW: '准备审核', WAITING_FOR_REVIEW: '等待审核',
    IN_REVIEW: '正在审核', REJECTED: '被拒绝', METADATA_REJECTED: '元数据被拒绝',
    DEVELOPER_REJECTED: '开发者撤回', PENDING_DEVELOPER_RELEASE: '等待开发者发布',
    PENDING_APPLE_RELEASE: '等待 Apple 发布', PROCESSING_FOR_APP_STORE: '正在处理上架',
    PROCESSING_FOR_DISTRIBUTION: '正在处理分发', READY_FOR_SALE: '已上线', READY_FOR_DISTRIBUTION: '已上线',
    REMOVED_FROM_SALE: '已下架', DEVELOPER_REMOVED_FROM_SALE: '开发者已下架',
    INVALID_BINARY: '构建版本无效', WAITING_FOR_EXPORT_COMPLIANCE: '等待出口合规',
    PENDING_CONTRACT: '等待协议生效', ACCEPTED: '审核通过', REPLACED_WITH_NEW_VERSION: '已被新版本替代',
    NOT_APPLICABLE: '不适用', UNKNOWN: '未知状态'
  };
  const stateLabel = (state) => states[state] || state || '未知状态';
  const subjectScope = (subjectId) => `${String(context?.connection()?.repo || '').toLowerCase()}:${subjectId}`;
  const scopedAppKey = (scope, app) => `${scope}:${app.packageName || ''}:${app.appStoreUrl || ''}`;
  const appKey = (app) => scopedAppKey(subjectScope(app.subjectId || ''), app);
  const appId = (app) => {
    try {
      const url = new URL(app.appStoreUrl || '');
      if (url.hostname !== 'apps.apple.com' && url.hostname !== 'itunes.apple.com') return '';
      return url.pathname.match(/\/id(\d+)(?:\/|$)/)?.[1] || '';
    } catch { return ''; }
  };

  function openDatabase() {
    if (!database) database = new Promise((resolve, reject) => {
      const request = indexedDB.open('config-platform-appstore-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('accounts');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => { database = null; reject(new Error('无法访问浏览器密钥存储，请退出隐私模式后重试')); };
    });
    return database;
  }

  async function stored(scope, value, remove = false) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const write = value !== undefined || remove;
      const transaction = db.transaction('accounts', write ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('accounts');
      const request = remove ? store.delete(scope) : write ? store.put(value, scope) : store.get(scope);
      transaction.oncomplete = () => resolve(request.result || null);
      transaction.onerror = () => reject(new Error('账号配置保存失败，浏览器可能禁止持久化密钥'));
      transaction.onabort = () => reject(new Error('浏览器密钥存储已中断'));
    });
  }

  async function profile(scope) {
    if (!profiles.has(scope)) profiles.set(scope, await stored(scope));
    return profiles.get(scope);
  }

  function base64url(bytes) {
    return btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  }
  async function jwt(config) {
    const encode = (value) => base64url(new TextEncoder().encode(JSON.stringify(value)));
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${encode({ alg: 'ES256', kid: config.keyId, typ: 'JWT' })}.${encode({ iss: config.issuerId, iat: now - 15, exp: now + 180, aud: 'appstoreconnect-v1' })}`;
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, config.privateKey, new TextEncoder().encode(unsigned));
    return `${unsigned}.${base64url(new Uint8Array(signature))}`;
  }

  function value(app) {
    if (!app?.subjectId) return { label: '未分配主体', tone: 'muted' };
    const scope = subjectScope(app.subjectId);
    const config = profiles.get(scope);
    const status = snapshots.get(appKey(app));
    if (status?.data) {
      const labels = { online: '已上线', removed: '已下架', unreleased: '未上线' };
      return { ...status, label: labels[status.data.release] || '状态未知', tone: status.error ? 'warning' : status.data.release === 'online' ? 'online' : 'muted' };
    }
    if (status?.error) return { ...status, label: '查询失败', tone: 'warning' };
    if (status?.loading) return { ...status, label: '查询中…', tone: 'muted' };
    if (!profiles.has(scope)) return { label: '等待读取账号', tone: 'muted' };
    if (!config) return { label: '未配置账号', tone: 'muted' };
    if (!appId(app) && !app.packageName) return { label: '缺少应用标识', tone: 'muted' };
    return { label: '待查询', tone: 'muted' };
  }

  function listMarkup(app) {
    const status = value(app);
    const title = status.error || (status.data ? `App Store Connect · ${new Date(status.data.checkedAt).toLocaleString()}` : status.label);
    return `<span class="asc-list-status ${status.tone}" title="${escape(title)}">${escape(status.label)}${status.error && status.data ? ' · 更新失败' : status.loading && status.data ? ' · 更新中' : ''}</span>`;
  }

  function renderDetail(app) {
    detailApp = app;
    const element = $('ascAppStatus');
    if (!element) return;
    if (!app) { element.hidden = true; return; }
    element.hidden = false;
    const status = value(app);
    const latest = status.data?.latest;
    const live = status.data?.live;
    const rejected = latest && ['REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'].includes(latest.state);
    element.innerHTML = `<div class="asc-status-heading"><h4>App Store Connect</h4><button type="button" class="text-button" id="refreshAscStatus" ${status.loading ? 'disabled' : ''}>${status.loading ? '查询中…' : '刷新状态'}</button></div>
      <dl class="asc-status-values"><div><dt>上线状态</dt><dd class="${status.tone}">${escape(status.label)}</dd></div><div><dt>线上版本</dt><dd>${escape(live?.version || '—')}</dd></div><div><dt>最新版本</dt><dd>${escape(latest?.version || '—')}</dd></div><div><dt>审核状态</dt><dd class="${rejected ? 'warning' : ''}">${escape(latest ? stateLabel(latest.state) : status.data ? '尚无 iOS 版本' : '—')}</dd></div></dl>
      ${status.data ? `<p class="asc-update-time">${escape(new Date(status.data.checkedAt).toLocaleString())} 更新</p>` : ''}
      ${status.error ? `<p class="asc-status-error" role="alert">${escape(status.error)}${status.data ? '，当前保留上次查询结果' : ''}</p>` : !profiles.get(subjectScope(app.subjectId || '')) ? '<p class="asc-update-time">在主体设置中填写 App Store Connect 账号</p>' : ''}`;
  }

  function repaint() {
    context?.renderList();
    if (detailApp) renderDetail(detailApp);
  }

  async function query(scope, apps, force) {
    const epoch = epochs.get(scope) || 0;
    let config;
    try { config = await profile(scope); }
    catch (error) {
      apps.forEach((app) => snapshots.set(scopedAppKey(scope, app), { error: error.message }));
      repaint(); return;
    }
    if ((epochs.get(scope) || 0) !== epoch) return;
    if (!config) { repaint(); return; }
    const targets = apps.filter((app) => {
      const snapshot = snapshots.get(scopedAppKey(scope, app));
      return !snapshot?.loading && (force || !snapshot?.fetchedAt || Date.now() - snapshot.fetchedAt > TTL);
    });
    for (const app of targets) {
      const key = scopedAppKey(scope, app);
      if (!appId(app) && !app.packageName) {
        snapshots.set(key, { error: '请在应用设置中填写包名或 App Store 商店链接', fetchedAt: Date.now() });
      } else snapshots.set(key, { ...snapshots.get(key), loading: true, error: null });
    }
    repaint();
    const valid = targets.filter((app) => snapshots.get(scopedAppKey(scope, app))?.loading);
    for (let offset = 0; offset < valid.length; offset += 8) {
      if ((epochs.get(scope) || 0) !== epoch) return;
      const batch = valid.slice(offset, offset + 8);
      const keys = batch.map((app) => scopedAppKey(scope, app));
      try {
        const token = await jwt(config);
        const result = await fetch(`${config.proxyUrl}/v1/status`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.proxyToken}` },
          body: JSON.stringify({ token, apps: batch.map((app, index) => ({ key: keys[index], appId: appId(app), bundleId: app.packageName || '' })) }),
          signal: AbortSignal.timeout(90000), redirect: 'error', cache: 'no-store'
        });
        const payload = await result.json().catch(() => ({}));
        if (!result.ok) throw new Error(payload.error || `转发接口请求失败 (${result.status})`);
        if (!Array.isArray(payload.results)) throw new Error('转发接口返回格式不正确');
        if ((epochs.get(scope) || 0) !== epoch) return;
        for (const key of keys) {
          const item = payload.results.find((entry) => entry.key === key);
          if (!item || item.error) snapshots.set(key, { ...snapshots.get(key), loading: false, error: item?.error || '接口没有返回此应用', fetchedAt: Date.now() });
          else snapshots.set(key, { data: item, loading: false, error: null, fetchedAt: Date.now() });
        }
      } catch (error) {
        if ((epochs.get(scope) || 0) !== epoch) return;
        const message = error.name === 'TimeoutError' ? '查询超时，请重试' : error instanceof TypeError ? '无法连接转发接口，请检查地址、允许的网页来源和网络' : error.message;
        keys.forEach((key) => snapshots.set(key, { ...snapshots.get(key), loading: false, error: message, fetchedAt: Date.now() }));
      }
      repaint();
    }
  }

  async function refresh(apps = context.apps(), force = false) {
    if (!context?.connection()) return;
    const groups = new Map();
    apps.filter((app) => app?.subjectId).forEach((app) => {
      const scope = subjectScope(app.subjectId);
      if (!groups.has(scope)) groups.set(scope, new Map());
      groups.get(scope).set(appKey(app), app);
    });
    for (const [scope, items] of groups) {
      if (pending.has(scope)) {
        await pending.get(scope);
        // A detail page may request an app not covered by the list's in-flight batch.
      }
      const request = query(scope, [...items.values()], force);
      pending.set(scope, request);
      try { await request; } finally { if (pending.get(scope) === request) pending.delete(scope); }
    }
  }

  async function openSubject(subject) {
    const sequence = ++formSequence;
    formScope = subject?.id ? subjectScope(subject.id) : null;
    const scope = formScope;
    $('ascAccountMessage').textContent = '';
    $('ascPrivateKey').placeholder = '粘贴完整 .p8 内容';
    ['ascProxyUrl', 'ascProxyToken', 'ascIssuerId', 'ascKeyId', 'ascPrivateKey'].forEach((id) => { $(id).value = ''; });
    $('ascSaveAccount').disabled = true;
    $('ascDeleteAccount').hidden = true;
    if (!scope) { $('ascAccountMessage').textContent = '请先保存主体，再配置账号'; return; }
    try {
      const config = await profile(scope);
      if (sequence !== formSequence) return;
      $('ascSaveAccount').disabled = false;
      if (!config) return;
      $('ascProxyUrl').value = config.proxyUrl;
      $('ascProxyToken').value = config.proxyToken;
      $('ascIssuerId').value = config.issuerId;
      $('ascKeyId').value = config.keyId;
      $('ascPrivateKey').placeholder = '已保存密钥；更换账号或密钥时重新粘贴 .p8';
      $('ascDeleteAccount').hidden = false;
    } catch (error) { if (sequence === formSequence) { $('ascAccountMessage').textContent = error.message; $('ascSaveAccount').disabled = false; } }
  }

  async function saveAccount() {
    if (!formScope) return;
    const scope = formScope;
    const sequence = formSequence;
    const button = $('ascSaveAccount');
    button.disabled = true;
    $('ascAccountMessage').textContent = '';
    try {
      const pem = $('ascPrivateKey').value.trim();
      let proxyUrl;
      try { proxyUrl = new URL($('ascProxyUrl').value.trim()); }
      catch { throw new Error('请填写有效的 HTTPS 转发接口地址'); }
      if (proxyUrl.protocol !== 'https:' || proxyUrl.username || proxyUrl.password || proxyUrl.search || proxyUrl.hash || proxyUrl.pathname !== '/') throw new Error('接口地址需为 HTTPS 根地址，例如 https://your-worker.workers.dev');
      const config = { proxyUrl: proxyUrl.origin, proxyToken: $('ascProxyToken').value.trim(), issuerId: $('ascIssuerId').value.trim(), keyId: $('ascKeyId').value.trim() };
      if (!config.proxyToken || !config.issuerId || !config.keyId) throw new Error('请填写接口令牌、Issuer ID 和 Key ID');
      if (!/^[0-9a-f-]{36}$/i.test(config.issuerId) || !/^[A-Za-z0-9]{10}$/.test(config.keyId)) throw new Error('Issuer ID 或 Key ID 格式不正确，请从 App Store Connect 复制');
      const previous = await profile(scope);
      if (pem) {
        if (!pem.includes('-----BEGIN PRIVATE KEY-----') || !pem.includes('-----END PRIVATE KEY-----')) throw new Error('请粘贴完整 .p8 私钥内容');
        const encoded = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
        let bytes;
        try { bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0)); }
        catch { throw new Error('.p8 私钥格式不正确'); }
        try { config.privateKey = await crypto.subtle.importKey('pkcs8', bytes, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']); }
        catch { throw new Error('无法导入 .p8 私钥，请使用 App Store Connect 的 ES256 API 密钥'); }
      } else {
        if (!previous?.privateKey || previous.keyId !== config.keyId || previous.issuerId !== config.issuerId) throw new Error('新增账号或更换 Key ID / Issuer ID 时请重新粘贴 .p8 私钥');
        config.privateKey = previous.privateKey;
      }
      await stored(scope, config);
      profiles.set(scope, config);
      epochs.set(scope, (epochs.get(scope) || 0) + 1);
      for (const key of snapshots.keys()) if (key.startsWith(`${scope}:`)) snapshots.delete(key);
      if (sequence === formSequence) {
        $('ascPrivateKey').value = '';
        $('ascDeleteAccount').hidden = false;
        $('ascAccountMessage').textContent = '账号已保存在当前浏览器';
      }
      repaint();
      await refresh(context.apps().filter((app) => subjectScope(app.subjectId) === scope), true);
    } catch (error) { if (sequence === formSequence) $('ascAccountMessage').textContent = error.message; }
    finally { if (sequence === formSequence) button.disabled = false; }
  }

  async function deleteAccount() {
    if (!formScope) return;
    const scope = formScope;
    try {
      await stored(scope, undefined, true);
      epochs.set(scope, (epochs.get(scope) || 0) + 1);
      profiles.set(scope, null);
      for (const key of snapshots.keys()) if (key.startsWith(`${scope}:`)) snapshots.delete(key);
      if (formScope === scope) {
        await openSubject({ id: context.subjectId() });
        $('ascAccountMessage').textContent = '当前浏览器中的账号已移除';
      }
      repaint();
    } catch (error) { $('ascAccountMessage').textContent = error.message; }
  }

  window.appStoreConnect = {
    bind(value) {
      context = value;
      $('ascSaveAccount').addEventListener('click', saveAccount);
      $('ascDeleteAccount').addEventListener('click', deleteAccount);
      $('ascAppStatus').addEventListener('click', (event) => {
        if (event.target.closest('#refreshAscStatus') && detailApp) void refresh([detailApp], true);
      });
      $('refreshAppsBtn').addEventListener('click', () => void refresh(context.apps(), true));
    },
    listMarkup,
    renderDetail,
    refresh,
    openSubject,
    closeSubject() { formSequence += 1; formScope = null; $('ascPrivateKey').value = ''; $('ascProxyToken').value = ''; },
    clearDetail() { detailApp = null; }
  };
})();
