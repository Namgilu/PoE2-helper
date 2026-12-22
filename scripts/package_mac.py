"""Build a universal Mac app with a native WebKit window and an embedded offline guide."""
import os
from pathlib import Path
import plistlib
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
cache = root / ".cache"
for folder in (dist, cache):
    folder.mkdir(exist_ok=True)
app = dist / "ExileGuide.app"
binary = app / "Contents/MacOS"
resources = app / "Contents/Resources"
for folder in (binary, resources):
    folder.mkdir(parents=True, exist_ok=True)

def run(*args, **env):
    subprocess.run(args, check=True, cwd=root, env={**os.environ, **env})

def sign(path):
    run("codesign", "--force", "--sign", "-", "--timestamp=none", path)

with tempfile.TemporaryDirectory(dir=cache) as work:
    temp = Path(work)
    iconset = temp / "AppIcon.iconset"
    iconset.mkdir()
    for size in [16,32,128,256,512]:
        for scale in [1,2]:
            px = str(size*scale)
            name = f"icon_{size}x{size}" + ("@2x" if scale == 2 else "") + ".png"
            run("sips","-z",px,px,"assets/AppIcon.png","--out",iconset/name)
    run("iconutil","-c","icns",iconset,"-o",resources/"AppIcon.icns")
    for arch, goarch in [("arm64","arm64"),("x86_64","amd64")]:
        run("go","build","-trimpath","-ldflags=-s -w","-o",temp/("service-"+arch),".",
            GOOS="darwin",GOARCH=goarch,CGO_ENABLED="0")
        run("swiftc","-module-cache-path",cache/"swift","-O","-target",arch+"-apple-macos13.0",
            "macos/main.swift","-o",temp/("app-"+arch))
    for role, name in [("service","GuideServer"), ("app","ExileGuide")]:
        run("lipo","-create",temp/(role+"-arm64"),temp/(role+"-x86_64"),"-output",temp/name)
        os.replace(temp/name,binary/name)
        run("lipo",binary/name,"-verify_arch","arm64","x86_64")
        run("chmod","755",binary/name)

info = {
    "CFBundleName":"유배자 길잡이", "CFBundleDisplayName":"유배자 길잡이",
    "CFBundleExecutable":"ExileGuide", "CFBundleIdentifier":"local.exileguide.desktop",
    "CFBundlePackageType":"APPL", "CFBundleIconFile":"AppIcon",
    "CFBundleShortVersionString":"0.6.0", "CFBundleVersion":"7",
    "CFBundleDevelopmentRegion":"ko", "CFBundleLocalizations":["ko"],
    "NSHighResolutionCapable":True, "LSMinimumSystemVersion":"13.0",
    "NSAppTransportSecurity":{"NSAllowsLocalNetworking":True},
}
(app/"Contents/Info.plist").write_bytes(plistlib.dumps(info))
for file in ("사용안내.txt","NOTICE.txt"):
    (resources/file).write_bytes((root/file).read_bytes())
sign(binary/"GuideServer")
sign(app)
run("codesign","--verify","--deep","--strict","--all-architectures",app)
archive = dist / "ExileGuide-macOS-universal.zip"
run("ditto","-c","-k","--keepParent","--norsrc",app,archive)
with zipfile.ZipFile(archive) as z:
    if z.testzip() or any(z.read(str(path.relative_to(dist))) != path.read_bytes()
                         for path in (binary/"ExileGuide",binary/"GuideServer")):
        raise ValueError("Mac package verification failed")
print(archive)
