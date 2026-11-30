"""Rehearse a desktop release with locally copied production profile dependencies and sessions."""
import argparse
import http.cookiejar
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import uuid

import yaml


ROOT = Path(__file__).resolve().parents[1]
BASE = Path('E:/DeepSeekHarness-3199')
sys.stdout.reconfigure(encoding='utf-8')
sys.stderr.reconfigure(encoding='utf-8')
PROFILE = BASE / 'source/home/profiles/web'
NODE = 'C:/Program Files/nodejs/node.exe'
TOKEN = re.compile(rb'https?://[^\s/]+/\?token=([A-Za-z0-9_-]+)')


class LocalLoader(yaml.SafeLoader):
    pass


LocalLoader.yaml_implicit_resolvers = {
    key: [rule for rule in rules if rule[0] != 'tag:yaml.org,2002:bool']
    for key, rules in yaml.SafeLoader.yaml_implicit_resolvers.items()
}
LocalLoader.add_implicit_resolver('tag:yaml.org,2002:bool', re.compile(r'^(?:true|false)$', re.I), list('tTfF'))


def resolve_local_tag(loader, node):
    raw = loader.construct_scalar(node)
    match = re.fullmatch(r"dshHomePath\(['\"]([A-Za-z0-9_.-]+)['\"]\)", raw)
    if match:
        return {'$rehearsalHome': match[1]}
    if re.fullmatch(r'Number\(process\.env\.DSH_RELAY_(?:PLAIN_)?PORT \?\? \d+\)', raw):
        return 0
    if raw == "process.env.DSH_RELAY_TLS ?? 'self-signed'":
        return 'self-signed'
    raise ValueError('Unrecognized host-local configuration expression')


LocalLoader.add_constructor('tag:yaml.org,2002:js', resolve_local_tag)


def loopback_port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def scrub(value, home, env, key=''):
    if isinstance(value, dict):
        if '$rehearsalHome' in value:
            return str(home / value['$rehearsalHome'])
        return {k: scrub(v, home, env, k) for k, v in value.items()}
    if isinstance(value, list):
        return [scrub(v, home, env, key) for v in value]
    if not isinstance(value, str):
        return value
    if key.lower() in {'apikeyenv', 'secretenv', 'tokenenv', 'passwordenv'}:
        if re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,100}', value):
            env[value] = 'isolated-placeholder-value-0000000000000000'
        return value
    if key.lower() in {'apikey', 'secret', 'token', 'password', 'authorization', 'cookie'}:
        return 'isolated-placeholder-value-0000000000000000'
    if re.match(r'^https?://', value) and key.lower() in {'baseurl', 'endpoint', 'publicbaseurl', 'url'}:
        return 'http://127.0.0.1:1'
    if key.lower() in {'keypath', 'devicesfile', 'skillsdir', 'statedir'} and re.match(r'^[A-Za-z]:[/\\]', value):
        return str(home / 'local-config' / key)
    return value


def render_profile(home, env, bridge=None):
    dest = home / 'profiles/web'
    original = json.loads((PROFILE / 'package.json').read_text(encoding='utf-8-sig'))
    for name, spec in original['dependencies'].items():
        if spec.startswith('file:'):
            installed = dest / 'node_modules' / name
            assert (installed / 'package.json').is_file(), name
            original['dependencies'][name] = json.loads((installed / 'package.json').read_text(encoding='utf-8-sig'))['version']
    (dest / 'package.json').write_text(json.dumps(original), encoding='utf-8')
    (dest / 'cordis.yml').write_text((PROFILE / 'cordis.yml').read_text(encoding='utf-8-sig'), encoding='utf-8')
    if (PROFILE / 'compatibility.json').is_file():
        shutil.copyfile(PROFILE / 'compatibility.json', dest / 'compatibility.json')
    rows = yaml.load((PROFILE / 'cordis.patch.yml').read_text(encoding='utf-8-sig'), Loader=LocalLoader)
    patch = scrub(rows, home, env)
    for row in patch:
        for entry in row.get('insert', [row]):
            id = entry.get('id')
            if id == 'mcp-chrome-devtools':
                entry['disabled'] = True
            if id == 'connection':
                entry['config'] = {'trustedHosts': []}
            if id == 'remote-ssh':
                entry['config'] = {'profiles': [], 'workspaces': []}
            if id == 'companion-connector':
                entry.setdefault('config', {}).update(host='127.0.0.1', port=loopback_port())
            if id == 'relay':
                entry.setdefault('config', {}).update(bind='127.0.0.1', port=loopback_port(), publicHostnames=[])
            if id == 'web-ui-remote-web-ui':
                entry.setdefault('config', {}).update(lanBind=False, autoTunnel=False, relay=False)
            if id == 'large-fork-hotfix':
                source = BASE / 'packages/large-fork-hotfix'
                local = home / 'local-package/large-fork-hotfix'
                shutil.copytree(source, local, dirs_exist_ok=True, ignore=shutil.ignore_patterns('node_modules', '*.log'))
                entry['name'] = (local / 'index.cjs').as_uri()
            if id == 'gtep-native-history':
                if bridge is None:
                    entry['disabled'] = True
                else:
                    entry['name'] = bridge.as_uri()
    patch.extend([{'id': 'experimental-inspector', 'config': {'captureFetch': False, 'port': loopback_port()}},
                  {'id': 'web-ui-agents', 'disabled': True}])
    (dest / 'cordis.patch.yml').write_text(yaml.safe_dump(patch, sort_keys=False), encoding='utf-8')
    return len(original.get('dependencies', {})), len(original['dsh']['profile']['bundles'])


