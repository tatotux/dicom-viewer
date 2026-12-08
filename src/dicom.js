const { DicomImage, NativePixelDecoder, WindowLevel, constants } = require('dcmjs-imaging');
const { PNG } = require('pngjs');

const maxFileBytes = 256 * 1024 * 1024;
const maxFramePixels = 16 * 1024 * 1024;
const uncompressedSyntaxes = new Set([
  constants.TransferSyntax.ImplicitVRLittleEndian,
  constants.TransferSyntax.ExplicitVRLittleEndian,
  constants.TransferSyntax.ExplicitVRBigEndian,
  constants.TransferSyntax.DeflatedExplicitVRLittleEndian
]);

let decoder;

function parseDicom(bytes) {
  if (bytes.byteLength > maxFileBytes) {
    throw new Error('This DICOM file exceeds the 256 MiB preview limit.');
  }

  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const image = new DicomImage(buffer);
  const width = image.getWidth();
  const height = image.getHeight();
  const frames = image.getNumberOfFrames();
  if (![width, height, frames].every(value => Number.isSafeInteger(value) && value > 0)) {
    throw new Error('The file has no displayable DICOM image.');
  }
  if (width * height > maxFramePixels) {
    throw new Error('This DICOM image exceeds the 16 megapixel frame limit.');
  }

  const { Modality, PhotometricInterpretation, PixelSpacing, PixelAspectRatio } = image.getElements();
  const spacing = [PixelSpacing, PixelAspectRatio].find(value =>
    Array.isArray(value) && value.length === 2 &&
    value.every(component => Number.isFinite(Number(component)) && Number(component) > 0)
  );
  const ratio = spacing ? Number(spacing[1]) / Number(spacing[0]) : 1;
  const pixelAspectRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  const transferSyntax = image.getTransferSyntaxUid();

  return {
    metadata: {
      width,
      height,
      frames,
      modality: typeof Modality === 'string' ? Modality : '',
      photometric: typeof PhotometricInterpretation === 'string' ? PhotometricInterpretation : '',
      transferSyntax,
      pixelAspectRatio
    },

    async render(frame, window) {
      if (!Number.isInteger(frame) || frame < 0 || frame >= frames) {
        throw new Error('The requested DICOM frame is out of range.');
      }
      if (window && (!Number.isFinite(window.width) || window.width < 1 || !Number.isFinite(window.level))) {
        throw new Error('Enter a width of at least 1 and a numeric level.');
      }

      if (!uncompressedSyntaxes.has(transferSyntax)) {
        decoder ??= NativePixelDecoder.initializeAsync().catch(error => {
          decoder = undefined;
          throw error;
        });
        await decoder;
      }

      const settings = window ? new WindowLevel(window.width, window.level) : undefined;
      const result = image.render({ frame, windowLevel: settings, renderOverlays: false });
      const png = PNG.sync.write({
        width: result.width,
        height: result.height,
        data: Buffer.from(result.pixels)
      }, { colorType: 2, deflateLevel: 2 });

      return {
        png: png.toString('base64'),
        window: result.windowLevel && {
          width: result.windowLevel.getWindow(),
          level: result.windowLevel.getLevel()
        }
      };
    }
  };
}

module.exports = { maxFileBytes, parseDicom };
