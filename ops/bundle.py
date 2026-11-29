import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import zipfile


ROOT = Path(__file__).resolve().parents[1]
PART = r'[a-zA-Z0-9_-][a-zA-Z0-9._-]*'
PACKAGE = re.compile(rf'(?:@{PART}/)?{PART}')
HEX = re.compile(r'[a-f0-9]{64}')


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def allowed(area, package, name):
    assert PACKAGE.fullmatch(package) and area in {'runtime', 'profile', 'desktop'}
    assert name == PurePosixPath(name).as_posix() and '\\' not in name and ':' not in name
    assert all(re.fullmatch(PART, part) and part.lower() not in {'node_modules', 'credentials'} for part in name.split('/'))
    assert PurePosixPath(name).suffix in {'.js', '.mjs', '.cjs', '.ts', '.json', '.css', '.html', '.yml', '.yaml', '.md'}
    if area == 'desktop':
        assert package == 'gtep-native-history' and name in {'archive-bridge.mjs', 'archive-handoff.mjs',
            'archive-reader.mjs', 'archive-target.mjs'}


def inventory(root=ROOT):
    seen = set()
    for path in sorted((root / 'modules').rglob('module.json')):
        doc = json.loads(path.read_text(encoding='utf-8'))
        area, package = doc['area'], doc['package']
        assert path == root / 'modules' / area / package / 'module.json'
        assert (area, package) not in seen and isinstance(doc['version'], str)
        seen.add((area, package))
        for name, expected in doc['files'].items():
            allowed(area, package, name)
            assert HEX.fullmatch(expected)
        for name, entry in doc['overlays'].items():
            allowed(area, package, name)
            raw = (path.parent / 'overlay' / name).read_bytes()
            assert sha(raw) == entry['sha256']
            assert name in doc['files']
            if area == 'runtime' and package == '@deepseek-ai/dsh-session-persistence-jsonl' and name == 'lib/index.js':
                assert raw.count(b'const SESSION_REPLAY_MAX_BYTES = 256 * 1024 * 1024;') == 1
            yield {'area': area, 'package': package, 'name': name, 'version': doc['version'], 'sha256': sha(raw),
                   'baselineSha256': doc['files'][name], 'sourceSha256': entry['sourceSha256']}, raw


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument('commit')
    cli.add_argument('output', type=Path)
    args = cli.parse_args()
    assert re.fullmatch('[a-f0-9]{40}', args.commit)
    rows = list(inventory())
    assert len(rows) > 10
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(args.output, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for number, (row, raw) in enumerate(rows):
            row['entry'] = f'payload/{number}'
            archive.writestr(row['entry'], raw)
        archive.writestr('manifest.json', json.dumps({'schema': 1, 'commit': args.commit, 'entries': [r for r, _ in rows]}))
    print(f'{len(rows)} managed files in release package')


if __name__ == '__main__':
    main()