def wait_for_boot(process, log, timeout=230):
    until = time.monotonic() + timeout
    while time.monotonic() < until:
        if process.poll() is not None:
            raise RuntimeError(f'Isolated Harness terminated with exit code {process.returncode}')
        if match := TOKEN.search(log.read_bytes()):
            return match[1].decode('ascii')
        time.sleep(.4)
    raise TimeoutError('Isolated Harness did not announce readiness')


def http_rpc(port, token, method, args, timeout):
    root = f'http://127.0.0.1:{port}'
    op = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    op.open(root + '/?token=' + token, timeout=10).close()
    body = {'type': 'client-request', 'rpcId': str(uuid.uuid4()), 'method': method, 'payload': {'args': args}}
    req = urllib.request.Request(root + '/api/' + method, data=json.dumps(body).encode(),
        headers={'Content-Type': 'application/json', 'Origin': root})
    start = time.monotonic()
    try:
        with op.open(req, timeout=timeout) as response:
            data = json.load(response)['result']
        return data, round((time.monotonic() - start) * 1000)
    except TimeoutError:
        return None, round((time.monotonic() - start) * 1000)


def http_check(port, token, cursor, timeout):
    data, ms = http_rpc(port, token, 'session/list', {'_request': {'cursor': cursor} if cursor else {}}, timeout)
    if data is None:
        return {'ms': ms, 'error': 'timeout'}
    value = data.get('value', {})
    return {'ms': ms, 'ok': data.get('ok'), 'rows': len(value.get('items', [])),
        'hasOlder': bool(value.get('hasOlder')), 'error': data.get('error', {}).get('code')}


def check_plugin_inventory(port, token, timeout=20):
    """Measure the cold inventory RPC while polling a cheap route for event-loop stalls."""
    root = f'http://127.0.0.1:{port}'
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    opener.open(root + '/?token=' + token, timeout=10).close()
    samples = []
    stop = threading.Event()

    def poll():
        while not stop.is_set():
            start = time.monotonic()
            try:
                with opener.open(root + '/api/skin-center/v2/catalog', timeout=5) as response:
                    response.read()
                samples.append(round((time.monotonic() - start) * 1000))
            except TimeoutError:
                samples.append(5000)
            except Exception:
                samples.append(round((time.monotonic() - start) * 1000))
            stop.wait(.25)

    monitor = threading.Thread(target=poll, daemon=True)
    monitor.start()
    try:
        data, ms = http_rpc(port, token, 'pluginInventory/list', {}, timeout)
    finally:
        stop.set()
        monitor.join(10)
    value = (data or {}).get('value', {})
    result = {'ms': ms, 'ok': bool(data and data.get('ok')), 'entries': len(value.get('entries', [])),
        'presets': len(value.get('agentPresets') or []), 'maxMonitorMs': max(samples, default=0)}
    if not result['ok']:
        raise RuntimeError(f"Plugin inventory failed: {result}")
    if ms >= 5000:
        raise RuntimeError(f"Plugin inventory blocked the Host for {ms}ms: {result}")
    if result['maxMonitorMs'] >= 2000:
        raise RuntimeError(f"Plugin inventory stalled the Host event loop: {result}")
    return result



