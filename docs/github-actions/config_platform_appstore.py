# Config Platform App Store Connect Status v1
"""Read-only Apple queries for workflow_dispatch. No third-party Python dependencies."""
import base64
import concurrent.futures
import datetime
import json
import os
import re
import random
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

APPLE = 'https://api.appstoreconnect.apple.com'
LIVE = {'READY_FOR_SALE', 'READY_FOR_DISTRIBUTION'}
REMOVED = {'REMOVED_FROM_SALE', 'DEVELOPER_REMOVED_FROM_SALE'}
OUT = Path('.asc-output')


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def directory():
    document = json.loads(Path('peizhi.json').read_text(encoding='utf-8'))
    if not isinstance(document, dict):
        raise ValueError('peizhi.json must contain subjects and apps')
    return document


def targets():
    value = json.loads(os.environ.get('ASC_TARGETS', '[]'))
    if not isinstance(value, list) or not all(isinstance(item, str) for item in value):
        raise ValueError('Invalid target filenames')
    return set(value)


def request_id():
    value = os.environ.get('ASC_REQUEST_ID', '')
    if not value and os.environ.get('GITHUB_EVENT_NAME') == 'schedule':
        # Both prepare and collect derive the same identifier, including workflow reruns.
        value = 'scheduled-' + os.environ.get('GITHUB_RUN_ID', '') + '-' + os.environ.get('GITHUB_RUN_ATTEMPT', '1')
    if not re.fullmatch(r'[a-zA-Z0-9-]{16,80}', value):
        raise ValueError('Invalid request identifier')
    return value


def selected_apps(document):
    selected = targets()
    return [app for app in document.get('apps', []) if isinstance(app, dict)
            and (app.get('fileName') or app.get('file'))
            and (not selected or (app.get('fileName') or app.get('file')) in selected)]


def identity(app, environment):
    return {'subjectId': str(app.get('subjectId') or ''), 'environment': environment,
            'packageName': str(app.get('packageName') or '').strip(),
            'appStoreUrl': str(app.get('appStoreUrl') or '').strip()}


def prepare():
    request_id()
    document = directory()
    subjects = {str(item['id']): item for item in document.get('subjects', []) if isinstance(item, dict) and item.get('id')}
    groups, errors = {}, {}
    if os.environ.get('ASC_MODE') == 'catalog':
        subject_id = os.environ.get('ASC_SUBJECT_ID', '')
        subject = subjects.get(subject_id, {})
        environment = str((subject.get('appStoreConnect') or {}).get('environment') or '')
        if not environment or len(environment) > 255 or re.search(r'[\x00-\x1f\x7f]', environment):
            raise ValueError('请先保存主体的 GitHub Environment 账号配置')
        groups[subject_id] = {'subjectId': subject_id, 'environment': environment, 'mode': 'catalog', 'apps': []}
    for app in selected_apps(document):
        if os.environ.get('ASC_MODE') == 'catalog':
            break
        subject_id = str(app.get('subjectId') or '')
        subject = subjects.get(subject_id, {})
        environment = str((subject.get('appStoreConnect') or {}).get('environment') or '')
        path = app.get('fileName') or app.get('file')
        if not environment or len(environment) > 255 or re.search(r'[\x00-\x1f\x7f]', environment):
            errors[path] = {**identity(app, environment), 'error': '请在该主体设置中填写 GitHub Environment，并配置 Apple 密钥', 'lastAttemptAt': now()}
            continue
        groups.setdefault(subject_id, {'subjectId': subject_id, 'environment': environment, 'mode': os.environ.get('ASC_MODE') or 'status', 'apps': []})['apps'].append({
            'fileName': path, 'subjectId': subject_id,
            'packageName': app.get('packageName') or '', 'appStoreUrl': app.get('appStoreUrl') or ''})
    if os.environ.get('ASC_MODE', 'status') == 'status' and not targets():
        # Top-level refresh also includes accounts with no configured platform apps yet.
        for subject_id, subject in subjects.items():
            environment = str((subject.get('appStoreConnect') or {}).get('environment') or '')
            if environment and len(environment) <= 255 and not re.search(r'[\x00-\x1f\x7f]', environment):
                groups.setdefault(subject_id, {'subjectId': subject_id, 'environment': environment, 'apps': []})
    if os.environ.get('GITHUB_EVENT_NAME') == 'schedule':
        groups = dict(random.sample(list(groups.items()), len(groups)))
    matrix = []
    for index, group in enumerate(groups.values()):
        matrix.append({**group, 'index': index})
    if len(matrix) > 200:
        raise ValueError('Too many subjects in a single run')
    write(OUT / 'unconfigured.json', errors)
    with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as output:
        output.write('matrix=' + json.dumps({'include': matrix}, separators=(',', ':')) + '\n')
        output.write('has_subjects=' + ('true' if matrix else 'false') + '\n')


