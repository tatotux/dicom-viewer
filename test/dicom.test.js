const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { DicomImage, constants } = require('dcmjs-imaging');
const { PNG } = require('pngjs');
const { parseDicom, validateDicomFileSize } = require('../src/dicom');

function decodePng(result) {
  return PNG.sync.read(Buffer.from(result.png, 'base64'));
}

test('accepts exactly 500 MB and rejects files above the limit', () => {
  assert.doesNotThrow(() => validateDicomFileSize(500_000_000));
  assert.throws(() => validateDicomFileSize(500_000_001), /500 MB preview limit/);
});

test('renders the requested frame and applies window width and level', async () => {
  const transferSyntax = constants.TransferSyntax.ExplicitVRLittleEndian;
  const dataset = new DicomImage({
    _meta: { TransferSyntaxUID: { vr: 'UI', Value: [transferSyntax] } },
    _vrMap: { PixelData: 'OB' },
    Rows: 2,
    Columns: 2,
    NumberOfFrames: 2,
    SamplesPerPixel: 1,
    BitsAllocated: 8,
    BitsStored: 8,
    HighBit: 7,
    PixelRepresentation: 0,
    PhotometricInterpretation: 'MONOCHROME2',
    PixelSpacing: [2, 1],
    WindowWidth: 256,
    WindowCenter: 128,
    PixelData: [Uint8Array.of(0, 10, 120, 255, 255, 120, 10, 0).buffer]
  }, transferSyntax).getDenaturalizedDataset();

  const padded = Buffer.concat([Buffer.from([21]), Buffer.from(dataset), Buffer.from([42])]);
  const dicom = parseDicom(padded.subarray(1, padded.length - 1));
  assert.equal(dicom.metadata.pixelAspectRatio, 0.5);
  assert.equal(dicom.metadata.frames, 2);
  const original = await dicom.render(0);
  const next = await dicom.render(1);
  const adjusted = await dicom.render(0, { width: 20, level: 10 });

  assert.deepEqual(original.window, { width: 256, level: 128 });
  assert.deepEqual(adjusted.window, { width: 20, level: 10 });
  const originalPreview = decodePng(original);
  assert.equal(originalPreview.height, 2);
  assert.equal(originalPreview.data[0], 0);
  assert.equal(decodePng(next).data[0], 255);
  assert.ok(decodePng(adjusted).data[4] > decodePng(original).data[4]);
  await assert.rejects(dicom.render(2), /out of range/);
  await assert.rejects(dicom.render(0, { width: 0, level: 10 }), /width of at least 1/);
});

test('renders an 18-megapixel native frame as a scaled preview', async () => {
  const width = 5000;
  const height = 3600;
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    pixels.fill(255, y * width + width / 2, (y + 1) * width);
  }
  const syntax = constants.TransferSyntax.ExplicitVRLittleEndian;
  const dataset = new DicomImage({
    _vrMap: { PixelData: 'OB' },
    Rows: height,
    Columns: width,
    SamplesPerPixel: 1,
    BitsAllocated: 8,
    BitsStored: 8,
    HighBit: 7,
    PixelRepresentation: 0,
    PhotometricInterpretation: 'MONOCHROME2',
    WindowWidth: 256,
    WindowCenter: 128,
    PixelData: [pixels.buffer]
  }, syntax).getDenaturalizedDataset();

  const dicom = parseDicom(new Uint8Array(dataset));
  assert.equal(dicom.metadata.width, width);
  assert.equal(dicom.metadata.height, height);
  assert.equal(dicom.metadata.previewWidth, 4096);
  assert.equal(dicom.metadata.previewHeight, 2949);
  const image = decodePng(await dicom.render(0));
  assert.equal(image.width, 4096);
  assert.equal(image.height, 2949);
  assert.equal(image.data[0], 0);
  assert.equal(image.data[4095 * 4], 255);
});

test('keeps a one-pixel line that nearest-neighbor sampling would skip', async () => {
  const width = 5000;
  const height = 4;
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    pixels[y * width + 2] = 255;
  }
  const syntax = constants.TransferSyntax.ExplicitVRLittleEndian;
  const dataset = new DicomImage({
    _vrMap: { PixelData: 'OB' },
    Rows: height,
    Columns: width,
    SamplesPerPixel: 1,
    BitsAllocated: 8,
    BitsStored: 8,
    HighBit: 7,
    PixelRepresentation: 0,
    PhotometricInterpretation: 'MONOCHROME2',
    WindowWidth: 256,
    WindowCenter: 128,
    PixelData: [pixels.buffer]
  }, syntax).getDenaturalizedDataset();

  const image = decodePng(await parseDicom(new Uint8Array(dataset)).render(0));
  let brightest = 0;
  for (let x = 0; x < image.width; x++) {
    brightest = Math.max(brightest, image.data[x * 4]);
  }
  assert.ok(brightest > 0);
});

test('rejects files without a displayable image', () => {
  assert.throws(() => parseDicom(Buffer.from('example text')));
});

for (const [filename, width, height, frames, suffix] of [
  ['CT_small.dcm', 128, 128, 1, '1.2.1'],
  ['JPEG2000.dcm', 256, 1024, 1, '1.2.4.91'],
  ['SC_rgb_rle_2frame.dcm', 100, 100, 2, '1.2.5']
]) {
  const path = join(__dirname, 'fixtures', filename);
  test(`renders the public ${filename} sample`, { skip: !existsSync(path) }, async () => {
    const dicom = parseDicom(readFileSync(path));
    assert.equal(dicom.metadata.frames, frames);
    assert.equal(dicom.metadata.transferSyntax, `1.2.840.10008.${suffix}`);
    const first = decodePng(await dicom.render(0));
    assert.equal(first.width, width);
    assert.equal(first.height, height);
    assert.ok(first.data.some((value, index) => index % 4 === 0 && value !== first.data[0]));
    if (frames > 1) {
      const last = decodePng(await dicom.render(frames - 1));
      assert.notDeepEqual(first.data, last.data);
    }
  });
}
