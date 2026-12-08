const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { DicomImage, constants } = require('dcmjs-imaging');
const { PNG } = require('pngjs');
const { parseDicom } = require('../src/dicom');

function decodePng(result) {
  return PNG.sync.read(Buffer.from(result.png, 'base64'));
}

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
  assert.equal(decodePng(original).data[0], 0);
  assert.equal(decodePng(next).data[0], 255);
  assert.ok(decodePng(adjusted).data[4] > decodePng(original).data[4]);
  await assert.rejects(dicom.render(2), /out of range/);
  await assert.rejects(dicom.render(0, { width: 0, level: 10 }), /width of at least 1/);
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