def b64(value):
    return base64.urlsafe_b64encode(value).decode('ascii').rstrip('=')


def jwt(key_file):
    current = int(time.time())
    header = b64(json.dumps({'alg': 'ES256', 'kid': os.environ['ASC_KEY_ID'], 'typ': 'JWT'}).encode())
    claims = b64(json.dumps({'iss': os.environ['ASC_ISSUER_ID'], 'iat': current - 15,
                            'exp': current + 180, 'aud': 'appstoreconnect-v1'}).encode())
    message = (header + '.' + claims).encode('ascii')
    signed = subprocess.run(['openssl', 'dgst', '-sha256', '-sign', str(key_file)],
                            input=message, capture_output=True)
    if signed.returncode:
        raise ValueError('无法使用 .p8 密钥签名，请检查 Environment 中的 ASC_PRIVATE_KEY')
    der = signed.stdout
    # OpenSSL produces an ASN.1 SEQUENCE of two INTEGERs; JOSE requires raw r || s.
    def length_at(offset):
        length = der[offset]
        offset += 1
        if length & 0x80:
            count = length & 0x7f
            length = int.from_bytes(der[offset:offset + count], 'big')
            offset += count
        return length, offset
    if not der or der[0] != 0x30:
        raise ValueError('签名格式错误')
    _, offset = length_at(1)
    parts = []
    for _ in range(2):
        if der[offset] != 2:
            raise ValueError('签名格式错误')
        size, offset = length_at(offset + 1)
        parts.append(int.from_bytes(der[offset:offset + size], 'big').to_bytes(32, 'big'))
        offset += size
    return message.decode('ascii') + '.' + b64(b''.join(parts))


def apple(path, token):
    url = urllib.parse.urljoin(APPLE, path)
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != 'https' or parsed.netloc != 'api.appstoreconnect.apple.com' or not parsed.path.startswith('/v1/'):
        raise ValueError('Apple 分页地址无效')
    request = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + token, 'Accept': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=25) as result:
            return json.load(result)
    except urllib.error.HTTPError as error:
        messages = {401: 'Apple 认证失败，请检查该主体的 Issuer ID、Key ID 和 .p8',
                    403: '该主体的 Apple API 密钥没有读取此应用的权限',
                    404: '该主体的 Apple 账号下找不到应用', 429: 'Apple 请求频繁，请稍后重试'}
        raise ValueError(messages.get(error.code, f'Apple 请求失败 ({error.code})')) from None
    except (urllib.error.URLError, TimeoutError):
        raise ValueError('连接 Apple 接口失败或超时，请重新获取') from None


def resolve_app(app, key_file):
    token = jwt(key_file)
    bundle = str(app.get('packageName') or '').strip()
    store_url = urllib.parse.urlparse(str(app.get('appStoreUrl') or '').strip())
    match = re.search(r'/id(\d+)(?:/|$)', store_url.path) if store_url.hostname in ('apps.apple.com', 'itunes.apple.com') else None
    if match:
        item = apple('/v1/apps/' + match.group(1), token)['data']
        if bundle and item['attributes']['bundleId'] != bundle:
            raise ValueError('商店 App ID 与包名不一致')
    elif re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9.-]{1,254}', bundle):
        data = apple('/v1/apps?filter[bundleId]=' + urllib.parse.quote(bundle, safe='') + '&limit=2', token).get('data', [])
        if len(data) != 1:
            raise ValueError('该主体的 Apple 账号下找不到此包名')
        item = data[0]
    else:
        raise ValueError('请填写应用包名或有效的 App Store 商店链接')
    return item


