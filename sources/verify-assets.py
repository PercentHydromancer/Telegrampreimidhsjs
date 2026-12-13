"""Validate the locally published catalogs and every linked still and animation."""
from pathlib import Path
import json
import gzip
from concurrent.futures import ThreadPoolExecutor

public = Path(__file__).resolve().parents[1] / 'public'
def read(name):
    return json.loads((public / name).read_bytes())

def check(item):
    tgs, image = item
    data = json.loads(gzip.decompress(tgs.read_bytes()))
    if not isinstance(data.get('layers'), list) or not data['layers']:
        raise ValueError(tgs)
    if image:
        with image.open('rb') as f:
            head = f.read(12)
        if not (head.startswith(b'\x89PNG\r\n\x1a\n') or
                head[:4] == b'RIFF' and head[8:] == b'WEBP'):
            raise ValueError(image)

catalog = read('catalog.json')
stickers = read('ios/stickers.json')
index = read('nft/variants.json')
items = []
for gift in catalog:
    items.append((public / 'tgs' / (gift['id']+'.tgs'), public / 'webp' / (gift['id']+'.webp')))
for name in stickers:
    items.append((public / 'telegram/tgs' / (name+'.tgs'), None))
for gift, models in index['models'].items():
    assert any(g['id'] == gift for g in catalog)
    for m in models:
        base = public / 'nft/models' / m['id']
        items.append((base.with_suffix('.tgs'), base.with_suffix('.png' if m.get('png') else '.webp')))
for symbol in index['symbols']:
    base = public / 'nft/symbols' / symbol['id']
    items.append((base.with_suffix('.tgs'), base.with_suffix('.png')))
assert len({f for f, _ in items}) == len(items)
with ThreadPoolExecutor(3) as pool:
    list(pool.map(check, items))
print(len(items), 'validated animations,', len(index['colors']), 'palettes')
