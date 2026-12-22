"""Collect only source files and verify archives after running package_mac and package_windows."""
import hashlib
from pathlib import Path
import zipfile

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
source = dist / 'ExileGuide-Source.zip'
assets = ['*.go','go.mod','.gitignore','*.md','*.txt','preview.png','assets/*.png',
          'web/*','web/data/*.json','macos/*.swift','scripts/*.py','scripts/*.mjs',
          'scripts/*.cjs','scripts/snapshot.json']
with zipfile.ZipFile(source,'w',compression=zipfile.ZIP_DEFLATED) as z:
    for glob in assets:
        for path in sorted(root.glob(glob)):
            if path.is_file() and path.name != '.DS_Store':
                z.write(path,path.relative_to(root))
names = ['ExileGuide-Windows-x64.zip','ExileGuide.exe','ExileGuide-macOS-universal.zip',source.name]
lines = []
for name in names:
    file = dist / name
    if name.endswith('.zip'):
        with zipfile.ZipFile(file) as z:
            if z.testzip():
                raise ValueError(name)
            print(name,len(z.namelist()),'entries')
    lines.append(hashlib.sha256(file.read_bytes()).hexdigest()+'  '+name+'\n')
(dist/'SHA256SUMS.txt').write_text(''.join(lines),encoding='utf-8')
