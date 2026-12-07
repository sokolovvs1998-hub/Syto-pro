"""Verify packaged web assets match the tested PWA, including offline models."""
import sys
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "dist/preview"
APK = ROOT / "android/app/build/outputs/apk/debug/app-debug.apk"
REQUIRED = (
    "catalog/sr28.bin",
    "vendor/ocr/lang/rus.traineddata",
    "vendor/ocr/lang/eng.traineddata",
    "vendor/zxing_reader.wasm",
)

with ZipFile(sys.argv[1] if len(sys.argv) > 1 else APK) as package:
    corrupt = package.testzip()
    if corrupt:
        raise SystemExit(f"Corrupt APK entry: {corrupt}")
    for name in REQUIRED:
        if not (WEB / name).is_file():
            raise SystemExit(f"Missing required web asset: {name}")
    files = sorted(path for path in WEB.rglob("*") if path.is_file())
    for file in files:
        name = f"assets/public/{file.relative_to(WEB).as_posix()}"
        if name not in package.NameToInfo or package.read(name) != file.read_bytes():
            raise SystemExit(f"Missing or different APK asset: {name}")
print(f"Verified {len(files)} APK web assets")
