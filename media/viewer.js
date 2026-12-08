(() => {
  const vscode = acquireVsCodeApi();
  const byId = id => document.getElementById(id);
  const viewport = byId('viewport');
  const image = byId('image');
  const status = byId('status');
  const zoom = byId('zoom');
  const fit = byId('fit');
  const actual = byId('actual');
  const width = byId('width');
  const level = byId('level');
  const frame = byId('frame');
  const previous = byId('previous');
  const next = byId('next');

  const state = { frame: 0, zoom: 100, fit: true, ...vscode.getState() };
  let metadata;
  let latestRequest = 0;
  let loadedFrame;
  let renderTimer;

  function resizeImage() {
    if (!metadata) {
      return;
    }

    const ratio = metadata.pixelAspectRatio;
    const displayWidth = metadata.width * (ratio > 1 ? ratio : 1);
    const displayHeight = metadata.height * (ratio < 1 ? 1 / ratio : 1);
    const scale = state.fit
      ? Math.min((viewport.clientWidth - 32) / displayWidth, (viewport.clientHeight - 32) / displayHeight)
      : state.zoom / 100;

    image.style.width = `${Math.max(1, displayWidth * scale)}px`;
    image.style.height = `${Math.max(1, displayHeight * scale)}px`;
    const percent = Math.max(1, Math.round(scale * 100));
    zoom.value = String(percent);
    byId('zoom-value').value = `${percent}%`;
  }

  function setZoom(useFit, percent = state.zoom) {
    state.fit = useFit;
    state.zoom = percent;
    fit.setAttribute('aria-pressed', String(useFit));
    actual.setAttribute('aria-pressed', String(!useFit && percent === 100));
    vscode.setState(state);
    resizeImage();
  }

  function requestRender() {
    const id = ++latestRequest;
    vscode.setState(state);
    clearTimeout(renderTimer);
    status.classList.remove('error');
    status.textContent = 'Rendering…';
    status.hidden = false;
    if (loadedFrame !== state.frame) {
      image.hidden = true;
    }
    renderTimer = setTimeout(() => {
      vscode.postMessage({ type: 'render', id, frame: state.frame, window: state.window });
    }, 80);
  }

  function setFrame(index) {
    state.frame = Math.min(metadata.frames - 1, Math.max(0, index));
    frame.value = String(state.frame + 1);
    byId('frame-value').value = `${state.frame + 1} / ${metadata.frames}`;
    previous.disabled = state.frame === 0;
    next.disabled = state.frame === metadata.frames - 1;
    requestRender();
  }

  function updateWindow() {
    const newWidth = width.valueAsNumber;
    const newLevel = level.valueAsNumber;
    if (Number.isFinite(newWidth) && newWidth >= 1 && Number.isFinite(newLevel)) {
      state.window = { width: newWidth, level: newLevel };
      requestRender();
    }
  }

  function showError(error) {
    status.textContent = `Could not preview DICOM. ${error}`;
    status.classList.add('error');
    status.hidden = false;
  }

  window.addEventListener('message', event => {
    const message = event.data;
    if (message.id !== undefined && message.id !== latestRequest) {
      return;
    }

    if (message.type === 'ready') {
      metadata = message.metadata;
      byId('dimensions').textContent = `${metadata.width} × ${metadata.height} px`;
      if (metadata.previewWidth !== metadata.width || metadata.previewHeight !== metadata.height) {
        byId('preview-size-label').hidden = false;
        const previewSize = byId('preview-size');
        previewSize.textContent = `${metadata.previewWidth} × ${metadata.previewHeight} px`;
        previewSize.hidden = false;
      }
      byId('modality').textContent = metadata.modality || '—';
      byId('photometric').textContent = metadata.photometric || '—';
      byId('syntax').textContent = metadata.transferSyntax || '—';
      byId('source').textContent = message.remote === 'ssh-remote'
        ? 'Remote SSH'
        : message.remote || 'Local';
      fit.disabled = actual.disabled = zoom.disabled = false;
      byId('frame-tools').hidden = metadata.frames < 2;
      frame.max = String(metadata.frames);
      setZoom(state.fit, state.zoom);
      setFrame(state.frame);
    } else if (message.type === 'image') {
      const imageSource = `data:image/png;base64,${message.png}`;
      const requestedFrame = state.frame;
      const preview = new Image();
      preview.src = imageSource;
      preview.decode().then(() => {
        if (message.id !== latestRequest) {
          return;
        }
        image.src = imageSource;
        image.hidden = false;
        status.hidden = true;
        loadedFrame = requestedFrame;
        byId('window-tools').hidden = !message.window;
        if (message.window) {
          if (document.activeElement !== width || !state.window) {
            width.value = message.window.width;
          }
          if (document.activeElement !== level || !state.window) {
            level.value = message.window.level;
          }
        }
        resizeImage();
      }, () => {
        if (message.id === latestRequest) {
          showError('The preview image could not be displayed.');
        }
      });
    } else if (message.type === 'error') {
      showError(message.error);
    }
  });

  new ResizeObserver(resizeImage).observe(viewport);
  fit.addEventListener('click', () => setZoom(true));
  actual.addEventListener('click', () => setZoom(false, 100));
  zoom.addEventListener('input', () => setZoom(false, zoom.valueAsNumber));
  width.addEventListener('change', updateWindow);
  level.addEventListener('change', updateWindow);
  byId('reset').addEventListener('click', () => {
    delete state.window;
    requestRender();
  });
  previous.addEventListener('click', () => setFrame(state.frame - 1));
  next.addEventListener('click', () => setFrame(state.frame + 1));
  frame.addEventListener('input', () => setFrame(frame.valueAsNumber - 1));

  vscode.postMessage({ type: 'ready' });
})();
