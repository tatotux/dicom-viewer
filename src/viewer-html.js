function viewerHtml({ nonce, cspSource, style, script }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src ${cspSource}; script-src 'nonce-${nonce}';">
  <link rel="stylesheet" href="${style}">
  <title>DICOM Viewer</title>
</head>
<body>
  <header class="toolbar" aria-label="Image controls">
    <div class="control-group">
      <button id="fit" type="button" disabled aria-pressed="true">Fit</button>
      <button id="actual" type="button" disabled aria-pressed="false">100%</button>
      <label for="zoom">Zoom</label>
      <input id="zoom" type="range" min="10" max="500" step="5" value="100" disabled>
      <output id="zoom-value" for="zoom"></output>
    </div>
    <div id="window-tools" class="control-group" hidden>
      <label for="width">Width</label>
      <input id="width" type="number" min="1" step="any">
      <label for="level">Level</label>
      <input id="level" type="number" step="any">
      <button id="reset" type="button">Reset</button>
    </div>
  </header>
  <main>
    <section id="viewport" aria-label="Image viewport" tabindex="0">
      <div id="image-area"><img id="image" alt="DICOM preview" draggable="false" hidden></div>
      <div id="status" role="status">Loading DICOM image…</div>
    </section>
    <aside aria-label="Image information">
      <h2>Image information</h2>
      <dl>
        <dt>Dimensions</dt><dd id="dimensions">—</dd>
        <dt id="preview-size-label" hidden>Preview size</dt><dd id="preview-size" hidden></dd>
        <dt>Modality</dt><dd id="modality">—</dd>
        <dt>Photometric interpretation</dt><dd id="photometric">—</dd>
        <dt>Transfer syntax</dt><dd id="syntax">—</dd>
        <dt>Source</dt><dd id="source">—</dd>
      </dl>
    </aside>
  </main>
  <footer id="frame-tools" hidden>
    <button id="previous" type="button" aria-label="Previous frame">‹</button>
    <label for="frame">Frame</label>
    <input id="frame" type="range" min="1" value="1">
    <output id="frame-value" for="frame"></output>
    <button id="next" type="button" aria-label="Next frame">›</button>
  </footer>
  <script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
}

module.exports = { viewerHtml };
