"""Build a universal Mac app with a native WebKit window and an embedded offline guide."""
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
registry = json.loads((root / "web/locales/index.json").read_text(encoding="utf-8"))
locale_codes = [entry["code"] for entry in registry]
if len(set(locale_codes)) != len(locale_codes) or "ko" not in locale_codes or not all(
    re.fullmatch(r"[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*", code) for code in locale_codes
):
    raise ValueError("Invalid language registry")

# A new pack can override just the keys it needs. Resolve the same fallback
# chain as the web UI when generating each language's native resource files.
native = {}
for code in locale_codes:
    path = root / "web/locales" / code / "native.json"
    if path.exists():
        native[code] = json.loads(path.read_text(encoding="utf-8"))

def native_strings(code):
    fallbacks = {entry["code"]: entry.get("fallback") for entry in registry}
    chain = []
    while code:
        if code not in fallbacks or code in chain:
            raise ValueError("Invalid language fallback")
        chain.append(code)
        code = fallbacks[code]
    if chain[-1] != "ko":
        raise ValueError("Missing source language")
    result = {}
    for key in reversed(chain):
        result.update(native.get(key, {}))
    return result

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
    "CFBundleName":native["ko"]["app"], "CFBundleDisplayName":native["ko"]["app"],
    "CFBundleExecutable":"ExileGuide", "CFBundleIdentifier":"local.exileguide.desktop",
    "CFBundlePackageType":"APPL", "CFBundleIconFile":"AppIcon",
    "CFBundleShortVersionString":"0.12.0", "CFBundleVersion":"16",
    "CFBundleDevelopmentRegion":"ko", "CFBundleLocalizations":locale_codes,
    "NSHighResolutionCapable":True, "LSMinimumSystemVersion":"13.0",
    "NSAppTransportSecurity":{"NSAllowsLocalNetworking":True},
}
(app/"Contents/Info.plist").write_bytes(plistlib.dumps(info))
for code in locale_codes:
    strings = native_strings(code)
    folder = resources / (code + ".lproj")
    folder.mkdir(exist_ok=True)
    (folder / "Native.strings").write_bytes(plistlib.dumps(strings, fmt=plistlib.FMT_BINARY))
    display = {"CFBundleName":strings["app"], "CFBundleDisplayName":strings["app"]}
    (folder / "InfoPlist.strings").write_bytes(plistlib.dumps(display, fmt=plistlib.FMT_BINARY))
licenses = ("LICENSE", "NOTICE.txt", "THIRD_PARTY_LICENSES.md")
for file in ("사용안내.txt", "USER-GUIDE.en.txt", *licenses):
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
    for name in licenses:
        entry = (resources / name).relative_to(dist).as_posix()
        if entry not in z.namelist() or z.read(entry) != (root / name).read_bytes():
            raise ValueError(f"Missing or changed license document in Mac package: {name}")
print(archive)