def app_status(app, key_file, icons=None):
    token = jwt(key_file)
    item = resolve_app(app, key_file)
    versions = []
    path = f"/v1/apps/{item['id']}/appStoreVersions?filter[platform]=IOS&limit=200"
    for _ in range(10):
        payload = apple(path, token)
        versions.extend(payload.get('data', []))
        path = payload.get('links', {}).get('next')
        if not path:
            break
    if path:
        raise ValueError('版本记录未完整读取，暂不判断上线状态')
    def version_order(version):
        attributes = version['attributes']
        number = tuple(int(part) if part.isdigit() else 0 for part in str(attributes.get('versionString', '')).split('.'))
        return str(attributes.get('createdDate') or ''), number
    versions.sort(key=version_order, reverse=True)
    records = [{'id': value['id'], 'version': value['attributes'].get('versionString', ''),
                'state': value['attributes'].get('appVersionState') or value['attributes'].get('appStoreState') or 'UNKNOWN',
                'platform': value['attributes'].get('platform'),
                'createdDate': value['attributes'].get('createdDate')} for value in versions]
    live = next((value for value in records if value['state'] in LIVE), None)
    return {'appId': item['id'], 'bundleId': item['attributes']['bundleId'],
            'name': item['attributes'].get('name', ''), 'live': live,
            'latest': records[0] if records else None,
            'previous': records[1] if len(records) > 1 else None,
            'history': records[:2],
            'release': 'online' if live else 'removed' if any(value['state'] in REMOVED for value in records) else 'unreleased',
            'iconUrl': (icons or {}).get(str(item['id']), ''),
            'checkedAt': now()}


def public_lookup(ids, country):
    query = urllib.parse.urlencode({'id': ','.join(map(str, ids)), 'country': country, 'entity': 'software'})
    try:
        with urllib.request.urlopen('https://itunes.apple.com/lookup?' + query, timeout=12) as response:
            return json.load(response).get('results', [])
    except (urllib.error.URLError, TimeoutError, ValueError):
        return []


def public_icons(ids):
    icons = {}
    for offset in range(0, len(ids), 100):
        chunk = ids[offset:offset + 100]
        for country in ('cn', 'us'):
            remaining = [value for value in chunk if str(value) not in icons]
            if not remaining:
                break
            for item in public_lookup(remaining, country):
                url = item.get('artworkUrl512') or item.get('artworkUrl100') or ''
                if url.startswith('https://'):
                    icons[str(item.get('trackId'))] = url
    return icons


def asset_url(asset):
    url = (asset or {}).get('templateUrl', '')
    for key, value in [('w', (asset or {}).get('width')), ('h', (asset or {}).get('height')), ('f', 'png')]:
        url = url.replace('{' + key + '}', str(value or ''))
    return url if url.startswith('https://') and '{' not in url else ''


def build_icon(app_id, key_file):
    try:
        payload = apple(f'/v1/builds?filter[app]={app_id}&sort=-uploadedDate&limit=1&include=icons', jwt(key_file))
        for icon in payload.get('included', []):
            if icon.get('type') == 'buildIcons':
                url = asset_url(icon.get('attributes', {}).get('iconAsset'))
                if url:
                    return url
    except Exception:
        pass  # An app without builds or icon permission still belongs in the list.
    return ''


def public_app(app_id, store_url=''):
    country = re.search(r'apps\.apple\.com/([a-z]{2})(?:/|$)', store_url, re.I)
    for region in dict.fromkeys([country.group(1).lower() if country else 'cn', 'us']):
        item = next((item for item in public_lookup([app_id], region) if str(item.get('trackId')) == str(app_id)), None)
        if item:
            images = []
            for key, device in [('screenshotUrls', 'iPhone'), ('ipadScreenshotUrls', 'iPad'), ('appletvScreenshotUrls', 'Apple TV')]:
                images.extend({'url': url, 'device': device, 'locale': region, 'source': 'App Store'} for url in item.get(key, []) if url.startswith('https://'))
            return {'iconUrl': item.get('artworkUrl512') or item.get('artworkUrl100') or '', 'images': images}
    return {}


def apple_items(path, key_file):
    seen = set()
    while path:
        if path in seen:
            raise ValueError('Apple 分页异常，请重新获取')
        seen.add(path)
        payload = apple(path, jwt(key_file))
        yield from payload.get('data', [])
        path = payload.get('links', {}).get('next')


