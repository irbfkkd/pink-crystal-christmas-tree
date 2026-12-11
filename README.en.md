# Pink Crystal Christmas Tree (`noel.js`)

[简体中文](./README.md)

A 100% procedural 3D Pink Crystal Christmas Tree animation built with Three.js, custom GLSL shaders, and UnrealBloom post-processing. **Zero image assets, zero video assets, zero build step** — fork and enable GitHub Pages to get your own live shareable card in seconds.

![Preview](./docs/preview.png)

## Storyboard

![Storyboard](./docs/storyboard.png)

## Quick Deploy (GitHub Pages)

1. **Fork** this repository.
2. Go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. Trigger the `Deploy to GitHub Pages` workflow (or push a commit).

## Customize via URL Parameters

Share personalized wishes without touching any code:

```text
https://<username>.github.io/pink-crystal-christmas-tree/?title=Merry%20Christmas&msg=Line%201|Line%202|Line%203&en=May%20this%20winter%20be%20kind%20to%20you,%20too.
```

- `title`: Script heading
- `msg`: Pipe-separated (`|`) message lines
- `en`: Italic subtitle
- `loop=1`: Loop animation automatically (defaults to staying on the pulsing heart finale)
- `code=0`: Hide the top-left `noel.js` code panel
- `quality=low|medium|high`: Particle density preset
- `t=20.5`: Freeze at a specific timestamp (seconds)
- `record=1`: Record a WebM video via `MediaRecorder`

Or edit defaults directly in [`src/config.js`](./src/config.js).

## Local Preview

```bash
npx serve .
# or
python -m http.server 8080
```

## License

[MIT](./LICENSE)
