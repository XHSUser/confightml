// Stateless, read-only App Store Connect relay. Never accepts or stores .p8 keys.
const APPLE_ORIGIN = 'https://api.appstoreconnect.apple.com';
const LIVE_STATES = new Set(['READY_FOR_SALE', 'READY_FOR_DISTRIBUTION']);
const REMOVED_STATES = new Set(['REMOVED_FROM_SALE', 'DEVELOPER_REMOVED_FROM_SALE']);

function response(origin, payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Vary': 'Origin',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

async function sameSecret(first, second) {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([first, second].map((value) => crypto.subtle.digest('SHA-256', encoder.encode(value))));
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

function appleError(status) {
  if (status === 401) return 'Apple 认证失败，请检查 Issuer ID、Key ID、密钥和设备时间';
  if (status === 403) return '当前 API 密钥没有读取该应用的权限';
  if (status === 404) return '该账号下找不到应用，请检查主体账号、App ID 或 Bundle ID';
  if (status === 429) return 'Apple 请求过于频繁，请稍后刷新';
  return `App Store Connect 请求失败 (${status})`;
}

async function apple(path, token) {
  const url = new URL(path, APPLE_ORIGIN);
  if (url.origin !== APPLE_ORIGIN || !url.pathname.startsWith('/v1/')) throw new Error('Apple 分页地址无效');
  const result = await fetch(url.href, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(18000)
  });
  if (!result.ok) throw new Error(appleError(result.status));
  return result.json();
}

async function statusForApp(input, token) {
  const appId = String(input.appId || '');
  const bundleId = String(input.bundleId || '');
  if (!/^\d+$/.test(appId) && !/^[A-Za-z0-9][A-Za-z0-9.-]{1,254}$/.test(bundleId)) {
    throw new Error('请填写应用包名或有效的 App Store 商店链接');
  }
  let app;
  if (appId) {
    app = (await apple(`/v1/apps/${appId}`, token)).data;
    if (bundleId && app?.attributes?.bundleId !== bundleId) throw new Error('商店 App ID 与包名不一致，请修改应用信息');
  } else {
    const result = await apple(`/v1/apps?filter[bundleId]=${encodeURIComponent(bundleId)}&limit=2`, token);
    if (result.data?.length !== 1) throw new Error('该主体账号下找不到此包名的应用');
    app = result.data[0];
  }
  const versions = [];
  let next = `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=200`;
  // Bounded pagination keeps the relay within the Worker subrequest budget.
  for (let page = 0; next && page < 4; page += 1) {
    const payload = await apple(next, token);
    versions.push(...(payload.data || []));
    next = payload.links?.next || null;
  }
  if (next) throw new Error('应用版本记录过多，未读取完整，暂不判断上线状态');
  versions.sort((a, b) => {
    const date = Date.parse(b.attributes.createdDate || '') - Date.parse(a.attributes.createdDate || '');
    return date || String(b.attributes.versionString).localeCompare(String(a.attributes.versionString), 'en', { numeric: true });
  });
  const describe = (item) => item ? {
    id: item.id,
    version: item.attributes.versionString,
    state: item.attributes.appVersionState || item.attributes.appStoreState || 'UNKNOWN',
    platform: item.attributes.platform,
    createdDate: item.attributes.createdDate || null
  } : null;
  const items = versions.map(describe);
  const live = items.find((item) => LIVE_STATES.has(item.state)) || null;
  return {
    appId: app.id,
    bundleId: app.attributes.bundleId,
    name: app.attributes.name,
    release: live ? 'online' : items.some((item) => REMOVED_STATES.has(item.state)) ? 'removed' : 'unreleased',
    live,
    latest: items[0] || null,
    checkedAt: new Date().toISOString()
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((item) => item.trim()).filter(Boolean);
    if (!origin || !allowed.includes(origin)) return new Response('Origin not allowed', { status: 403 });
    if (new URL(request.url).pathname !== '/v1/status') return response(origin, { error: '接口不存在' }, 404);
    if (request.method === 'OPTIONS') return response(origin, {});
    if (request.method !== 'POST') return response(origin, { error: '仅支持 POST' }, 405);
    if (!env.PROXY_TOKEN) return response(origin, { error: '转发接口尚未设置 PROXY_TOKEN' }, 503);
    const credential = request.headers.get('Authorization') || '';
    if (!await sameSecret(credential, `Bearer ${env.PROXY_TOKEN}`)) return response(origin, { error: '转发接口访问令牌不正确' }, 401);
    if (!request.headers.get('Content-Type')?.includes('application/json')) return response(origin, { error: '请求格式错误' }, 415);
    const raw = await request.text();
    if (raw.length > 24000) return response(origin, { error: '请求过大' }, 413);
    let input;
    try { input = JSON.parse(raw); } catch { return response(origin, { error: '请求格式错误' }, 400); }
    if (typeof input.token !== 'string' || input.token.length > 4096 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(input.token)) return response(origin, { error: '缺少 Apple 签名凭证' }, 400);
    if (!Array.isArray(input.apps) || !input.apps.length || input.apps.length > 8) return response(origin, { error: '每批最多查询 8 个应用' }, 400);
    // Four workers maximum; per-app failures never overwrite another app's result.
    const results = new Array(input.apps.length);
    let cursor = 0;
    await Promise.all(Array.from({ length: Math.min(4, input.apps.length) }, async () => {
      while (cursor < input.apps.length) {
        const index = cursor++;
        const app = input.apps[index];
        try { results[index] = { key: String(app.key || ''), ...await statusForApp(app, input.token) }; }
        catch (error) { results[index] = { key: String(app?.key || ''), error: error.name === 'TimeoutError' ? 'Apple 请求超时，请重试' : error.message }; }
      }
    }));
    return response(origin, { results });
  }
};
