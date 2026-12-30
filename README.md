# psd-layer-extractor

Zero-native-dependency Node.js CLI and library to inspect Adobe Photoshop `.psd` / `.psb` layer trees and extract transparent PNG layers plus a `layers.json` manifest.

Need a zero-install browser version that runs 100% locally without uploading files?
Try the free [LayerSplit PSD Layer Extractor](https://layersplit.com/psd-layer-extractor) in your browser.

Starting from a flat PNG or JPG with no PSD source file?
Use [LayerSplit image to layers](https://layersplit.com) to separate a flat image into named transparent layers, restored backgrounds, and an editable PSD.

## Features

- **Zero native bindings**: parses PSDs with `ag-psd` (`useImageData: true`) and encodes transparent RGBA PNGs using Node's built-in `node:zlib` (no `node-canvas`, no Cairo, no Photoshop required).
- **Readable layer trees**: inspect nested groups, layer visibility, opacity, blend modes, text content, and pixel bounding boxes in terminal or `--json` format.
- **Trimmed or full-canvas PNG export**: extract each layer cropped to its tight pixel bounds (default) or padded to full PSD canvas dimensions (`--full-canvas`).
- **Deterministic `layers.json` manifest**: records stacking order (`zIndex`), `sourceBox`, `box`, visibility, and paths for game engines, Live2D/Spine pipelines, or web canvases.

## Quick start

```bash
npm install @layersplit/psd-layer-extractor
```

### Inspect a PSD layer tree

```bash
npx psd-layer-extractor inspect poster.psd
npx psd-layer-extractor inspect poster.psd --json
```

Example output:

```text
Canvas: 1280x720px (8-bit, 8 layers)
  ● [text] Headline Text SUMMER 612x114 @ (92,64) "SUMMER"
  ● [layer] Red 40% OFF Badge 244x244 @ (940,56)
  ● [layer] Foreground Sneaker 540x318 @ (310,260)
  ● [layer] Background Sneaker 434x262 @ (807,286)
  ● [layer] Filled background 1280x720 @ (0,0)
```

### Extract all layers to transparent PNGs

```bash
npx psd-layer-extractor extract poster.psd --out ./poster-layers
```

Optional flags:

- `--include-hidden`: also export layers marked hidden in Photoshop.
- `--full-canvas`: pad every extracted PNG to the full PSD canvas size so layers drop directly on top of each other without coordinates.

## Programmatic API

```js
import fs from "node:fs/promises";
import { inspectPsd, extractPsdLayers } from "@layersplit/psd-layer-extractor";

const buffer = await fs.readFile("poster.psd");

const report = inspectPsd(buffer);
console.log(report.width, report.height, report.layerCount);

const result = extractPsdLayers(buffer, { fullCanvas: false });
for (const layer of result.layers) {
  await fs.writeFile(layer.file, layer.png);
}
```

## Related resources

- **Browser PSD tools (free, local-only)**: [PSD Layer Extractor](https://layersplit.com/psd-layer-extractor) and [PSD Viewer](https://layersplit.com/psd-viewer)
- **AI flat-image layer separation**: [LayerSplit](https://layersplit.com) ([character to layers](https://layersplit.com/character-to-layers), [poster to layers](https://layersplit.com/poster-to-layers))
- **Open benchmark dataset (CC BY 4.0)**: [layersplit/layersplit-samples](https://github.com/layersplit/layersplit-samples)

## License

MIT - see [LICENSE](LICENSE).