def app_media(app, key_file):
    item = resolve_app(app, key_file)
    public = public_app(item['id'], app.get('appStoreUrl', ''))
    # App Store Connect holds the complete language/device matrix. The public
    # lookup remains a fallback for apps whose account does not expose assets.
    images = []
    versions = list(apple_items(f"/v1/apps/{item['id']}/appStoreVersions?filter[platform]=IOS&limit=200", key_file))
    versions.sort(key=lambda value: str(value.get('attributes', {}).get('createdDate') or ''), reverse=True)
    for version in versions[:1]:
        for locale in apple_items(f"/v1/appStoreVersions/{version['id']}/appStoreVersionLocalizations?limit=200", key_file):
            language = locale.get('attributes', {}).get('locale', '')
            for group in apple_items(f"/v1/appStoreVersionLocalizations/{locale['id']}/appScreenshotSets?limit=200", key_file):
                device = group.get('attributes', {}).get('screenshotDisplayType', '')
                for shot in apple_items(f"/v1/appScreenshotSets/{group['id']}/appScreenshots?limit=200", key_file):
                    attributes = shot.get('attributes', {})
                    asset = attributes.get('imageAsset') or {}
                    url = asset.get('templateUrl', '')
                    for key, value in [('w', asset.get('width')), ('h', asset.get('height')), ('f', 'png')]:
                        url = url.replace('{' + key + '}', str(value or ''))
                    if url.startswith('https://') and '{' not in url:
                        images.append({'url': url, 'device': device, 'locale': language, 'source': 'App Store Connect', 'fileName': attributes.get('fileName', '')})
    if not images:
        images = public.get('images', [])
    return {'appId': item['id'], 'iconUrl': public.get('iconUrl') or build_icon(item['id'], key_file), 'images': images, 'checkedAt': now()}


def account_catalog(subject, key_file, missing):
    environment = subject['environment']
    result = {'subjectId': subject['subjectId'], 'environment': environment, 'apps': [], 'lastAttemptAt': now()}
    try:
        if missing:
            raise ValueError('请在 GitHub Environment “' + environment + '” 中配置 ' + '、'.join(missing))
        path = '/v1/apps?limit=200&fields[apps]=name,bundleId,sku'
        seen_pages, apps = set(), {}
        while path:
            if path in seen_pages:
                raise ValueError('Apple 应用列表分页异常，请重新获取')
            seen_pages.add(path)
            payload = apple(path, jwt(key_file))
            for app in payload.get('data', []):
                attributes = app.get('attributes', {})
                if app.get('id') and attributes.get('bundleId'):
                    apps[app['id']] = {'appId': app['id'], 'name': attributes.get('name') or app['id'], 'bundleId': attributes['bundleId']}
            path = payload.get('links', {}).get('next')
        icons = public_icons(list(apps))
        for app in apps.values():
            app['iconUrl'] = icons.get(str(app['appId']), '')
        def add_icon(app):
            if not app['iconUrl']:
                app['iconUrl'] = build_icon(app['appId'], key_file)
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
            list(executor.map(add_icon, apps.values()))
        result.update({'apps': sorted(apps.values(), key=lambda app: (app['name'].casefold(), app['appId'])), 'checkedAt': now()})
    except Exception as error:
        result['error'] = str(error) if isinstance(error, ValueError) else '获取账号应用列表失败，请检查账号配置后重试'
    return result


def collect_catalogs(output, subjects, subject_ids):
    latest = output / 'catalogs' / 'latest.json'
    try:
        previous = json.loads(latest.read_text(encoding='utf-8')).get('catalogs', {})
    except (FileNotFoundError, ValueError):
        previous = {}
    incoming = {}
    for file in OUT.glob('catalog-*.json'):
        result = json.loads(file.read_text(encoding='utf-8'))
        incoming[result['subjectId']] = result
    for subject_id in subject_ids:
        subject = subjects.get(subject_id, {})
        environment = str((subject.get('appStoreConnect') or {}).get('environment') or '')
        if not environment:
            continue
        result = incoming.get(subject_id)
        if not result or result.get('environment') != environment:
            result = {'subjectId': subject_id, 'environment': environment, 'apps': [], 'error': '账号应用列表未获取完成或账号已变更，请重新获取', 'lastAttemptAt': now()}
        old = previous.get(subject_id, {})
        if result.get('error') and old.get('checkedAt') and old.get('environment') == environment:
            result.update({'apps': old['apps'], 'checkedAt': old['checkedAt']})
        previous[subject_id] = result
    previous = {key: value for key, value in previous.items() if key in subjects and value.get('environment') == (subjects[key].get('appStoreConnect') or {}).get('environment')}
    write(latest, {'catalogs': previous})
    return previous


