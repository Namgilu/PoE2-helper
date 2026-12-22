"""Cross-build with embedded assets and package the portable Windows x64 app."""
from pathlib import Path
import hashlib
import os
import subprocess
import zipfile

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
dist.mkdir(exist_ok=True)
exe = dist / 'ExileGuide.exe'
archive = dist / 'ExileGuide-Windows-x64.zip'

def run(*args, **extra):
    subprocess.run(args, cwd=root, env={**os.environ, **extra}, check=True)

def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

run('go','test','./...')
run('go','vet','./...')
run('node','--test',*(str(p) for p in sorted((root/'scripts').glob('*.test.mjs'))))
run('go','build','-trimpath','-ldflags=-s -w -H=windowsgui','-o',str(exe),'.',
    GOOS='windows',GOARCH='amd64',CGO_ENABLED='0')
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED) as z:
    z.write(exe,exe.name)
    for name in ('사용안내.txt','NOTICE.txt'):
        z.writestr(name,(root/name).read_text(encoding='utf-8').replace('\n','\r\n').encode('utf-8-sig'))
with zipfile.ZipFile(archive) as z:
    if z.testzip() or z.read(exe.name)!=exe.read_bytes():
        raise ValueError('Package verification failed')
(dist/'SHA256SUMS.txt').write_text(''.join(f'{digest(f)}  {f.name}\n' for f in (archive,exe)),encoding='utf-8')
print(archive)

