"""Check complete Git snapshots without fetching submodules or external files."""
import json
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
ref = sys.argv[1] if len(sys.argv) > 1 else 'HEAD'
sources = json.loads((root / 'sources' / 'clients.json').read_text())
for path, pin in sources.items():
    target = f'{ref}:{path}'
    tree = subprocess.check_output(['git', 'rev-parse', target], cwd=root).decode().strip()
    items = subprocess.check_output(['git', 'ls-tree', '-rz', target], cwd=root).split(b'\0')[:-1]
    if tree != pin['expandedTree'] or len(items) != pin['files']:
        raise SystemExit(f'{path} differs from {pin["commit"]}')
    if any(entry.startswith(b'160000 ') for entry in items):
        raise SystemExit(f'Unexpanded submodule in {path}')
    print(path, len(items), tree)
