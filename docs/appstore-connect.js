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
  const $ = (id) => document.getElementById(id);
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  const states = {
    PREPARE_FOR_SUBMISSION: '准备提交', READY_FOR_REVIEW: '准备审核', WAITING_FOR_REVIEW: '等待审核',
    IN_REVIEW: '正在审核', REJECTED: '被拒绝', METADATA_REJECTED: '元数据被拒绝',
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
    if (status?.data) return { ...status, label: ({ online: '已上线', removed: '已下架', unreleased: '未上线' })[status.data.release] || '状态未知', tone: status.error ? 'warning' : status.data.release === 'online' ? 'online' : 'muted' };
    if (status?.error) return { ...status, label: '获取失败', tone: 'warning' };
    if (!environment(app)) return { label: '未配置账号', tone: 'muted' };
    if (!app.packageName && !app.appStoreUrl) return { label: '缺少应用标识', tone: 'muted' };
    return { label: fetching ? '获取中…' : '尚未获取', tone: 'muted' };
  }

  function listMarkup(app) {
    const status = value(app);
    const title = status.error || (status.data ? `App Store Connect · ${new Date(status.data.checkedAt).toLocaleString()}` : status.label);
    return `<span class="asc-list-status ${status.tone}" title="${escape(title)}">${escape(status.label)}${status.error && status.data ? ' · 更新失败' : ''}</span>`;
  }

  function renderDetail(app) {
    detailApp = app;
    const element = $('ascAppStatus');
    element.hidden = !app;
    if (!app) return;
    const status = value(app);
    const latest = status.data?.latest;
    const live = status.data?.live;
    const rejected = latest && ['REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'].includes(latest.state);
    element.innerHTML = `<div class="asc-status-heading"><h4>App Store Connect</h4><button type="button" class="text-button" id="refreshAscStatus" ${fetching ? 'disabled' : ''}>${fetching ? '获取中…' : '获取状态'}</button></div>
      <dl class="asc-status-values"><div><dt>上线状态</dt><dd class="${status.tone}">${escape(status.label)}</dd></div><div><dt>线上版本</dt><dd>${escape(live?.version || '—')}</dd></div><div><dt>最新版本</dt><dd>${escape(latest?.version || '—')}</dd></div><div><dt>审核状态</dt><dd class="${rejected ? 'warning' : ''}">${escape(latest ? states[latest.state] || latest.state : status.data ? '尚无 iOS 版本' : '—')}</dd></div></dl>
      ${status.data ? `<p class="asc-update-time">${escape(new Date(status.data.checkedAt).toLocaleString())} 更新</p>` : ''}
      ${status.error ? `<p class="asc-status-error" role="alert">${escape(status.error)}${status.data ? '，当前保留上次查询结果' : ''}</p>` : !environment(app) ? '<p class="asc-update-time">在主体设置中填写 GitHub Environment</p>' : ''}`;
  }

  function repaint() {
    context.renderList();
    if (detailApp) renderDetail(detailApp);
  }

  function applyResults(connection, result) {
    for (const [path, item] of Object.entries(result.apps || {})) snapshots.set(`${repository(connection)}:${path}`, item);
    if (repository(connection) === repository()) repaint();
  }

  // Navigation reads saved results only. It never dispatches a workflow or queries Apple.
  async function hydrate() {
    const connection = context.connection();
    if (!connection) return;
    const repo = repository(connection);
    if (hydration.has(repo)) return hydration.get(repo);
    const task = (async () => {
      try {
        const saved = await file(connection, '.appstore-connect/latest.json');
        if (saved?.content) applyResults(connection, JSON.parse(decode(saved.content)));
      } catch (error) {
        if (repository(connection) === repository()) showNotice(`读取上次状态失败：${error.message}`);
      }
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

  async function refresh(apps = context.apps()) {
    if (fetching) return;
    const connection = context.connection();
    if (!connection) { context.notify('请先配置 GitHub 连接', 'error'); return; }
    if (!apps.length) { context.notify('当前没有应用', 'error'); return; }
    if (!apps.some((app) => environment(app))) { context.notify('请先在主体设置中填写 GitHub Environment', 'error'); return; }
    const paths = [...new Set(apps.map(basePath).filter(Boolean))];
    const serialized = JSON.stringify(paths);
    if (serialized.length > 60000) { context.notify('应用数量过多，请在详情中单独获取', 'error'); return; }
    fetching = true;
    const button = $('fetchAppStatusesBtn');
    button.disabled = true;
    button.textContent = '获取中…';
    repaint();
    const requestId = crypto.randomUUID();
    let runUrl = `https://github.com/${connection.repo}/actions/workflows/${WORKFLOW}`;
    try {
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
          const failed = paths.filter((path) => payload.apps?.[path]?.error || !payload.apps?.[path]).length;
          showNotice(failed ? `获取完成，${failed} 个应用失败；可在详情中查看原因` : '', runUrl);
          context.notify(failed ? `获取完成，${failed} 个应用失败` : 'App 状态已获取', failed ? 'error' : undefined);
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

  async function installWorkflow() {
    const connection = context.connection();
    if (!connection) return;
    const button = $('ascInstallWorkflow');
    button.disabled = true;
    const repo = connection.repo;
    $('ascAccountMessage').textContent = '正在安装查询流程…';
    try {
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
      if (repository(connection) === repository()) $('ascAccountMessage').textContent = `查询流程已安装到 ${repo}；请配置 Environment Secrets 后点击顶部获取`;
    } catch (error) {
      if (repository(connection) === repository()) $('ascAccountMessage').textContent = error.message;
    } finally { button.disabled = false; }
  }

  function openSubject(subject) {
    $('ascEnvironment').value = subject?.appStoreConnect?.environment || '';
    $('ascEnvironment').placeholder = subject?.id ? `asc-${subject.id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 55)}` : '例如 asc-company-a';
    $('ascAccountMessage').textContent = '';
    const repo = context.connection()?.repo;
    $('ascEnvironmentLink').href = repo ? `https://github.com/${repo}/settings/environments` : 'https://github.com';
  }

  window.appStoreConnect = {
    bind(value) {
      context = value;
      $('ascInstallWorkflow').addEventListener('click', installWorkflow);
      $('ascAppStatus').addEventListener('click', (event) => { if (event.target.closest('#refreshAscStatus') && detailApp) void refresh([detailApp]); });
      $('fetchAppStatusesBtn').addEventListener('click', () => void refresh());
      $('ascFetchNotice').addEventListener('click', (event) => { if (event.target.closest('#dismissAscNotice')) showNotice(''); });
    },
    listMarkup, renderDetail, hydrate, openSubject,
    subjectConfig() { return $('ascEnvironment').value.trim() ? { environment: $('ascEnvironment').value.trim() } : null; },
    clearDetail() { detailApp = null; }
  };
})();