def query():
    if os.environ.get('GITHUB_EVENT_NAME') == 'schedule':
        pause = random.randint(30, 180)
        print(f'Scheduled account delay: {pause} seconds', flush=True)
        time.sleep(pause)
    subject = json.loads(os.environ['ASC_SUBJECT'])
    environment = subject['environment']
    missing = [name for name in ('ASC_ISSUER_ID', 'ASC_KEY_ID', 'ASC_PRIVATE_KEY') if not os.environ.get(name)]
    results = {}
    with tempfile.TemporaryDirectory() as folder:
        key_file = Path(folder) / 'AuthKey.p8'
        key_file.write_text(os.environ.get('ASC_PRIVATE_KEY', ''), encoding='utf-8')
        key_file.chmod(0o600)
        if subject.get('mode') != 'media':
            catalog = account_catalog(subject, key_file, missing)
            write(OUT / f"catalog-{subject['index']}.json", catalog)
        icons = {str(app['appId']): app.get('iconUrl', '') for app in catalog.get('apps', [])} if subject.get('mode') != 'media' else {}
        if subject.get('mode') == 'catalog':
            write(OUT / f"subject-{subject['index']}.json", catalog)
            return
        def run(app):
            path = app.get('fileName') or app.get('file')
            result = {**identity(app, environment), 'lastAttemptAt': now()}
            try:
                if missing:
                    raise ValueError('请在 GitHub Environment “' + environment + '” 中配置 ' + '、'.join(missing))
                if subject.get('mode') == 'media':
                    data = app_media(app, key_file)
                else:
                    data = app_status(app, key_file, icons)
                    if os.environ.get('GITHUB_EVENT_NAME') == 'schedule':
                        try:
                            data['media'] = app_media(app, key_file)
                        except Exception as media_error:
                            data['mediaError'] = str(media_error) if isinstance(media_error, ValueError) else '宣传图获取失败，将保留上次缓存'
                result.update({'data': data, 'error': None})
            except Exception as error:
                result['error'] = str(error) if isinstance(error, ValueError) else '查询 Apple 状态失败，请检查账号配置后重试'
            return path, result
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
            for path, result in executor.map(run, subject['apps']):
                results[path] = result
    write(OUT / f"subject-{subject['index']}.json", results)


