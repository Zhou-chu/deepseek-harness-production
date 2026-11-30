"""Poll GitHub for the tested main build and apply its managed files transactionally."""
import json
import msvcrt
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import traceback
import urllib.error
import urllib.request
import uuid
import zipfile

from bundle import allowed, sha, HEX, ROOT

BASE = Path('E:/DeepSeekHarness-3199')
OPS = BASE / 'operations/github-cd'
REPOSITORY = 'Zhou-chu/deepseek-harness-production'


def run(*args, timeout=90, retries=0):
    tools = read(OPS / 'desktop.json', {}).get('tools', {})
    args = (tools.get(args[0], args[0]), *args[1:])
    for attempt in range(retries + 1):
        try:
            return subprocess.run(args, check=True, cwd=ROOT, capture_output=True, timeout=timeout,
                creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0)).stdout
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            if attempt >= retries:
                raise
            time.sleep(min(2 ** attempt, 10))


def api(path):
    return json.loads(run('gh', 'api', f'repos/{REPOSITORY}/{path}', retries=4))


def read(path, default=None):
    return json.loads(path.read_text(encoding='utf-8-sig')) if path.is_file() else default


def write(path, data):
    temp = path.with_name(path.name + '.tmp-' + uuid.uuid4().hex)
    temp.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
    os.replace(temp, path)


def destination(row):
    area, package, name = (row[k] for k in ('area', 'package', 'name'))
    allowed(area, package, name)
    if area == 'desktop':
        archive = read(OPS / 'desktop.json')['gtepArchive']
        assert re.fullmatch(r'source/home/\.native-history/[a-zA-Z0-9_-]+', archive)
        parent = BASE / archive / 'plugin'
    elif area == 'runtime':
        parent = BASE / 'runtime/0.2.2-rc.5/node_modules' / package
    else:
        parent = BASE / 'source/home/profiles/web/node_modules' / package
    parent = parent.resolve(strict=True)
    target = (parent / name).resolve()
    assert target.is_relative_to(parent) and target.is_relative_to(BASE.resolve())
    if area != 'desktop':
        meta = read(parent / 'package.json')
        assert meta['name'] == package and meta['version'] == row['version']
    return target


def load(archive, commit, last):
    plans = []
    seen = set()
    with zipfile.ZipFile(archive) as z:
        manifest = json.loads(z.read('manifest.json'))
        assert manifest['schema'] == 1 and manifest['commit'] == commit
        for i, row in enumerate(manifest['entries']):
            assert row['entry'] == f'payload/{i}' and HEX.fullmatch(row['sha256']) and HEX.fullmatch(row['baselineSha256'])
            assert z.getinfo(row['entry']).file_size <= 30 * 1024 * 1024
            content = z.read(row['entry'])
            assert sha(content) == row['sha256']
            target = destination(row)
            key = target.relative_to(BASE).as_posix()
            assert key not in seen
            seen.add(key)
            before = target.read_bytes() if target.is_file() else None
            checksum = sha(before) if before is not None else None
            if 'dsh-session-persistence-jsonl/lib/index.js' in key:
                assert content.count(b'const SESSION_REPLAY_MAX_BYTES = 256 * 1024 * 1024;') == 1
            assert checksum in {row['sha256'], row['baselineSha256'], last.get(key, row.get('sourceSha256'))}, key
            plans.append((key, target, before, content))
    assert set(last).issubset(seen), 'Removing a managed file requires an explicit migration'
    return plans


def manage(action):
    run('pwsh', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(BASE / 'manage-dsh.ps1'), action, timeout=300)


def probe(mode):
    return json.loads(run('node', 'ops/production-probe.mjs', str(BASE), mode, timeout=410))


def warm():
    return json.loads(run('node', 'ops/warmup.mjs', str(BASE), timeout=180))


def settle(timeout=90):
    """Wait until the freshly started Host answers light requests without a long event-loop stall."""
    deadline = time.monotonic() + timeout
    stable = 0
    while time.monotonic() < deadline:
        start = time.monotonic()
        try:
            urllib.request.urlopen('http://127.0.0.1:3199/', timeout=2).close()
        except urllib.error.HTTPError:
            pass
        except Exception:
            stable = 0
            time.sleep(1)
            continue
        stable = stable + 1 if time.monotonic() - start < 1 else 0
        if stable >= 3:
            return
        time.sleep(1)


def replace(target, content):
    if content is None:
        target.unlink(missing_ok=True)
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    temp = target.with_name(target.name + '.cd-' + uuid.uuid4().hex)
    try:
        temp.write_bytes(content)
        os.replace(temp, target)
    finally:
        temp.unlink(missing_ok=True)


