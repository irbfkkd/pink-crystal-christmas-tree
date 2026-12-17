# Pink Crystal Christmas Tree (`noel.js`)

[简体中文](./README.md)

A 100% procedural 3D Pink Crystal Christmas Tree collector's edition built with Three.js, custom GLSL shaders, and UnrealBloom post-processing. **Zero image, video, or audio assets, zero build step** — featuring an Obsidian Frozen Mirror Lake, Haute-Joaillerie diamond dispersion & 4-ray starbursts, Wishing Shooting Stars, interactive 3D fingertip stardust & click-to-release Wish Stars, plus a built-in one-click Custom Greeting Link Generator.

![Preview](./docs/preview.png)

## Signature Interactive Features

- **Release Your Own Wish Star**: Echoing *"When making wishes for them, remember to save one for yourself"* — tap anywhere in the night sky during the finale to launch a rose-crystal Wish Star with a silk comet tail into the pulsing Heart Crown, triggering a 4-way symphony: **Heart Crown starburst flare → Galaxy Ribbon & Tree champagne resonance wave → Concentric crystal frost rings on the Obsidian Mirror Lake → A Wishing Shooting Star across the Aurora Sky**.
- **3D Fingertip Fairy Stardust**: Glide your cursor or finger to scatter shimmering 3D rose-champagne stardust in space.
- **One-Click Custom Wish Link UI**: Click **`✦ 定制祝福`** in the bottom-right corner after the finale to customize the title, poem lines, and subtitle and copy a personalized shareable link in one click.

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
