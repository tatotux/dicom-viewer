const { randomBytes } = require('node:crypto');
const vscode = require('vscode');
const { maxFileBytes, parseDicom } = require('./dicom');
const { viewerHtml } = require('./viewer-html');

const viewType = 'dicomSshViewer.preview';

function activate(context) {
  const media = vscode.Uri.joinPath(context.extensionUri, 'media');
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(viewType, {
      async openCustomDocument(uri, _context, token) {
        const document = { uri, dispose() {} };
        try {
          const info = await vscode.workspace.fs.stat(uri);
          if (info.size > maxFileBytes) {
            throw new Error('This DICOM file exceeds the 256 MiB preview limit.');
          }
          if (!token.isCancellationRequested) {
            document.image = parseDicom(await vscode.workspace.fs.readFile(uri));
          }
        } catch (error) {
          document.error = errorMessage(error);
        }
        return document;
      },

      resolveCustomEditor(document, panel) {
        const { webview } = panel;
        webview.options = { enableScripts: true, localResourceRoots: [media] };
        const subscription = webview.onDidReceiveMessage(async message => {
          if (message?.type === 'ready') {
            await webview.postMessage(document.error
              ? { type: 'error', error: document.error }
              : { type: 'ready', metadata: document.image.metadata, remote: vscode.env.remoteName });
            return;
          }

          if (message?.type !== 'render' || !Number.isInteger(message.id) || !document.image) {
            return;
          }

          try {
            const image = await document.image.render(message.frame, message.window);
            await webview.postMessage({ type: 'image', id: message.id, ...image });
          } catch (error) {
            await webview.postMessage({ type: 'error', id: message.id, error: errorMessage(error) });
          }
        });
        panel.onDidDispose(() => subscription.dispose());
        webview.html = viewerHtml({
          nonce: randomBytes(18).toString('base64'),
          cspSource: webview.cspSource,
          style: webview.asWebviewUri(vscode.Uri.joinPath(media, 'viewer.css')),
          script: webview.asWebviewUri(vscode.Uri.joinPath(media, 'viewer.js'))
        });
      }
    }),
    vscode.commands.registerCommand('dicomSshViewer.open', async () => {
      const [uri] = await vscode.window.showOpenDialog({
        title: 'Open DICOM File',
        canSelectFiles: true,
        canSelectMany: false
      }) ?? [];
      if (uri) {
        await vscode.commands.executeCommand('vscode.openWith', uri, viewType);
      }
    })
  );
}

function errorMessage(error) {
  return error instanceof Error ? error.message : 'The DICOM data could not be read.';
}

module.exports = { activate };
