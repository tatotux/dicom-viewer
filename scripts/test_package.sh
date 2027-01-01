#!/usr/bin/env bash
# Exercise the extracted extension in isolation from the working tree.
set -euo pipefail
cd "$(dirname "$0")/.."
archive="dicom-ssh-viewer-$(node -p "require('./package.json').version").vsix"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
unzip -q "$archive" -d "$work"
mkdir -p "$work/extension/test/fixtures"
cp test/dicom.test.js "$work/extension/test/"
cp test/fixtures/samples.sha256 "$work/extension/test/fixtures/"
cd "$work/extension/test/fixtures"
revision=cce2e794b55360a90e7ecee80f2fc0e4a1019108
for sample in CT_small.dcm JPEG2000.dcm SC_rgb_rle_2frame.dcm; do
  curl --fail --silent --show-error --retry 2 --max-time 30 \
    "https://raw.githubusercontent.com/pydicom/pydicom/$revision/src/pydicom/data/test_files/$sample" -o "$sample"
done
shasum -a 256 -c samples.sha256
cd ../..
node --test test/dicom.test.js
