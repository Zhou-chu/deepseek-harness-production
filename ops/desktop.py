"""Poll GitHub for the tested main build and apply its managed files transactionally."""
import json
import msvcrt
import os
from pathlib import Path
import re
import subprocess
import tempfile
import uuid
import zipfile

from bundle import allowed, sha, HEX, ROOT

BASE = Path('E:/DeepSeekHarness-3199')
OPS = BASE / 'operations/github-cd'
REPOSITORY = 'Zhou-chu/deepseek-harness-production'


def run(*args, timeout=90):
    tools = read(OPS / 'desktop.json', {}).get('tools', {})
    args = (tools.get(args[0], args[0]), *args[1:])
    return subprocess.run(args, check=True, cwd=ROOT, capture_output=True, timeout=timeout,
        creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0)).stdout


def api(path):
    return json.loads(run('gh', 'api', f'repos/{REPOSITORY}/{path}'))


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
    run('pwsh', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(BASE / 'manage-dsh.ps1'), action, timeout=140)


def probe(mode):
    return json.loads(run('node', 'ops/production-probe.mjs', str(BASE), mode, timeout=410))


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
        run('node', 'ops/sentry.mjs', commit, phase, result, timeout=12)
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


def promote(run_id, commit, plans):
    changed = [(key, target, before, content) for key, target, before, content in plans if before != content]
    if not changed:
        return {'phase': 'already-installed', 'qualification': probe('archive')}
    try:
        probe('idle')
    except subprocess.SubprocessError:
        return {'phase': 'deferred'}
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
    try:
        manage('Stop')
        for key, path, before, content in changed:
            replace(path, content)
        manage('Start')
        qualification = probe('browser')
        return {'phase': 'deployed', 'files': len(changed), 'qualification': qualification}
    except BaseException:
        restored = restore(snapshot)
        report(commit, 'browser', 'rolled-back')
        return {'phase': 'rolled-back', 'qualification': restored}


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
    endpoint = 'actions/workflows/pipeline.yml/runs?branch=main&event=push&status=success&per_page=1'
    rows = api(endpoint)['workflow_runs']
    if not rows:
        return {'phase': 'awaiting-github-checks'}
    selected = rows[0]
    assert selected['head_repository']['full_name'] == REPOSITORY and selected['head_branch'] == 'main'
    run_id, commit = selected['id'], selected['head_sha']
    assert re.fullmatch('[a-f0-9]{40}', commit)
    if previous.get('attemptedRun') == run_id:
        return previous
    if api('git/ref/heads/main')['object']['sha'] != commit:
        return {'phase': 'awaiting-current-main-checks'}
    with tempfile.TemporaryDirectory(prefix='dsh-release-') as temp:
        run('gh', 'run', 'download', str(run_id), '--repo', REPOSITORY, '--name', 'desktop-release', '--dir', temp)
        plans = load(Path(temp) / 'desktop.zip', commit, previous.get('managedFiles', {}))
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
            report('unavailable', 'deployment', 'failed')
            raise
