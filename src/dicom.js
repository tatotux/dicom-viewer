const { DicomImage, NativePixelDecoder, WindowLevel, constants } = require('dcmjs-imaging');
const { PNG } = require('pngjs');

const maxFileMb = 500;
const maxFileBytes = maxFileMb * 1_000_000;
const maxPreviewEdge = 4096;
const maxFullDecodePixels = 64_000_000;
const uncompressedSyntaxes = new Set([
  constants.TransferSyntax.ImplicitVRLittleEndian,
  constants.TransferSyntax.ExplicitVRLittleEndian,
  constants.TransferSyntax.ExplicitVRBigEndian,
  constants.TransferSyntax.DeflatedExplicitVRLittleEndian
]);

let decoder;

function validateDicomFileSize(byteLength) {
  if (byteLength > maxFileBytes) {
    throw new Error(`This DICOM file exceeds the ${maxFileMb} MB preview limit.`);
  }
}

function sourceSpan(index, sourceSize, previewSize) {
  const start = Math.floor(index * sourceSize / previewSize);
  const end = Math.min(sourceSize, Math.max(start + 1, Math.ceil((index + 1) * sourceSize / previewSize)));
  return [start, end];
}

function readSample(pixels, offset, bytesPerSample, littleEndian, signed) {
  if (bytesPerSample === 1) {
    return pixels[offset];
  }
  const value = littleEndian
    ? pixels[offset] | (pixels[offset + 1] << 8)
    : (pixels[offset] << 8) | pixels[offset + 1];
  return signed && value >= 0x8000 ? value - 0x10000 : value;
}

function writeSample(pixels, offset, value, bytesPerSample, littleEndian, signed) {
  if (bytesPerSample === 1) {
    pixels[offset] = value;
    return;
  }
  let stored = value;
  if (signed && stored < 0) {
    stored += 0x10000;
  }
  if (littleEndian) {
    pixels[offset] = stored & 0xff;
    pixels[offset + 1] = stored >> 8;
  } else {
    pixels[offset] = stored >> 8;
    pixels[offset + 1] = stored & 0xff;
  }
}

function samplePixels(pixels, width, height, previewWidth, previewHeight, bytesPerPixel, options = {}) {
  const bytesPerSample = options.bytesPerSample || 1;
  const samplesPerPixel = bytesPerPixel / bytesPerSample;
  const littleEndian = options.littleEndian !== false;
  const signed = Boolean(options.signed);
  const result = new Uint8Array(previewWidth * previewHeight * bytesPerPixel);
  const columns = Array.from({ length: previewWidth }, (_, x) => sourceSpan(x, width, previewWidth));

  let destination = 0;
  for (let y = 0; y < previewHeight; y++) {
    const [rowStart, rowEnd] = sourceSpan(y, height, previewHeight);
    for (const [columnStart, columnEnd] of columns) {
      const count = (rowEnd - rowStart) * (columnEnd - columnStart);
      for (let sample = 0; sample < samplesPerPixel; sample++) {
        let sum = 0;
        for (let sourceY = rowStart; sourceY < rowEnd; sourceY++) {
          const row = sourceY * width * bytesPerPixel;
          for (let sourceX = columnStart; sourceX < columnEnd; sourceX++) {
            sum += readSample(
              pixels,
              row + sourceX * bytesPerPixel + sample * bytesPerSample,
              bytesPerSample,
              littleEndian,
              signed
            );
          }
        }
        writeSample(result, destination, Math.round(sum / count), bytesPerSample, littleEndian, signed);
        destination += bytesPerSample;
      }
    }
  }
  return result;
}

