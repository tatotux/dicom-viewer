# DICOM SSH Viewer

Open DICOM images in a read-only VS Code editor, including files in a Remote - SSH workspace. The extension reads and decodes the file on the workspace host. The VS Code webview receives a preview of the selected frame. The extension has no telemetry or external image services.

## Open an image

- Open a `.dcm`, `.dicom` or `.dic` file in the Explorer.
- For an extensionless file, run **DICOM Viewer: Open File…** and select it in the file picker.
- Use **Fit**, **100%**, and **Zoom** to resize the image. Scroll the image area when zoomed in.
- For grayscale images, use **Width** and **Level** to adjust contrast and brightness, and **Reset** to restore the original values.
- For multi-frame files, use **Previous frame** / **Next frame** or the frame slider.

The viewer opens individual DICOM files. It supports uncompressed images and several compressed transfer syntaxes through [dcmjs-imaging](https://github.com/PantelisGeorgiadis/dcmjs-imaging), including RLE, JPEG, JPEG-LS and JPEG 2000. Unsupported files display an error. This viewer is intended for development and inspection.

Large frames are reduced to a preview with up to 4,096 pixels on its longest side, averaging the pixels in each area so thin details are less likely to disappear. **Dimensions** shows the original size and **Preview size** shows the preview. **100%** uses the original dimensions. The file limit is 500 MB (500,000,000 bytes). The workspace host reads the DICOM file into memory and sends the rendered preview to the webview. Frames that require full-size decoding, including compressed frames, are limited to 64 megapixels.

## Install over Remote - SSH

1. Connect to the host in VS Code with **Remote-SSH: Connect to Host…**.
2. In the connected window, run **Extensions: Install from VSIX…** and choose the VSIX from your computer. Check that the extension appears under **SSH: …** in the Extensions view.
3. Open a folder on the server and click a DICOM file in it.

## Build and package

With Node.js 22 or later, run `npm ci`, then `npm test` and `npm run package`. Press **F5** from the project folder in VS Code to launch an Extension Development Host.

The [pydicom CT sample](https://github.com/pydicom/pydicom/blob/main/src/pydicom/data/test_files/CT_small.dcm) is suitable for a first manual check. The test notes in `test/fixtures/README.md` list the public fixtures.

## Publish

In the source repository, see `PUBLISHING.md` to create a Marketplace publisher, build a release, and upload the VSIX.

## Credits

Created by Eduardo Uribe ([@tatotux](https://github.com/tatotux)). Released under the [MIT License](LICENSE).

If you fork it or ship something based on it, please keep the copyright notice and add a link back to https://github.com/tatotux/dicom-viewer.

## Related projects

- [Nimbus](https://github.com/tatotux/aws-widget): a macOS EC2 companion with a desktop widget, a local dashboard, and a menu bar app.
- [nueve.](https://github.com/tatotux/sudoku): an offline Sudoku PWA.
- [arduino-lab](https://github.com/tatotux/arduino-lab): a PLC-style block editor and simulator for Arduino Uno.
- [plc-basics](https://github.com/tatotux/plc-basics): learn PLC programming for free, with a tiny Structured Text simulator in Node.js.

## Install a verified build

Open [Test and package VSIX](https://github.com/tatotux/dicom-viewer/actions/workflows/vsix.yml)
and select a successful run on `main`. Download the artifact for that commit,
extract the ZIP and verify the VSIX against the included SHA-256 checksum.
Then choose **Extensions: Install from VSIX…** in the target VS Code window.
The workflow keeps the build for 30 days. Marketplace publication is separate.

### Migrating from local-dicom

Check the extension ID on both the local machine and the Remote SSH host.
Disable `local-dicom.dicom-ssh-viewer` in the target environment before
installing `tatotux.dicom-ssh-viewer`. They share the same editor and commands.
Reload the window and open a synthetic test file with **DICOM Viewer**.
Keep the previous VSIX until you have checked frame navigation and zoom.
To roll back, disable the new ID, re-enable the previous one and reload.
