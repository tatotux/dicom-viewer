"""Verify the extension identity and packaged runtime before uploading a VSIX."""

import hashlib
import json
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / "package.json").read_bytes())
identity = ("tatotux", "dicom-ssh-viewer", manifest["version"])
package = root / f"{identity[1]}-{identity[2]}.vsix"

with ZipFile(package) as archive:
    if archive.testzip():
        raise SystemExit("Invalid VSIX checksum")
    xml = ET.fromstring(archive.read("extension.vsixmanifest")).find(".//{*}Identity")
    if xml is None or tuple(xml.get(k) for k in ("Publisher", "Id", "Version")) != identity:
        raise SystemExit("VSIX manifest identity mismatch")
    bundled = json.loads(archive.read("extension/package.json"))
    if tuple(bundled[k] for k in ("publisher", "name", "version")) != identity:
        raise SystemExit("Extension package identity mismatch")

    required = {"extension/" + path for path in (
        "node_modules/dcmjs-imaging/build/dcmjs-native-codecs.wasm",
        "src/extension.js", "src/dicom.js", "src/viewer-html.js", "media/viewer.js", "media/viewer.css",
    )}
    required.update(f"extension/node_modules/{dep}/package.json" for dep in manifest["dependencies"])
    missing = required.difference(archive.namelist())
    if missing:
        raise SystemExit(f"Missing runtime files: {sorted(missing)}")
    if any(path.lower().endswith((".dcm", ".dic", ".dicom")) or path.startswith(
            ("extension/.github/", "extension/test/", "extension/scripts/")) for path in archive.namelist()):
        raise SystemExit("Unexpected sample or development files in VSIX")

digest = hashlib.sha256(package.read_bytes()).hexdigest()
package.with_suffix(".vsix.sha256").write_text(f"{digest}  {package.name}\n", encoding="ascii")
print(f"Verified {identity[0]}.{identity[1]} {identity[2]} ({digest})")
