(() => {
  'use strict';

  // Electron 注入了 desktopAPI；Capacitor/WKWebView 使用下面这份浏览器适配层。
  if (window.desktopAPI) return;
  document.documentElement.dataset.platform = 'ios';

  const DIRECTORY_FILE = 'peizhi.json';
  const STATE_KEY = 'config-platform.connections.v1';
  const CACHE_KEY = 'config-platform.apps-cache.v1';
  const DEFAULT_DOCUMENT = {
    app: { ad: 1, on: 1, version: '1.0.0' },
    switch: [],
    other: [],
    taku: { appid: '', appkey: '', banner: '', insert: '', open: '', reward: '' },
    paylist: [],
    revenue: { url: 'https://api.rc-backup.com/', key: '', offername: 'offer', payname: 'pay' }
  };
  const AGREEMENT_FIELDS = [
    ['userAgreement', '用户协议'],
    ['technicalSupport', '技术支持'],
    ['privacyPolicy', '隐私政策'],
    ['membershipAgreement', '会员协议']
  ];

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const randomId = () => {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `connection-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  };

  function readStorage(key, fallback) {
    try {
      const value = window.localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      console.warn('读取本地移动端数据失败:', error);
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      throw new Error(`保存本地数据失败：${error.message}`);
    }
  }

  function blankState() {
    return { connections: [], activeConnectionId: null };
  }

  function readState() {
    const saved = readStorage(STATE_KEY, blankState());
    if (!saved || !Array.isArray(saved.connections)) return blankState();
    const connections = saved.connections.map((connection) => ({ ...connection, branch: '' }));
    const activeConnectionId = connections.some((item) => item.id === saved.activeConnectionId)
      ? saved.activeConnectionId
      : connections[0]?.id || null;
    return { connections, activeConnectionId };
  }

  function writeState(state) {
    writeStorage(STATE_KEY, state);
  }

  function readCache() {
    const cache = readStorage(CACHE_KEY, { connections: {} });
    if (!cache || typeof cache !== 'object') return { connections: {} };
    cache.connections ||= {};
    return cache;
  }

  function writeCache(cache) {
    writeStorage(CACHE_KEY, cache);
  }

  function normalizeRepo(input) {
    let value = String(input || '').trim();
    value = value.replace(/^git@github\.com:/i, '').replace(/^https?:\/\/(?:www\.)?github\.com\//i, '');
    value = value.replace(/^github\.com\//i, '').replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
    const parts = value.split('/').filter(Boolean);
    if (parts.length !== 2 || !/^[A-Za-z0-9_.-]+$/.test(parts[0]) || !/^[A-Za-z0-9_.-]+$/.test(parts[1])) {
      throw new Error('远程地址格式不正确，请填写 owner/repo 或完整地址');
    }
    return `${parts[0]}/${parts[1]}`;
  }

  function validateConnection(input) {
    const repo = normalizeRepo(input.repo);
    const token = String(input.token || '').trim();
    if (!token) throw new Error('请输入访问令牌');
    return {
      id: input.id || randomId(),
      name: String(input.name || '应用').trim() || '应用',
      token,
      repo,
      branch: ''
    };
  }

  function getConnection(state, connectionId) {
    const connection = state.connections.find((item) => item.id === connectionId);
    if (!connection) throw new Error('没有找到对应的连接配置');
    return connection;
  }

  async function githubRequest(connection, method, apiPath, body) {
    if (body && (method === 'PUT' || method === 'DELETE') && apiPath.includes('/contents/')) {
      body = { ...body, message: '内购变化' };
    }
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${connection.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'config-platform-ios'
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`https://api.github.com${apiPath}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let payload;
    try { payload = text ? JSON.parse(text) : {}; } catch { payload = { message: text }; }
    if (!response.ok) throw new Error(payload.message || `远程请求失败 (${response.status})`);
    return payload;
  }

  function encodePath(filePath) {
    return String(filePath).split('/').map((part) => encodeURIComponent(part)).join('/');
  }

  function toBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    const chunkSize = 0x8000;
    for (let index = 0; index < bytes.length; index += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
    }
    return btoa(binary);
  }

  function fromBase64(value) {
    const binary = atob(String(value).replace(/\s/g, ''));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  async function versionHash(version) {
    const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(version)));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function decodeContent(payload, label) {
    if (!payload || Array.isArray(payload) || !payload.content) throw new Error(`${label}无法读取`);
    try { return JSON.parse(fromBase64(payload.content)); } catch { throw new Error(`${label}内容格式有误`); }
  }

  async function readRemoteFile(connection, filePath, repository = normalizeRepo(connection.repo)) {
    try {
      return await githubRequest(connection, 'GET', `/repos/${repository}/contents/${encodePath(filePath)}`);
    } catch (error) {
      if (error.message.includes('Not Found')) return null;
      throw error;
    }
  }

  function agreementPageTarget(url, key, allowSharedPage = false) {
    try {
      const parsed = new URL(url);
      const ownerMatch = parsed.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
      if (!ownerMatch) return null;
      const segments = parsed.pathname.split('/').filter(Boolean).map((part) => decodeURIComponent(part));
      const repository = segments.shift();
      const fileName = {
        userAgreement: 'user-agreement.html',
        technicalSupport: 'technical-support.html',
        privacyPolicy: 'privacy-policy.html',
        membershipAgreement: 'membership-agreement.html'
      }[key] || '';
      const filePath = segments.join('/');
      if (!repository || !fileName || !filePath.endsWith(`/${fileName}`) || (!allowSharedPage && filePath.startsWith('legal/')) || filePath.includes('..')) return null;
      return { repository: `${ownerMatch[1]}/${repository}`, filePath };
    } catch { return null; }
  }

  function agreementPageHtml(template, content, filePath, isTemplate = false) {
    const page = isTemplate ? window.agreementPage.copyTemplate(template, filePath) : template;
    return window.agreementPage.replaceContent(page, content);
  }

  async function readPagesFile(connection, repository, webPath) {
    for (const repositoryPath of [webPath, `docs/${webPath}`]) {
      const payload = await readRemoteFile(connection, repositoryPath, repository);
      if (payload) return { payload, repositoryPath };
    }
    return null;
  }

  async function syncSubjectAgreementPages(connection, subject, allowSharedPage = false) {
    for (const [key, label] of AGREEMENT_FIELDS) {
      const agreement = subject.agreements?.[key];
      const url = typeof agreement === 'object' ? String(agreement.url || '').trim() : String(agreement || '').trim();
      const target = agreementPageTarget(url, key, allowSharedPage);
      if (!target) continue;
      const templatePath = `legal/${({ userAgreement: 'user-agreement.html', technicalSupport: 'technical-support.html', privacyPolicy: 'privacy-policy.html', membershipAgreement: 'membership-agreement.html' })[key]}`;
      const currentPage = await readPagesFile(connection, target.repository, target.filePath);
      const templatePage = currentPage || await readPagesFile(connection, target.repository, templatePath);
      if (!templatePage?.payload?.content) throw new Error(`${label}页面不存在，无法保存`);
      const template = fromBase64(templatePage.payload.content);
      const content = agreement && typeof agreement === 'object' && Object.prototype.hasOwnProperty.call(agreement, 'content') ? String(agreement.content || '') : undefined;
      const page = agreementPageHtml(template, content, target.filePath, !currentPage);
      if (currentPage && page === template) continue;
      const repositoryPath = currentPage?.repositoryPath || (templatePage.repositoryPath.startsWith('docs/') ? `docs/${target.filePath}` : target.filePath);
      const body = {
        message: `${content ? '更新' : '生成'}${label}页面`,
        content: toBase64(page)
      };
      if (currentPage?.payload?.sha) body.sha = currentPage.payload.sha;
      await githubRequest(connection, 'PUT', `/repos/${target.repository}/contents/${encodePath(repositoryPath)}`, body);
      const savedPage = await readRemoteFile(connection, repositoryPath, target.repository);
      if (!savedPage?.content || fromBase64(savedPage.content) !== page) throw new Error(`${label}页面写入校验失败`);
    }
  }

  async function readDirectory(connection) {
    const payload = await readRemoteFile(connection, DIRECTORY_FILE);
    if (!payload) return { document: { subjects: [], apps: [] }, sha: null };
    let document = decodeContent(payload, '应用目录');
    if (Array.isArray(document)) document = { apps: document };
    if (!document || typeof document !== 'object') throw new Error('应用目录内容格式有误');
    if (!Array.isArray(document.apps) && Array.isArray(document.applications)) document.apps = document.applications;
    if (!Array.isArray(document.apps)) document.apps = [];
    if (!Array.isArray(document.subjects)) document.subjects = [];
    return { document, sha: payload.sha };
  }

  function normaliseSubject(input) {
    const name = String(input?.name || '').trim();
    if (!name) throw new Error('请输入主体名称');
    const agreements = {};
    AGREEMENT_FIELDS.forEach(([key, label]) => {
      const value = input?.agreements?.[key];
      const url = typeof value === 'object' && value ? String(value.url || '').trim() : String(value || '').trim();
      if (url && !/^https?:\/\//i.test(url)) throw new Error(`${label}链接需以 http:// 或 https:// 开头`);
      agreements[key] = { url };
      if (value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, 'content')) agreements[key].content = String(value.content || '');
    });
    const environment = String(input?.appStoreConnect?.environment || '').trim();
    if (environment && (Array.from(environment).length > 255 || /[\u0000-\u001f\u007f]/.test(environment))) throw new Error('GitHub Environment 名称不能超过 255 个字符或包含控制字符，支持中文');
    return { id: String(input?.id || randomId()), name, agreements, appStoreConnect: environment ? { environment } : null };
  }

  async function saveSubject(connection, input, connectionId) {
    const { document, sha } = await readDirectory(connection);
    const subject = normaliseSubject(input);
    const accountEnvironment = subject.appStoreConnect?.environment?.toLowerCase();
    if (accountEnvironment && document.subjects.some((item) => item?.id !== subject.id && item?.appStoreConnect?.environment?.toLowerCase() === accountEnvironment)) throw new Error('该 GitHub Environment 已被其他主体使用，请为当前主体配置独立账号');
    const index = document.subjects.findIndex((item) => item?.id === subject.id);
    if (index >= 0) document.subjects[index] = { ...document.subjects[index], ...subject };
    else document.subjects.push(subject);
    const result = await writeDirectory(connection, document, sha, index >= 0 ? '更新主体协议入口' : '创建主体');
    if (connectionId) cacheApps(connectionId, await listApps(connection));
    return { ...result, subject, subjects: document.subjects };
  }

  async function getAgreementPage(connection, key, url) {
    const target = agreementPageTarget(url, key, true);
    if (!target) throw new Error('请使用对应的 GitHub Pages 协议链接');
    const currentPage = await readPagesFile(connection, target.repository, target.filePath);
    const fileName = { userAgreement: 'user-agreement.html', technicalSupport: 'technical-support.html', privacyPolicy: 'privacy-policy.html', membershipAgreement: 'membership-agreement.html' }[key];
    const page = currentPage || await readPagesFile(connection, target.repository, `legal/${fileName}`);
    if (!page?.payload?.content) throw new Error('协议页面不存在，无法读取');
    return { html: fromBase64(page.payload.content), url: currentPage ? url : `https://${target.repository.split('/')[0]}.github.io/${target.repository.split('/')[1]}/legal/${fileName}` };
  }

  async function saveAgreementHtml(connection, key, url, content) {
    if (!agreementPageTarget(url, key, true)) throw new Error('请使用对应的 GitHub Pages 协议链接');
    await syncSubjectAgreementPages(connection, { agreements: { [key]: { url, content } } }, true);
    return { saved: true };
  }

  async function listApps(connection) {
    const { document } = await readDirectory(connection);
    const entries = document.apps.map((item) => {
      if (!item || typeof item !== 'object') return null;
      const fileName = String(item.fileName || item.file || '').trim();
      if (!fileName) return null;
      return {
        ...item,
        name: String(item.name || item.displayName || fileName.replace(/\.json$/i, '')),
        fileName,
        path: fileName
      };
    }).filter(Boolean);
    const apps = [...entries];
    const commonEntries = [...entries];
    entries.slice().forEach((item) => {
      const common = commonEntries
        .filter((candidate) => candidate.fileName !== item.fileName && item.fileName.startsWith(candidate.fileName.replace(/\.json$/i, '')))
        .sort((a, b) => b.fileName.length - a.fileName.length)
        .find((candidate) => {
          const suffix = item.fileName.slice(candidate.fileName.replace(/\.json$/i, '').length, -5);
          try { return /^[0-9a-f]{64}$/i.test(suffix); } catch { return false; }
        });
      if (!common) return;
      const suffix = item.fileName.slice(common.fileName.replace(/\.json$/i, '').length, -5);
      apps.splice(apps.indexOf(item), 1);
      {
        common.versions = Array.isArray(common.versions) ? common.versions : [];
        if (!common.versions.some((version) => version.fileName === item.fileName)) common.versions.push({ version: '', fileName: item.fileName, status: item.status || 'review' });
      }
    });
    return apps;
  }

  async function versionFileName(commonFilePath, version) {
    const clean = String(version || '').trim();
    if (!/^\d+(?:\.\d+){0,2}$/.test(clean)) throw new Error('版本号需填写类似 1、1.0 或 1.0.0');
    const common = String(commonFilePath || '').replace(/\.json$/i, '');
    return `${common}${await versionHash(clean)}.json`;
  }

  function findDirectoryApp(directory, filePath) {
    return directory.apps.find((item) => (item.fileName || item.file) === filePath);
  }

  function versionDocument(document, status, version) {
    if (status === 'online') {
      const output = window.configJSON.omitEmptyFields(clone(document));
      output.app ||= {};
      output.app.version = String(version || '').trim();
      return output;
    }
    return clone(Array.isArray(document?.paylist) ? document.paylist : []);
  }

  async function createVersion(connection, commonFilePath, version, connectionId) {
    const filePath = await versionFileName(commonFilePath, version);
    const commonPayload = await readRemoteFile(connection, commonFilePath);
    if (!commonPayload) throw new Error('没有找到通用 JSON');
    if (await readRemoteFile(connection, filePath)) throw new Error(`版本 ${version} 已存在`);
    const { document: directory, sha: directorySha } = await readDirectory(connection);
    const common = findDirectoryApp(directory, commonFilePath);
    if (!common) throw new Error('应用目录中没有登记通用 JSON');
    const document = versionDocument(decodeContent(commonPayload, '通用配置'), 'review');
    const result = await writeRemoteJson(connection, filePath, document, null, `创建版本 ${filePath}`);
    common.versions = Array.isArray(common.versions) ? common.versions : [];
    common.versions.push({ version: String(version).trim(), fileName: filePath, status: 'review' });
    const directoryResult = await writeDirectory(connection, directory, directorySha, '登记版本');
    if (connectionId) { cacheApps(connectionId, await listApps(connection)); cacheApp(connectionId, { path: filePath, sha: result.sha, document, metadata: { ...common, fileName: filePath, version: String(version).trim(), status: 'review' } }); }
    return { ...result, path: filePath, document, version: String(version).trim(), status: 'review', directorySha: directoryResult.sha };
  }

  async function setVersionStatus(connection, commonFilePath, filePath, status, connectionId) {
    if (!['review', 'online'].includes(status)) throw new Error('版本状态不正确');
    const commonPayload = await readRemoteFile(connection, commonFilePath);
    const versionPayload = await readRemoteFile(connection, filePath);
    if (!commonPayload || !versionPayload) throw new Error('没有找到通用 JSON 或版本 JSON');
    const { document: directory, sha: directorySha } = await readDirectory(connection);
    const common = findDirectoryApp(directory, commonFilePath);
    const version = common?.versions?.find((item) => item.fileName === filePath);
    if (!version) throw new Error('应用目录中没有登记这个版本');
    const document = versionDocument(decodeContent(commonPayload, '通用配置'), status, version.version);
    const result = await writeRemoteJson(connection, filePath, document, versionPayload.sha, `更新版本配置 ${filePath}`);
    version.status = status;
    await writeDirectory(connection, directory, directorySha, '更新版本记录');
    if (connectionId) { cacheApps(connectionId, await listApps(connection)); cacheApp(connectionId, { path: filePath, sha: result.sha, document, metadata: { ...common, fileName: filePath, version: version.version, status } }); }
    return { ...result, path: filePath, document, status, version: version.version };
  }

  async function syncVersions(connection, commonFilePath, connectionId) {
    const commonPayload = await readRemoteFile(connection, commonFilePath);
    if (!commonPayload) throw new Error('没有找到通用 JSON');
    const { document: directory } = await readDirectory(connection);
    const common = findDirectoryApp(directory, commonFilePath);
    if (!common) throw new Error('应用目录中没有登记通用 JSON');
    const commonDocument = decodeContent(commonPayload, '通用配置');
    const results = [];
    for (const version of (common.versions || [])) {
      const payload = await readRemoteFile(connection, version.fileName);
      if (!payload) continue;
      const document = versionDocument(commonDocument, version.status, version.version);
      const result = await writeRemoteJson(connection, version.fileName, document, payload.sha, `同步版本 ${version.fileName}`);
      results.push({ fileName: version.fileName, version: version.version, status: version.status, sha: result.sha });
      if (connectionId) cacheApp(connectionId, { path: version.fileName, sha: result.sha, document, metadata: { ...common, fileName: version.fileName, commonFileName: commonFilePath, version: version.version, status: version.status } });
    }
    if (connectionId) cacheApps(connectionId, await listApps(connection));
    return { commonFilePath, results };
  }

  async function deleteVersion(connection, commonFilePath, filePath, connectionId) {
    const payload = await readRemoteFile(connection, filePath);
    if (!payload) throw new Error('没有找到这个版本文件');
    const { document: directory, sha: directorySha } = await readDirectory(connection);
    const common = findDirectoryApp(directory, commonFilePath);
    if (!common?.versions?.some((item) => item.fileName === filePath)) throw new Error('应用目录中没有登记这个版本');
    await deleteRemoteFile(connection, filePath, payload.sha, `删除版本 ${filePath}`);
    common.versions = common.versions.filter((item) => item.fileName !== filePath);
    await writeDirectory(connection, directory, directorySha, '删除版本记录');
    if (connectionId) cacheApps(connectionId, await listApps(connection));
    return { path: filePath };
  }

  async function writeRemoteJson(connection, filePath, document, sha, message) {
    const repo = normalizeRepo(connection.repo);
    const body = {
      message: message || `更新配置 ${filePath}`,
      content: toBase64(`${JSON.stringify(document, null, 4)}\n`)
    };
    if (sha) body.sha = sha;
    const payload = await githubRequest(connection, 'PUT', `/repos/${repo}/contents/${encodePath(filePath)}`, body);
    return { path: payload.content?.path || filePath, sha: payload.content?.sha || null, commit: payload.commit?.html_url || null };
  }

  async function deleteRemoteFile(connection, filePath, sha, message = `删除应用配置 ${filePath}`) {
    const repo = normalizeRepo(connection.repo);
    await githubRequest(connection, 'DELETE', `/repos/${repo}/contents/${encodePath(filePath)}`, { message, sha });
  }

  async function writeDirectory(connection, document, sha, message = '更新应用目录') {
    return writeRemoteJson(connection, DIRECTORY_FILE, document, sha, message);
  }

  async function readApp(connection, filePath) {
    const payload = await readRemoteFile(connection, filePath);
    if (!payload) throw new Error('没有找到这个应用的配置');
    const document = decodeContent(payload, '应用配置');
    const { document: directory } = await readDirectory(connection);
    const item = directory.apps.find((entry) => (entry.fileName || entry.file) === filePath);
    const parent = item ? null : directory.apps.find((entry) => entry.versions?.some((version) => version.fileName === filePath));
    const version = parent?.versions?.find((entry) => entry.fileName === filePath);
    const metadata = item ? {
      ...item,
      name: String(item.name || item.displayName || filePath.replace(/\.json$/i, '')),
      fileName: filePath
    } : parent ? { ...parent, name: String(parent.name || filePath.replace(/\.json$/i, '')), fileName: filePath, commonFileName: parent.fileName, version: version.version, status: version.status } : { name: filePath.replace(/\.json$/i, ''), fileName: filePath };
    return { path: payload.path, sha: payload.sha, document, metadata };
  }

  function cacheApps(connectionId, apps) {
    const cache = readCache();
    const entry = cache.connections[connectionId] || { apps: [], documents: {} };
    entry.apps = apps;
    entry.updatedAt = new Date().toISOString();
    cache.connections[connectionId] = entry;
    writeCache(cache);
  }

  function cacheApp(connectionId, result) {
    const cache = readCache();
    const entry = cache.connections[connectionId] || { apps: [], documents: {} };
    entry.documents ||= {};
    entry.documents[result.path] = result;
    entry.updatedAt = new Date().toISOString();
    cache.connections[connectionId] = entry;
    writeCache(cache);
  }

  function cachedApps(connectionId) {
    const apps = readCache().connections[connectionId]?.apps;
    return Array.isArray(apps) ? apps : null;
  }

  function cachedApp(connectionId, filePath) {
    return readCache().connections[connectionId]?.documents?.[filePath] || null;
  }

  function cleanFileStem(input) {
    const value = String(input || '').trim().replace(/\.json$/i, '');
    if (!value) return '';
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(value)) throw new Error('英文文件名需以字母开头，只能使用字母、数字、下划线或短横线');
    return value;
  }

  function randomLetters(length = 8) {
    const alphabet = 'abcdefghijklmnopqrstuvwxyz';
    const bytes = new Uint8Array(length);
    window.crypto?.getRandomValues(bytes);
    return [...bytes].map((byte) => alphabet[byte % alphabet.length]).join('');
  }

  function uniqueFileName(directory, requestedName) {
    const used = new Set(directory.apps.map((item) => String(item.fileName || item.file || '').toLowerCase()));
    const stem = cleanFileStem(requestedName);
    if (stem) {
      const candidate = `${stem}.json`;
      if (used.has(candidate.toLowerCase())) throw new Error('这个英文文件名已被使用，请换一个名称');
      return candidate;
    }
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const candidate = `app-${randomLetters()}.json`;
      if (!used.has(candidate.toLowerCase())) return candidate;
    }
    throw new Error('暂时无法生成唯一名称，请手动填写英文文件名');
  }

  function validateAppInfo(input) {
    const name = String(input.name || '').trim();
    if (!name) throw new Error('请输入应用中文名称');
    const packageName = String(input.packageName || '').trim();
    const appStoreUrl = appStoreReference(input.appStoreUrl).url;
    return { name, packageName, appStoreUrl, subjectId: String(input.subjectId || '').trim() };
  }

  async function writeApp(connection, filePath, document, sha, message, metadata, connectionId) {
    if (metadata?.commonFileName && metadata.status !== 'online') {
      document = clone(Array.isArray(document) ? document : (Array.isArray(document?.paylist) ? document.paylist : []));
    } else document = window.configJSON.omitEmptyFields(document);
    const result = await writeRemoteJson(connection, filePath, document, sha, message || `更新应用配置 ${filePath}`);
    if (metadata) {
      const { document: directory, sha: directorySha } = await readDirectory(connection);
      const index = directory.apps.findIndex((item) => (item.fileName || item.file) === filePath);
      if (index < 0) {
        const parent = directory.apps.find((item) => item.versions?.some((version) => version.fileName === filePath));
        if (parent) {
          const versionEntry = parent.versions.find((version) => version.fileName === filePath);
          const nextVersion = metadata.status === 'online' ? String(document.app?.version || metadata.version || '').trim() : versionEntry.version;
          if (metadata.status === 'online' && nextVersion && versionEntry.version !== nextVersion) {
            versionEntry.version = nextVersion;
            await writeDirectory(connection, directory, directorySha, '更新版本号');
          }
          if (connectionId) cacheApp(connectionId, { path: result.path || filePath, sha: result.sha, document, metadata });
          return result;
        }
        throw new Error('应用目录中已找不到此应用，配置内容已保存，请刷新后重试');
      }
      const info = validateAppInfo(metadata);
      const currentInfo = directory.apps[index];
      if (currentInfo.name !== info.name || (currentInfo.packageName || '') !== info.packageName || (currentInfo.appStoreUrl || '') !== info.appStoreUrl || (currentInfo.subjectId || '') !== info.subjectId) {
        directory.apps[index] = { ...currentInfo, ...info, fileName: filePath };
        await writeDirectory(connection, directory, directorySha, '更新应用信息');
      }
    }
    if (connectionId) cacheApp(connectionId, { path: result.path || filePath, sha: result.sha, document, metadata });
    return result;
  }

  // Keep the existing directory schema: the editor accepts an ID, the directory stores its URL.
  function appStoreReference(input) {
    const value = String(input || '').trim();
    if (!value) return { appId: '', url: '', country: '' };
    let appId = value.match(/^(?:id)?([1-9]\d*)$/i)?.[1];
    let country = '';
    if (!appId) {
      let url;
      try { url = new URL(value); } catch { throw new Error('请输入纯数字商店 ID，例如 1234567890'); }
      if (url.protocol !== 'https:' || !['apps.apple.com', 'itunes.apple.com'].includes(url.hostname)) throw new Error('请输入商店 ID 或有效的 App Store 链接');
      appId = url.pathname.match(/\/id([1-9]\d*)(?:\/|$)/i)?.[1];
      country = url.pathname.match(/^\/([a-z]{2})(?:\/|$)/i)?.[1]?.toLowerCase() || '';
    }
    if (!appId) throw new Error('没有找到有效的商店 ID');
    return { appId, country, url: `https://apps.apple.com/${country ? `${country}/` : ''}app/id${appId}` };
  }

  async function lookupAppStoreVersion(input) {
    const reference = appStoreReference(input);
    if (!reference.appId) throw new Error('请输入商店 ID');
    const countries = [...new Set([reference.country || 'cn', 'us'])];
    for (const country of countries) {
      const query = new URLSearchParams({ id: reference.appId, country, entity: 'software' });
      const response = await fetch(`https://itunes.apple.com/lookup?${query}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error(`获取商店信息失败 (${response.status})`);
      const payload = await response.json();
      const app = payload.results?.find((item) => String(item.trackId) === reference.appId && item.bundleId);
      if (!app) continue;
      return { appId: reference.appId, appStoreUrl: reference.url, bundleId: app.bundleId, version: String(app.version || '') };
    }
    throw new Error('未找到已上架的应用；未上架应用请填写包名后获取 App 状态');
  }

  async function saveAppStoreInfo(connectionId, filePath, input, result) {
    const connection = getConnection(readState(), connectionId);
    const reference = appStoreReference(input);
    if (!reference.appId || reference.appId !== result.appId) throw new Error('商店 ID 已改变，请重新获取');
    const { document: directory, sha } = await readDirectory(connection);
    const app = directory.apps.find((item) => (item.fileName || item.file) === filePath || item.versions?.some((version) => version.fileName === filePath));
    if (!app) throw new Error('应用目录中已找不到此应用，请刷新后重试');
    if (app.packageName && app.packageName.trim() !== result.bundleId) throw new Error('商店 ID 与已保存的包名不一致，请确认后重试');
    const updates = { appStoreUrl: reference.url, packageName: app.packageName?.trim() || result.bundleId };
    Object.assign(app, updates);
    await writeDirectory(connection, directory, sha, '更新商店信息并补齐应用包名');
    const cache = readCache();
    const entry = cache.connections[connectionId];
    if (entry) {
      const commonPath = app.fileName || app.file;
      for (const item of entry.apps || []) {
        if ((item.fileName || item.file || item.path) === commonPath) Object.assign(item, updates);
      }
      for (const [path, item] of Object.entries(entry.documents || {})) {
        if (path === commonPath || app.versions?.some((version) => version.fileName === path)) Object.assign(item.metadata ||= {}, updates);
      }
      writeCache(cache);
    }
    return updates;
  }

  async function exportConnections() {
    const state = readState();
    const content = JSON.stringify(state, null, 2);
    const blob = new Blob([content], { type: 'application/json' });
    const file = typeof File === 'function' ? new File([blob], '连接配置.cfg', { type: 'application/json' }) : null;
    if (file && navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ title: '连接配置', files: [file] });
        return { canceled: false };
      } catch (error) {
        if (error.name === 'AbortError') return { canceled: true };
      }
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = '连接配置.cfg';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { canceled: false };
  }

  function importConnections() {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.cfg,.json,application/json';
      input.onchange = async () => {
        try {
          if (!input.files?.[0]) return resolve({ canceled: true });
          const imported = JSON.parse(await input.files[0].text());
          if (!imported || !Array.isArray(imported.connections)) throw new Error('文件格式不正确');
          const current = readState();
          const byRepo = new Map(current.connections.map((item) => [item.repo, item]));
          imported.connections.forEach((item) => {
            const connection = validateConnection(item);
            const existing = byRepo.get(connection.repo);
            byRepo.set(connection.repo, existing ? { ...existing, ...connection, id: existing.id } : connection);
          });
          const next = { connections: [...byRepo.values()], activeConnectionId: imported.activeConnectionId || current.activeConnectionId };
          if (!next.connections.some((item) => item.id === next.activeConnectionId)) next.activeConnectionId = next.connections[0]?.id || null;
          writeState(next);
          resolve({ canceled: false, state: next });
        } catch (error) { reject(error); }
      };
      input.click();
    });
  }

  window.desktopAPI = {
    appStoreReference,
    lookupAppStoreVersion,
    saveAppStoreInfo,
    getState: async () => readState(),
    saveConnection: async (input) => {
      const state = readState();
      const connection = validateConnection(input);
      const index = state.connections.findIndex((item) => item.id === connection.id);
      if (index >= 0) state.connections[index] = connection; else state.connections.push(connection);
      state.activeConnectionId = connection.id;
      writeState(state);
      return { state, connection };
    },
    deleteConnection: async (connectionId) => {
      const state = readState();
      state.connections = state.connections.filter((item) => item.id !== connectionId);
      if (state.activeConnectionId === connectionId) state.activeConnectionId = state.connections[0]?.id || null;
      writeState(state);
      return state;
    },
    activateConnection: async (connectionId) => {
      const state = readState();
      getConnection(state, connectionId);
      state.activeConnectionId = connectionId;
      writeState(state);
      return state;
    },
    listSubjects: async (connectionId) => {
      const state = readState();
      const { document } = await readDirectory(getConnection(state, connectionId));
      return document.subjects || [];
    },
    saveSubject: async (connectionId, input) => saveSubject(getConnection(readState(), connectionId), input, connectionId),
    getAgreementPage: async (connectionId, key, url) => getAgreementPage(getConnection(readState(), connectionId), key, url),
    saveAgreementPage: async (connectionId, key, url, content) => saveAgreementHtml(getConnection(readState(), connectionId), key, url, content),
    exportConnections,
    importConnections,
    listApps: async (connectionId) => {
      const state = readState();
      try {
        const apps = await listApps(getConnection(state, connectionId));
        cacheApps(connectionId, apps);
        return apps;
      } catch (error) {
        const cached = cachedApps(connectionId);
        if (cached) return cached;
        throw error;
      }
    },
    getApp: async (connectionId, filePath) => {
      const state = readState();
      try {
        const result = await readApp(getConnection(state, connectionId), filePath);
        cacheApp(connectionId, result);
        return result;
      } catch (error) {
        const cached = cachedApp(connectionId, filePath);
        if (cached) return cached;
        throw error;
      }
    },
    saveApp: async ({ connectionId, filePath, document, sha, message, metadata }) => {
      const state = readState();
      if (!document || typeof document !== 'object' || (Array.isArray(document) && !(metadata?.commonFileName && metadata.status !== 'online'))) throw new Error('通用及上线配置需为对象，审核配置可为套餐数组');
      return writeApp(getConnection(state, connectionId), filePath, document, sha, message, metadata, connectionId);
    },
    deleteApp: async (connectionId, filePath) => {
      const state = readState();
      const connection = getConnection(state, connectionId);
      if (!filePath || filePath === DIRECTORY_FILE) throw new Error('不能删除应用目录');
      const payload = await readRemoteFile(connection, filePath);
      if (!payload) throw new Error('没有找到这个应用的配置');
      const { document: directory, sha: directorySha } = await readDirectory(connection);
      const index = directory.apps.findIndex((item) => (item.fileName || item.file) === filePath);
      if (index < 0) throw new Error('应用目录中没有登记这个应用');
      await deleteRemoteFile(connection, filePath, payload.sha, `删除应用 ${filePath}`);
      directory.apps.splice(index, 1);
      await writeDirectory(connection, directory, directorySha, '更新应用目录');
      const cache = readCache();
      if (cache.connections[connectionId]) {
        cache.connections[connectionId].apps = directory.apps;
        delete cache.connections[connectionId].documents?.[filePath];
        writeCache(cache);
      }
      return { path: filePath };
    },
    testRequest: async (connectionId, filePath) => {
      const state = readState();
      const result = await readApp(getConnection(state, connectionId), filePath);
      return { path: result.path, document: result.document, metadata: result.metadata };
    },
    createVersion: async (connectionId, commonFilePath, version) => createVersion(getConnection(readState(), connectionId), commonFilePath, version, connectionId),
    setVersionStatus: async (connectionId, commonFilePath, filePath, status) => setVersionStatus(getConnection(readState(), connectionId), commonFilePath, filePath, status, connectionId),
    deleteVersion: async (connectionId, commonFilePath, filePath) => deleteVersion(getConnection(readState(), connectionId), commonFilePath, filePath, connectionId),
    syncVersions: async (connectionId, commonFilePath) => syncVersions(getConnection(readState(), connectionId), commonFilePath, connectionId),
    createApp: async (connectionId, input) => {
      const state = readState();
      const connection = getConnection(state, connectionId);
      const info = validateAppInfo(input);
      const { document: directory, sha: directorySha } = await readDirectory(connection);
      if (!info.subjectId || !directory.subjects.some((item) => item?.id === info.subjectId)) throw new Error('请先选择有效的主体');
      const filePath = uniqueFileName(directory, input.fileName);
      if (await readRemoteFile(connection, filePath)) throw new Error('这个英文文件名对应的配置已存在，请换一个名称');
      const document = window.configJSON.omitEmptyFields(DEFAULT_DOCUMENT);
      const result = await writeRemoteJson(connection, filePath, document, null, `创建应用 ${info.name}`);
      directory.apps.push({ ...info, fileName: result.path || filePath });
      try {
        const directoryResult = await writeDirectory(connection, directory, directorySha, '登记新应用');
        cacheApps(connectionId, directory.apps);
        cacheApp(connectionId, { path: result.path || filePath, sha: result.sha, document, metadata: info });
        return { ...result, document, metadata: info, directorySha: directoryResult.sha };
      } catch (error) {
        try { await deleteRemoteFile(connection, filePath, result.sha, `撤销未完成的应用创建 ${filePath}`); } catch { /* 保留原始错误 */ }
        throw new Error(`应用配置文件已创建，但应用目录更新失败：${error.message}`);
      }
    },
    openRepo: async (connectionId) => {
      const state = readState();
      const connection = getConnection(state, connectionId);
      window.open(`https://github.com/${normalizeRepo(connection.repo)}`, '_blank');
      return true;
    },
    getUserDataPath: async () => '本机应用存储'
  };
})();