def stage_bridge(home, runtime, archive):
    dest = home / '.native-history' / archive.parent.name
    dest.mkdir(parents=True, exist_ok=True)
    for item in archive.parent.glob('*.zst'):
        to = dest / item.name
        if not to.exists():
            shutil.copyfile(item, to)
    shutil.copyfile(archive, dest / 'manifest.json')
    code = BASE / 'source/home/.native-history' / archive.parent.name / 'plugin'
    modules = runtime / 'node_modules/@deepseek-ai'
    (dest / 'plugin').mkdir(exist_ok=True)
    prefix = (BASE / 'runtime/0.2.2-rc.5/node_modules/@deepseek-ai').as_uri() + '/'
    overrides = home.parent / 'bridge-overrides'
    names = {item.name for item in code.glob('*.mjs')}
    names.update(item.name for item in overrides.glob('*.mjs'))
    for name in sorted(names):
        candidate = overrides / name
        source = candidate if candidate.is_file() else code / name
        if not source.is_file():
            continue
        text = source.read_text(encoding='utf-8').replace(prefix, modules.as_uri() + '/')
        (dest / 'plugin' / name).write_text(text, encoding='utf-8')
    return dest / 'plugin/archive-bridge.mjs'


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument('stage', type=Path)
    cli.add_argument('runtime', type=Path)
    cli.add_argument('archive', type=Path)
    cli.add_argument('--full', action='store_true')
    cli.add_argument('--browser', action='store_true')
    cli.add_argument('--concurrent-readers', type=int, choices=(1, 2), default=1)
    cli.add_argument('--check-plugin-inventory', action='store_true')
    cli.add_argument('--require-fast', action='store_true')
    cli.add_argument('--legacy-check', action='store_true')
    cli.add_argument('--check-over-budget', action='store_true')
    args = cli.parse_args()
    stage, runtime, archive = (p.resolve(strict=True) for p in (args.stage, args.runtime, args.archive))
    assert not stage.is_relative_to(BASE.resolve())
    home = stage / 'home'
    presets = BASE / 'source/home/.agent-presets'
    if presets.is_dir():
        shutil.copytree(presets, home / '.agent-presets', dirs_exist_ok=True)
    manifest = json.loads(archive.read_text(encoding='utf-8-sig'))
    target = manifest['id']
    if not isinstance(target, str) or not re.fullmatch(r'session-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', target):
        raise ValueError('Invalid archive session identifier')
    original = next((home / 'sessions').glob(f'*/{target}/session.v4.jsonl.zstd')).stat()
    assert original.st_mtime_ns // 1_000_000 == manifest['modifiedSourceMs'] and original.st_size == manifest['compressedSourceBytes']
    env = {k: v for k, v in os.environ.items() if not re.search(r'^(DSH_|HCP_|MNEMON_|THOUGHTDAG_|NODE_|.*_PROXY$)|TOKEN|SECRET|PASSWORD|API_?KEY', k, re.I)}
    env.update(DSH_HOME=str(home), MNEMON_DATA_DIR=str(home / 'mnemon'),
        DSH_SOAK_PASSIVE_HISTORY='1', DSH_SOAK_BYTE_CACHE='1', DSH_RELAY_BIND='127.0.0.1',
        DSH_REHEARSAL_SLOW_MODEL='1',
        HTTP_PROXY='http://127.0.0.1:1', HTTPS_PROXY='http://127.0.0.1:1', NODE_USE_ENV_PROXY='1', NO_PROXY='localhost,127.0.0.1')
    bridge = stage_bridge(home, runtime, archive)
    plugins, bundles = render_profile(home, env, bridge=bridge)
    out = stage / ('run-' + str(time.time_ns()))
    out.mkdir()
    print(json.dumps({'run': str(out), 'plugins': plugins, 'bundles': bundles}), flush=True)
    log = out / 'runtime.out.log'
    port = loopback_port()
    advertised = 'desktop-rehearsal.invalid'
    host = out / 'desktop-host.patch.yml'
    host.write_text(yaml.safe_dump([{'id': 'connection', 'name': '@deepseek-ai/dsh-client-connection', 'config': {'trustedHosts': [advertised]}},
        {'id': 'web-ui-agents', 'disabled': True}, {'id': 'web-ui-remote-web-ui', 'config': {'publicBaseUrl': 'https://' + advertised + '/',
         'lanBind': False, 'requirePairingForLan': True, 'autoTunnel': False, 'relay': False}}]), encoding='utf-8')
    command = [NODE, '--use-system-ca', '--max-old-space-size=4096', '--import', (ROOT / 'ops/sidebar-trace.mjs').as_uri(),
        str(runtime / 'node_modules/@deepseek-ai/dsh/lib/bin.js'), 'web', '--patch', str(host), '--port', str(port), '--no-open',
        '--public-url', 'https://' + advertised + '/', '--trusted-host', advertised]
    with log.open('wb') as stdout, (out / 'runtime.err.log').open('wb') as stderr:
        process = subprocess.Popen(command, cwd=stage, env=env, stdout=stdout, stderr=stderr, creationflags=subprocess.CREATE_NO_WINDOW)
    try:
        token = wait_for_boot(process, log)
        assert port != 3199
        print(json.dumps({'port': port, 'pid': process.pid}), flush=True)
        proof = {}
        browser = None
        if args.browser:
            request = {'address': {'kind': 'session', 'sessionId': target}, 'maxMessages': 120}
            latest, _ = http_rpc(port, token, 'session/page', {'request': request}, 20)
            assert latest and latest['ok']
            first = latest['value']['records'][0]['event']['seq']
            request.update(throughSeq=latest['value']['cursor'], beforeSeq=first)
            older, _ = http_rpc(port, token, 'session/page', {'request': request}, 20)
            assert older and older['ok'] and older['value']['records'][-1]['event']['seq'] == first - 1
            command = [NODE, 'ops/isolated-browser.mjs', str(port), str(log), target]
            readers = [subprocess.Popen(command, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                creationflags=subprocess.CREATE_NO_WINDOW) for _ in range(args.concurrent_readers)]
            results = []
            try:
                for reader in readers:
                    stdout, stderr = reader.communicate(timeout=155)
                    results.append((reader.returncode, stdout, stderr))
            finally:
                for reader in readers:
                    if reader.poll() is None:
                        reader.kill()
                        reader.communicate()
            for i, (code, stdout, stderr) in enumerate(results):
                if code:
                    (out / ('browser.err.log' if i == 0 else f'browser-{i}.err.log')).write_bytes(stderr)
                    raise RuntimeError('Isolated browser acceptance failed')
            browser = json.loads(results[0][1])
            if args.concurrent_readers > 1:
                (out / 'browser-concurrent.json').write_text(json.dumps([json.loads(row[1]) for row in results], indent=2), encoding='utf-8')
            print(results[0][1].decode(), flush=True)
            (out / 'browser.json').write_text(json.dumps(browser, indent=2), encoding='utf-8')
            command = [NODE, 'ops/isolated-continue.mjs', str(port), str(log), target]
            continued = subprocess.run(command, cwd=ROOT, capture_output=True, timeout=300,
                creationflags=subprocess.CREATE_NO_WINDOW)
            (out / 'continue.out.log').write_bytes(continued.stdout)
            (out / 'continue.err.log').write_bytes(continued.stderr)
            if continued.returncode:
                raise RuntimeError('Isolated continuation acceptance failed')
            try:
                proof['continue'] = json.loads(continued.stdout)
            except json.JSONDecodeError as error:
                raise RuntimeError('Isolated continuation returned invalid evidence') from error
            (out / 'continue.json').write_text(json.dumps(proof['continue'], indent=2), encoding='utf-8')
            print(continued.stdout.decode(), flush=True)
        recent = http_check(port, token, None if args.full else 'sidebar:recent', 30)
        (out / 'list.json').write_text(json.dumps(recent, indent=2), encoding='utf-8')
        print(json.dumps(recent), flush=True)
        proof.update(recent)
        if args.require_fast:
            assert recent.get('ok') and recent['ms'] < 12000
            assert recent.get('hasOlder') or recent.get('rows', 0) < 64, recent
        if args.check_plugin_inventory:
            proof['pluginInventory'] = check_plugin_inventory(port, token)
            print(json.dumps(proof['pluginInventory']), flush=True)
        if browser is not None:
            proof['browser'] = browser
            models, model_ms = http_rpc(port, token, 'session/modelCatalog', {}, 12)
            assert models and models['ok'] and model_ms < 8000
            assert any(row['id'] == 'rehearsal-slow-model' for row in models['value']['failures'])
            proof['slowModelCatalogMs'] = model_ms
        if args.legacy_check:
            proof['fullList'] = http_check(port, token, None, 30)
        guard = runtime / 'node_modules/@deepseek-ai/dsh-session-persistence-jsonl/lib/index.js'
        assert guard.read_bytes().count(b'const SESSION_REPLAY_MAX_BYTES = 256 * 1024 * 1024;') == 1
        proof['replayLimitMiB'] = 256
        if args.check_over_budget:
            candidates = sorted((archive.parent.parent).glob('gtep-*/manifest.json'))
            other = next(json.loads(item.read_text(encoding='utf-8-sig'))['id'] for item in candidates if item != archive)
            assert other != target and next((home / 'sessions').glob(f'*/{other}/session.v4.jsonl.zstd'))
            refusal, ms = http_rpc(port, token, 'session/page', {'request': {
                'address': {'kind': 'session', 'sessionId': other}, 'maxMessages': 50}}, 40)
            assert refusal and not refusal['ok'] and '256 MiB replay budget' in refusal['error']['message']
            proof['oversizedReplayRejected'] = True
            proof['oversizedReplayMs'] = ms
        (out / 'verified.json').write_text(json.dumps(proof, indent=2), encoding='utf-8')
        print(json.dumps(proof), flush=True)
    finally:
        process.terminate()
        process.wait(20)


if __name__ == '__main__':
    main()