def collect():
    identifier = request_id()
    document = directory()
    output = Path('.appstore-connect')
    subjects = {str(item['id']): item for item in document.get('subjects', []) if isinstance(item, dict) and item.get('id')}
    if os.environ.get('ASC_MODE') == 'catalog':
        subject_id = os.environ.get('ASC_SUBJECT_ID', '')
        result = collect_catalogs(output, subjects, {subject_id}).get(subject_id, {
            'subjectId': subject_id, 'environment': '', 'apps': [], 'error': '主体已删除，请重新选择'})
        result = {**result, 'requestId': identifier}
        write(output / 'catalogs' / 'runs' / (identifier + '.json'), result)
        history = sorted((output / 'catalogs' / 'runs').glob('*.json'), key=lambda path: path.stat().st_mtime, reverse=True)
        for file in history[20:]:
            file.unlink()
        return
    if os.environ.get('ASC_MODE') == 'media':
        incoming = {}
        for file in OUT.glob('subject-*.json'):
            incoming.update(json.loads(file.read_text(encoding='utf-8')))
        for app in selected_apps(document):
            path = app.get('fileName') or app.get('file')
            current = identity(app, str((subjects.get(str(app.get('subjectId') or ''), {}).get('appStoreConnect') or {}).get('environment') or ''))
            result = incoming.get(path)
            if not result or any(result.get(key) != value for key, value in current.items()):
                incoming[path] = {**current, 'error': '宣传图查询未完成或应用信息已变更，请重新获取'}
        write(output / 'media' / 'runs' / (identifier + '.json'), {'requestId': identifier, 'apps': incoming})
        history = sorted((output / 'media' / 'runs').glob('*.json'), key=lambda path: path.stat().st_mtime, reverse=True)
        for file in history[20:]:
            file.unlink()
        return
    previous_file = output / 'latest.json'
    try:
        previous = json.loads(previous_file.read_text(encoding='utf-8')).get('apps', {})
    except (FileNotFoundError, ValueError):
        previous = {}
    before = dict(previous)
    incoming = {}
    for file in [OUT / 'unconfigured.json', *OUT.glob('subject-*.json')]:
        incoming.update(json.loads(file.read_text(encoding='utf-8')))
    subjects = {str(item['id']): item for item in document.get('subjects', []) if isinstance(item, dict) and item.get('id')}
    selected = selected_apps(document)
    subject_ids = set(subjects) if not targets() else {str(app.get('subjectId') or '') for app in selected}
    catalogs = collect_catalogs(output, subjects, subject_ids)
    keys = ('subjectId', 'environment', 'packageName', 'appStoreUrl')
    for app in selected:
        path = app.get('fileName') or app.get('file')
        subject = subjects.get(str(app.get('subjectId') or ''), {})
        environment = str((subject.get('appStoreConnect') or {}).get('environment') or '')
        current_identity = identity(app, environment)
        result = incoming.get(path)
        if not result or any(result.get(key) != current_identity.get(key) for key in keys):
            result = {**current_identity, 'error': '该主体的查询任务未完成，或应用信息已变更，请重新获取', 'lastAttemptAt': now()}
        old = previous.get(path, {})
        if result.get('error') and old.get('data') and all(old.get(key) == result.get(key) for key in keys):
            result['data'] = old['data']
        if result.get('data') and old.get('data', {}).get('iconUrl') and not result['data'].get('iconUrl') and all(old.get(key) == result.get(key) for key in keys):
            result['data']['iconUrl'] = old['data']['iconUrl']
        if result.get('data') and old.get('data', {}).get('media') and not result['data'].get('media') and all(old.get(key) == result.get(key) for key in keys):
            result['data']['media'] = old['data']['media']
        previous[path] = result
    valid_paths = {app.get('fileName') or app.get('file') for app in document.get('apps', []) if isinstance(app, dict)}
    previous = {key: value for key, value in previous.items() if key in valid_paths}
    try:
        changes = json.loads((output / 'changes.json').read_text(encoding='utf-8')).get('changes', [])
    except (FileNotFoundError, ValueError):
        changes = []
    events = []
    comparable = []
    for app in selected:
        path = app.get('fileName') or app.get('file')
        old, new = before.get(path, {}), previous.get(path, {})
        if not old.get('data') or not new.get('data') or new.get('error') or any(old.get(key) != new.get(key) for key in keys):
            continue
        comparable.append((old['data'], new['data']))
        old_state = (old['data'].get('latest') or {}).get('state')
        new_state = (new['data'].get('latest') or {}).get('state')
        if old_state and new_state and old_state != new_state:
            events.append({'id': identifier + '-review-' + path, 'type': 'review', 'path': path, 'subjectId': new.get('subjectId'), 'environment': new.get('environment'), 'name': app.get('name') or path, 'before': old_state, 'after': new_state, 'checkedAt': now()})
    if any((old.get('release') == 'online') != (new.get('release') == 'online') for old, new in comparable):
        old_count = sum(value.get('data', {}).get('release') == 'online' for path, value in before.items() if path in valid_paths)
        new_count = sum(value.get('data', {}).get('release') == 'online' for value in previous.values())
        if old_count != new_count:
            events.append({'id': identifier + '-online-count', 'type': 'online-count', 'before': old_count, 'after': new_count, 'checkedAt': now()})
    known = {event['id'] for event in changes}
    changes = (changes + [event for event in events if event['id'] not in known])[-200:]
    write(output / 'changes.json', {'changes': changes})
    result = {'requestId': identifier, 'checkedAt': now(), 'apps': previous, 'catalogs': catalogs, 'changes': changes}
    write(output / 'latest.json', result)
    write(output / 'runs' / (identifier + '.json'), result)
    history = sorted((output / 'runs').glob('*.json'), key=lambda path: path.stat().st_mtime, reverse=True)
    for file in history[20:]:
        file.unlink()


if __name__ == '__main__':
    commands = {'prepare': prepare, 'query': query, 'collect': collect}
    commands[sys.argv[1]]()
