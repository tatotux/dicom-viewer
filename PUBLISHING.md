# Publish DICOM SSH Viewer

This extension is published under the **tatotux** publisher, by Eduardo Uribe.

## Publisher

1. Sign in to [Manage Publishers & Extensions](https://marketplace.visualstudio.com/manage/publishers/) with the Microsoft account for tatotux.
2. If the publisher does not exist yet, select **Create publisher**. Use **tatotux** as the publisher ID and the display name. The ID cannot be changed later.
3. The extension identifier is `tatotux.dicom-ssh-viewer`.

The **Domain name** field is optional. Leave it empty unless you are verifying a domain you own. If you do fill it, enter only the domain, such as `tatotux.dev`, without `https://` or a path.

## Prepare a public release

Use Node.js 22 or later. From the repository root:

```sh
npm ci
npm test
npm run package
```

`package.json` already sets `publisher` to `tatotux`, the MIT license, and the source repository `https://github.com/tatotux/dicom-viewer`. The result is `dicom-ssh-viewer-0.1.3.vsix`.

The `private` flag in `package.json` prevents accidental publication to npm. VS Code Marketplace uses the VSIX.

## Upload the first release

1. In the [publisher dashboard](https://marketplace.visualstudio.com/manage/publishers/), open **tatotux** and select **New extension**, then **Visual Studio Code**.
2. Upload the VSIX and wait for Marketplace validation.
3. Open the resulting listing and install it in a Remote - SSH window to verify the published build.

For later releases, increment the version in `package.json` and `package-lock.json` with `npm version patch --no-git-tag-version`, build a new VSIX, and upload it to the existing listing. For automated releases, see Microsoft's [trusted publishing guide](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#secure-automated-publishing-to-visual-studio-marketplace).

## Source repository

The public source is [tatotux/dicom-viewer](https://github.com/tatotux/dicom-viewer).