def report(commit, phase, result):
    try:
        status = run('node', 'ops/sentry.mjs', commit, phase, result, timeout=12).decode(errors='replace').strip()
        if status in ('Sentry not configured', 'Sentry event accepted'):
            print(status, flush=True)
    except (subprocess.SubprocessError, OSError):
        print('Observability delivery failed', flush=True)


def restore(snapshot):
    rows = read(snapshot / 'files.json')
    backups = []
    for row in rows:
        key = row['path']
        assert not Path(key).is_absolute() and '..' not in Path(key).parts
        target = (BASE / key).resolve()
        assert target.is_relative_to(BASE.resolve())
        expected = row['previousSha256']
        content = (snapshot / key).read_bytes() if expected else None
        assert content is None or sha(content) == expected
        current = sha(target.read_bytes()) if target.is_file() else None
        assert current in {expected, row['targetSha256']}
        backups.append((target, content))
    manage('Stop')
    for target, content in backups:
        replace(target, content)
    manage('Start')
    return probe('archive')


def copy_tree(source, target):
    result = subprocess.run(['robocopy', str(source), str(target), '/E', '/COPY:DAT', '/DCOPY:DAT', '/XJ',
        '/MT:8', '/R:1', '/W:1', '/NP', '/NFL', '/NDL'], stdout=subprocess.DEVNULL,
        timeout=240, creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode >= 8:
        raise RuntimeError('Could not copy the local rehearsal fixture')


def qualify_isolated(plans, *, concurrent_readers=1):
    settings = read(OPS / 'desktop.json')
    fixture = Path(settings['fixtureHome']).resolve(strict=True)
    live = (BASE / 'source/home').resolve(strict=True)
    assert not fixture.is_relative_to(live)
    assert next((fixture / 'sessions').glob('*/*/session.*.jsonl.zstd'), None)
    index = fixture / '.native-history' / Path(settings['gtepArchive']).name / 'manifest.json'
    assert index.is_file()
    production_runtime = BASE / 'runtime/0.2.2-rc.5'
    live_plugins = BASE / 'source/home/profiles/web/node_modules'
    companion_name = '@deepseek-harness/dsh-companion-connector'
    companion = (live_plugins / companion_name).resolve(strict=True)
    assert companion.is_relative_to(BASE.resolve())
    bridge = (BASE / settings['gtepArchive'] / 'plugin').resolve(strict=True)
    with tempfile.TemporaryDirectory(prefix='dsh-desktop-preflight-') as stage:
        stage = Path(stage).resolve()
        runtime = stage / 'runtime'
        home = stage / 'home'
        staged_plugins = home / 'profiles/web/node_modules'
        copy_tree(production_runtime, runtime)
        home.mkdir(exist_ok=True)
        run('node', '-e', 'require("node:fs").symlinkSync(process.argv[1], process.argv[2], "junction")',
            str(fixture / 'sessions'), str(home / 'sessions'))
        copy_tree(fixture / 'storages/session_projcache', home / 'storages/session_projcache')
        shutil.copy2(fixture / 'storages/workspace.json', home / 'storages/workspace.json')
        copy_tree(live_plugins, staged_plugins)
        if not (staged_plugins / companion_name / 'package.json').is_file():
            copy_tree(companion, staged_plugins / companion_name)
        for _, path, _, content in plans:
            if path.is_relative_to(production_runtime):
                replace(runtime / path.relative_to(production_runtime), content)
            elif path.is_relative_to(live_plugins):
                replace(staged_plugins / path.relative_to(live_plugins), content)
            elif path.is_relative_to(companion):
                replace(staged_plugins / companion_name / path.relative_to(companion), content)
            elif path.is_relative_to(bridge):
                replace(stage / 'bridge-overrides' / path.name, content)
        python = settings.get('tools', {}).get('python', 'python.exe')
        rehearsal_error = None
        try:
            result = run(python, 'ops/profile-rehearsal.py', str(stage), str(runtime), str(index),
                '--require-fast', '--browser', '--check-over-budget', '--check-plugin-inventory',
                '--concurrent-readers', str(concurrent_readers), timeout=420)
            return json.loads(result.decode('utf-8', errors='replace').splitlines()[-1])
        except subprocess.CalledProcessError as error:
            rehearsal_error = error
            raise
        finally:
            latest = max(stage.glob('run-*'), default=None)
            if latest is not None:
                saved = OPS / 'preflight-logs' / latest.name
                saved.mkdir(parents=True, exist_ok=True)
                for name in ('runtime.err.log', 'browser.err.log', 'browser-1.err.log', 'browser-concurrent.json', 'continue.out.log', 'continue.err.log', 'continue.json', 'list.json', 'browser.json', 'verified.json'):
                    if (latest / name).is_file(): shutil.copyfile(latest / name, saved / name)
                if rehearsal_error is not None:
                    (saved / 'rehearsal.out.log').write_bytes(rehearsal_error.stdout or b'')
                    (saved / 'rehearsal.err.log').write_bytes(rehearsal_error.stderr or b'')


def failure_details(stage, error):
    details = {'kind': type(error).__name__, 'stage': stage}
    if not isinstance(error, subprocess.CalledProcessError):
        return details
    details['exitCode'] = error.returncode
    if stage != 'browser-acceptance' or not error.stderr:
        return details
    lines = error.stderr.decode(errors='replace').splitlines()
    probe_prefix = 'production-probe-failure '
    allowed_phases = ('configuration', 'readiness', 'authentication', 'activity', 'replay-limit',
        'plugin-inventory', 'latest-page-api', 'older-page-api', 'browser-authentication', 'browser-launch', 'browser-navigation',
        'sidebar-header', 'sidebar-gtep-row', 'open-gtep', 'open-gtep-click', 'open-gtep-selected',
        'open-gtep-first-render', 'history-page-1', 'history-page-2',
        'history-page-3', 'native-rendering', 'sidebar-duration', 'same-process')
    for line in lines:
        if not line.startswith(probe_prefix):
            continue
        try:
            payload = json.loads(line[len(probe_prefix):])
            if payload['phase'] in allowed_phases:
                details['probe'] = {'phase': payload['phase'], **{key: payload[key] for key in ('name', 'code', 'cause')
                    if isinstance(payload.get(key), str) and re.fullmatch(r'[a-zA-Z0-9_/-]{1,80}', payload[key])}}
        except (TypeError, KeyError, ValueError, AttributeError):
            pass
        break
    prefix = 'Error: Sidebar session unavailable '
    for line in lines:
        if not line.startswith(prefix):
            continue
        try:
            raw = json.loads(line[len(prefix):])
            counts = raw['counts']
            def number(value):
                if type(value) is not int or not 0 <= value <= 10000000:
                    raise ValueError('Invalid diagnostic counter')
                return value
            stats = {'counts': {key: number(counts[key]) for key in ('workspaces', 'sessions', 'overflow')},
                'list': [{'recent': row['recent'] is True, 'ms': number(row['ms'])} for row in raw['list'][:8]],
                'pending': [{'path': row['path'], 'ms': number(row['ms'])} for row in raw['pending'][:8]
                    if row['path'] in ('/api/session/list', '/api/session/page', '/api/session/events')]}
            details['browserPhase'] = prefix + json.dumps(stats, separators=(',', ':'))
        except (TypeError, KeyError, ValueError):
            pass
        break
    prefix = 'Error: GTEP first render unavailable '
    for line in lines:
        if line.startswith(prefix):
            details['browserPhase'] = line[:900]
            break
    return details


def promote(run_id, commit, plans):
    changed = [(key, target, before, content) for key, target, before, content in plans if before != content]
    if not changed:
        return {'phase': 'already-installed', 'qualification': probe('archive')}
    profile = BASE / 'source/home/profiles/web'
    config_paths = [profile / name for name in ('package.json','cordis.yml','cordis.patch.yml','compatibility.json')]
    config_paths.append(BASE / 'desktop-host.patch.yml')
    fingerprint = sha(b'\0'.join([commit.encode(), *(file.read_bytes() if file.exists() else b'' for file in config_paths),
        *(sha(before).encode() if before is not None else b'' for _, _, before, _ in plans)]))
    qualified = OPS / ('qualification-' + fingerprint + '.json')
    try:
        qualification = read(qualified)
        if qualification is None:
            qualification = qualify_isolated(plans)
            write(qualified, qualification)
    except Exception as error:
        return {'phase': 'rejected-in-isolation', 'kind': type(error).__name__}
    try:
        probe('idle')
    except subprocess.SubprocessError:
        return {'phase': 'deferred', 'isolation': qualification, 'commit': commit}
    if api('git/ref/heads/main')['object']['sha'] != commit:
        return {'phase': 'deferred', 'isolation': qualification, 'commit': commit}
    snapshot = OPS / 'backups' / str(run_id)
    snapshot.mkdir(parents=True, exist_ok=True)
    write(snapshot / 'files.json', [{'path': key, 'previousSha256': sha(before) if before is not None else None,
                                     'targetSha256': sha(content)} for key, _, before, content in changed])
    for key, _, before, _ in changed:
        if before is not None:
            output = snapshot / key
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_bytes(before)
    write(OPS / 'pending.json', {'run': run_id, 'commit': commit})
    stage = 'stop-service'
    try:
        manage('Stop')
        stage = 'replace-managed-files'
        for key, path, before, content in changed:
            replace(path, content)
        stage = 'start-service'
        manage('Start')
        stage = 'settle-service'
        settle()
        stage = 'warmup'
        try:
            warm()
        except subprocess.SubprocessError:
            pass
        stage = 'browser-acceptance'
        production = probe('browser')
        return {'phase': 'deployed', 'files': len(changed), 'isolation': qualification, 'qualification': production}
    except BaseException as error:
        details = failure_details(stage, error)
        try:
            write(snapshot / 'acceptance-failure.json', details)
        except OSError:
            pass
        restored = restore(snapshot)
        report(commit, 'browser', 'rolled-back')
        return {'phase': 'rolled-back', 'qualification': restored, 'failure': details}


def poll():
    receipt = OPS / 'receipt.json'
    previous = read(receipt, {})
    pending_path = OPS / 'pending.json'
    pending = read(pending_path)
    if pending:
        if previous.get('attemptedRun') != pending['run']:
            assert isinstance(pending['run'], int)
            restored = restore(OPS / 'backups' / str(pending['run']))
            previous = {**previous, 'attemptedRun': pending['run'], 'phase': 'rolled-back', 'qualification': restored}
            write(receipt, previous)
            report(pending['commit'], 'deployment', 'rolled-back')
        pending_path.unlink()
    commit = api('git/ref/heads/main')['object']['sha']
    assert re.fullmatch('[a-f0-9]{40}', commit)
    endpoint = 'actions/workflows/pipeline.yml/runs?branch=main&event=push&status=success&per_page=1'
    rows = api(endpoint)['workflow_runs']
    if rows and rows[0]['head_sha'] == commit:
        selected = rows[0]
        assert selected['head_repository']['full_name'] == REPOSITORY and selected['head_branch'] == 'main'
        run_id = selected['id']
        download = ['gh', 'run', 'download', str(run_id), '--repo', REPOSITORY, '--name', 'desktop-release']
    else:
        if not read(OPS / 'desktop.json', {}).get('allowVerifiedLocalReleases'):
            return {'phase': 'awaiting-current-main-checks'}
        owner = REPOSITORY.split('/')[0]
        statuses = api(f'commits/{commit}/statuses?per_page=100')
        status = next((item for item in statuses if item['context'] == 'desktop/local-ci'), None)
        if not status or status['state'] != 'success' or status['creator']['login'] != owner:
            return {'phase': 'awaiting-current-main-checks'}
        tag = 'desktop-' + commit
        release = api(f'releases/tags/{tag}')
        assert release['author']['login'] == owner and not release['draft']
        assert api(f'git/ref/tags/{tag}')['object']['sha'] == commit
        run_id = release['id']
        download = ['gh', 'release', 'download', tag, '--repo', REPOSITORY, '--pattern', 'desktop.zip']
    if previous.get('attemptedRun') == run_id:
        return previous
    with tempfile.TemporaryDirectory(prefix='dsh-release-') as temp:
        run(*download, '--dir', temp, timeout=600)
        plans = load(Path(temp) / 'desktop.zip', commit, previous.get('managedFiles', {}))
        if api('git/ref/heads/main')['object']['sha'] != commit:
            return {'phase': 'awaiting-current-main-checks'}
        status = promote(run_id, commit, plans)
    if status['phase'] == 'deferred':
        return status
    managed = previous.get('managedFiles', {})
    if status['phase'] in ('deployed', 'already-installed'):
        managed = {key: sha(content) for key, _, _, content in plans}
    result = {**status, 'attemptedRun': run_id, 'commit': commit, 'managedFiles': managed}
    write(receipt, result)
    pending_path.unlink(missing_ok=True)
    report(commit, 'deployment', status['phase'])
    return result


if __name__ == '__main__':
    OPS.mkdir(parents=True, exist_ok=True)
    with (OPS / 'controller.lock').open('a+b') as lock:
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            raise SystemExit(0)
        try:
            result = poll()
            write(OPS / 'status.json', {key: val for key, val in result.items() if key != 'managedFiles'})
            print(result['phase'], flush=True)
        except Exception as error:
            write(OPS / 'status.json', {'phase': 'failed', 'kind': type(error).__name__})
            try:
                detail = traceback.format_exc()
                if isinstance(error, subprocess.CalledProcessError):
                    detail += '\nstdout:\n' + (error.stdout or b'')[:8192].decode(errors='replace')
                    detail += '\nstderr:\n' + (error.stderr or b'')[:8192].decode(errors='replace')
                (OPS / 'last-error.log').write_text(detail[-20000:], encoding='utf-8')
            except OSError:
                pass
            report('unavailable', 'deployment', 'failed')
            raise
