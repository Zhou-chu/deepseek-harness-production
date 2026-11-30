from pathlib import Path
import sys

from bundle import inventory, sha


if __name__ == '__main__':
    root = Path(sys.argv[1]).resolve(strict=True) / 'node_modules'
    for row, raw in inventory():
        if row['area'] != 'runtime':
            continue
        target = (root / row['package'] / row['name']).resolve()
        assert target.is_relative_to(root)
        if target.is_file():
            assert row['sourceSha256'] is None or sha(target.read_bytes()) in {
                row['sourceSha256'], row['baselineSha256'], row['sha256']}, row['name']
        else:
            assert row['sourceSha256'] is None
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
