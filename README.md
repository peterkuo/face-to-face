# Face to Face

[Open Face to Face](https://peterkuo.github.io/face-to-face/) · [More apps by TaiOne](https://peterkuo.github.io/webApps/)

An offline, zero-upload dual-sided writing slate and bargaining calculator for phones, tablets, and desktop browsers. Lay your device flat on a table: write, type, or tap numbers on the lower half and the upper half mirrors **180°** live for the person across from you.

## Features

- **180° dual-sided slate**: Draw smooth aspect-preserved vector strokes or type notes that auto-fit large and crisp on the opposite half.
- **Dual-sided bargaining calculator**: Instant **−10%**, **−20%**, **−30%**, and **÷2** shortcuts with tabular numerals that never jitter.
- **One-tap flip & high contrast**: Flip the center hinge so the other person can reply directly; toggle **Warm stone** / **Dark slate** for bright or dim rooms.
- **Undo recovery**: Recover the last stroke or an accidental Clear in Slate mode.
- **Privacy & offline**: Zero uploads, zero external runtime dependencies, no tracking in local previews or offline HTML downloads.
- **18 languages**: Automatic browser language detection with English fallback and manual override.

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/face-to-face/`. The request uses a fixed title and a random cache buster. It excludes URL parameters, fragments, user input, drawings, typed messages, and calculations. Local previews, offline launches, and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy; use **? → Check for updates and install** in the installed app to upgrade it. Both modes work offline using their last complete copy.

With the page focused, press Ctrl+S, ⌘S, or **? → Download offline HTML** to save a standalone single-file copy. The saved file stays fixed at that version even when online.

For iPhone and iPad, use Safari’s Share menu → **Add to Home Screen**. For Android phones and tablets, open Chrome’s menu → **Install** or **Add to Home screen**. Launch once online to cache the app.

## Version history

Open Help (?) and expand **Version history** while online to open or download archived releases with isolated preferences.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the preview](http://127.0.0.1:4173/). Publish on clean `main` via `../webapp-kit/tools/publish-app.mjs face-to-face --publish --queue`.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
