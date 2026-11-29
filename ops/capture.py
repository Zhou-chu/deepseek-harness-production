"""Capture the installed baseline by package. Run against a separate pristine npm install."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
CODE = {'.js', '.mjs', '.cjs', '.ts', '.json', '.css', '.html', '.yml', '.yaml', '.md'}
PINNED_LOCAL_PLUGINS = {'dsh-better-sidebar', 'dsh-mnemon', 'dsh-thoughtdag', 'dsh-relay', 'dsh-opencode-zen',
    '@eddyskywalker/dsh-chatgpt-subscription', '@wingsky-1/dsh-mcp-manager', '@linxin666/dsh-client-ui-plugin-manager'}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False, sort_keys=True) + '\n', encoding='utf-8')


def use_code(path, package):
    parts = path.relative_to(package).parts
    return path.is_file() and not any(part.startswith('.') or part in {'node_modules', 'fixtures', 'secrets', 'logs'} for part in parts) and path.suffix in CODE


def code_files(package):
    return {p.relative_to(package).as_posix(): p for p in package.glob('*') if use_code(p, package)} | {
        p.relative_to(package).as_posix(): p for folder in ('lib', 'src', 'dist', 'locale', 'prompts', 'skills')
        for p in (package / folder).rglob('*') if use_code(p, package)}


def module(area, name, package, selected=None, pristine=None):
    meta = read(package / 'package.json')
    mod = ROOT / 'modules' / area / name
    files = code_files(package)
    data = {'area': area, 'package': name, 'version': meta['version'], 'files': {n: sha(p) for n, p in sorted(files.items())}, 'overlays': {}}
    for rel, file in sorted(files.items()):
        original = pristine / rel if pristine is not None else None
        if not ((original is not None and (not original.is_file() or sha(original) != data['files'][rel])) or (selected and file.suffix in CODE)):
            continue
        if file.stat().st_size > 30 * 1024 * 1024:
            raise ValueError(f'Oversized overlay {name}/{rel}')
        destination = mod / 'overlay' / rel
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(file, destination)
        data['overlays'][rel] = {'sha256': data['files'][rel], 'sourceSha256': sha(original) if original is not None and original.is_file() else None}
    write(mod / 'module.json', data)
    return bool(data['overlays'])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('production', type=Path)
    parser.add_argument('npm_baseline', type=Path)
    args = parser.parse_args()
    base = args.production.resolve()
    runtime = base / 'runtime/0.2.2-rc.5'
    profile = base / 'source/home/profiles/web'
    for n in ('package.json', 'package-lock.json'):
        dst = ROOT / 'runtime' / n
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(runtime / n, dst)
    for n in ('package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'):
        out = ROOT / 'profile' / n
        out.parent.mkdir(parents=True, exist_ok=True)
        text = (profile / n).read_text(encoding='utf-8-sig')
        text = text.replace('file:E:/DeepSeekHarness-3199/source/packages/', 'file:../../../packages/')
        text = text.replace('file:E:/DeepSeekHarness-3199/packages/', 'file:../../../../packages/')
        text = text.replace('file:E:/DeepSeekHarness-3199/backups/', 'file:../../../../packages/')
        out.write_text(text, encoding='utf-8', newline='\n')
    for patch in sorted((profile / 'patches').glob('*.patch')):
        dst = ROOT / 'profile/patches' / patch.name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(patch, dst)
    deps = read(profile / 'package.json')['dependencies']
    runtime_packages = runtime / 'node_modules'
    clean_packages = args.npm_baseline.resolve() / 'node_modules'
    packages = [*runtime_packages.glob('@deepseek-ai/dsh*/package.json')]
    assert len(packages) > 125
    runtime_overlays = 0
    for manifest in packages:
        name = read(manifest)['name']
        assert (clean_packages / name / 'package.json').is_file(), name
        runtime_overlays += module('runtime', name, manifest.parent, pristine=clean_packages / name)
    profile_modules = set(deps)
    profile_modules.update(n for n in PINNED_LOCAL_PLUGINS if (profile / 'node_modules' / n / 'package.json').is_file())
    for name in sorted(profile_modules):
        installed = profile / 'node_modules' / name
        assert (installed / 'package.json').is_file(), name
        module('profile', name, installed, selected=name in PINNED_LOCAL_PLUGINS or deps.get(name, '').startswith('file:'))
    plugin = base / 'source/home/.native-history/gtep-hot-24cee685/plugin'
    mount = ROOT / 'modules/desktop/gtep-native-history'
    overlays = {}
    bridge_files = {file.name: sha(file) for file in sorted(plugin.glob('*.mjs'))}
    for file in sorted(plugin.glob('*.mjs')):
        if file.name == 'archive-target.mjs':
            (mount / 'overlay' / file.name).unlink(missing_ok=True)
            continue
        dst = mount / 'overlay' / file.name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(file, dst)
        overlays[file.name] = {'sha256': sha(file), 'sourceSha256': None}
    write(mount / 'module.json', {'area': 'desktop', 'package': 'gtep-native-history', 'version': '1.0.0',
        'files': bridge_files, 'overlays': overlays})
    write(ROOT / 'baseline.json', {'runtime': '0.2.2-rc.5', 'replayLimitMiB': 256, 'runtimeModules': len(packages),
        'runtimeModulesWithOverlays': runtime_overlays, 'profileModules': len(profile_modules),
        'profileInUse': 'web', 'packageRoot': 'source/home/profiles/web/node_modules'})
    print(f'{len(packages)} runtime modules, {runtime_overlays} runtime overlays, {len(profile_modules)} plugin modules')


if __name__ == '__main__':
    main()