function nativeFrameSampler(elements, transferSyntax, width, height, previewWidth, previewHeight) {
  const { PixelData, SamplesPerPixel, BitsAllocated, PhotometricInterpretation, PlanarConfiguration } = elements;
  const pixelData = Array.isArray(PixelData) ? PixelData[0] : PixelData;
  const monochrome = ['MONOCHROME1', 'MONOCHROME2'].includes(PhotometricInterpretation)
    && SamplesPerPixel === 1 && [8, 16].includes(BitsAllocated);
  const interleavedRgb = PhotometricInterpretation === 'RGB'
    && SamplesPerPixel === 3 && BitsAllocated === 8 && PlanarConfiguration === 0;
  if (!uncompressedSyntaxes.has(transferSyntax) || !(pixelData instanceof ArrayBuffer)
    || (!monochrome && !interleavedRgb)) {
    return undefined;
  }

  const bytesPerPixel = SamplesPerPixel * BitsAllocated / 8;
  const frameBytes = width * height * bytesPerPixel;
  let cachedFrame;
  let sampledImage;
  return frame => {
    if (frame !== cachedFrame) {
      const offset = frame * frameBytes;
      if (offset + frameBytes > pixelData.byteLength) {
        throw new Error('The DICOM pixel data is incomplete for this frame.');
      }
      const pixels = new Uint8Array(pixelData, offset, frameBytes);
      const sampled = samplePixels(pixels, width, height, previewWidth, previewHeight, bytesPerPixel, {
        bytesPerSample: Number(BitsAllocated) / 8,
        littleEndian: transferSyntax !== constants.TransferSyntax.ExplicitVRBigEndian,
        signed: Number(elements.PixelRepresentation) === 1
      });
      sampledImage = new DicomImage({
        ...elements,
        Columns: previewWidth,
        Rows: previewHeight,
        NumberOfFrames: 1,
        PixelData: [sampled.buffer]
      }, transferSyntax);
      cachedFrame = frame;
    }
    return sampledImage;
  };
}

function parseDicom(bytes) {
  validateDicomFileSize(bytes.byteLength);

  const buffer = bytes.byteLength === bytes.buffer.byteLength
    ? bytes.buffer
    : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const image = new DicomImage(buffer);
  const width = image.getWidth();
  const height = image.getHeight();
  const frames = image.getNumberOfFrames();
  if (![width, height, frames].every(value => Number.isSafeInteger(value) && value > 0)) {
    throw new Error('The file has no displayable DICOM image.');
  }
  const {
    Modality, PhotometricInterpretation, PixelSpacing, ImagerPixelSpacing,
    NominalScannedPixelSpacing, PixelAspectRatio, ...pixelElements
  } = image.getElements();
  const spacing = [PixelSpacing, ImagerPixelSpacing, NominalScannedPixelSpacing, PixelAspectRatio]
    .map(value => typeof value === 'string' ? value.split('\\') : value)
    .find(value => Array.isArray(value) && value.length === 2
      && value.every(component => Number.isFinite(Number(component)) && Number(component) > 0));
  const ratio = spacing ? Number(spacing[1]) / Number(spacing[0]) : 1;
  const pixelAspectRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  const transferSyntax = image.getTransferSyntaxUid();
  const scale = Math.min(1, maxPreviewEdge / Math.max(width, height));
  const previewWidth = Math.max(1, Math.round(width * scale));
  const previewHeight = Math.max(1, Math.round(height * scale));

  // Apply pixel spacing in the webview so it cannot enlarge the server-side bitmap.
  const elements = { ...pixelElements, Modality, PhotometricInterpretation };
  const sampleNativeFrame = scale < 1
    ? nativeFrameSampler(elements, transferSyntax, width, height, previewWidth, previewHeight)
    : undefined;
  if (!sampleNativeFrame && width * height > maxFullDecodePixels) {
    throw new Error(`This ${width} × ${height} frame exceeds the 64-megapixel full-decode limit for its pixel format.`);
  }
  const displayImage = sampleNativeFrame ? undefined : new DicomImage(elements, transferSyntax);

  return {
    metadata: {
      width,
      height,
      previewWidth,
      previewHeight,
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
      const renderImage = sampleNativeFrame ? sampleNativeFrame(frame) : displayImage;
      const result = renderImage.render({
        frame: sampleNativeFrame ? 0 : frame,
        windowLevel: settings,
        renderOverlays: false
      });
      const pixels = new Uint8Array(result.pixels);
      const preview = result.width === previewWidth && result.height === previewHeight
        ? pixels
        : samplePixels(pixels, result.width, result.height, previewWidth, previewHeight, 4);
      const png = PNG.sync.write({
        width: previewWidth,
        height: previewHeight,
        data: Buffer.from(preview.buffer, preview.byteOffset, preview.byteLength)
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

module.exports = { parseDicom, validateDicomFileSize };
