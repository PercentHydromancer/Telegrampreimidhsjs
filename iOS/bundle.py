"""Populate the iOS app bundle without a web renderer or network calls."""
import gzip,json,sys,shutil
from pathlib import Path
root=Path(__file__).resolve().parents[1]
target=Path(sys.argv[1])
target.mkdir(parents=True,exist_ok=True)
def extract(file,name):
    raw=file.read_bytes()
    if raw.startswith(b'\x1f\x8b'): raw=gzip.decompress(raw)
    assert 'layers' in json.loads(raw),file
    (target/(name+'.json')).write_bytes(raw)
catalog=json.loads((root/'public/catalog.json').read_text())
for item in catalog:
    key=item['id']
    extract(root/'public/tgs'/(key+'.tgs'),key)
    shutil.copyfile(root/'public/webp'/(key+'.webp'),target/(key+'.webp'))
shutil.copyfile(root/'public/catalog.json',target/'catalog.json')
for f in (root/'vendor/Telegram-iOS').rglob('*.tgs'):extract(f,'tg-'+f.stem)
for f in (root/'public/telegram/tgs').rglob('*.tgs'):extract(f,'web-'+f.stem)
shutil.copyfile(root/'iOS/pattern.png',target/'pattern.png')
animations=sorted(f.stem for f in (root/'vendor/Telegram-iOS').rglob('*.tgs'))
assert len(animations)==197
(target/'animations.json').write_text(json.dumps(animations))
