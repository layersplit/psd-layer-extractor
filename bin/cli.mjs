#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { extractPsdLayers, formatLayerTree, inspectPsd } from "../src/index.mjs";

const USAGE = `psd-layer-extractor - Inspect PSD layer trees and extract transparent PNG layers

Usage:
  psd-layer-extractor inspect <file.psd> [--json]
  psd-layer-extractor extract <file.psd> [--out <dir>] [--include-hidden] [--full-canvas]

Options:
  --json             Output machine-readable JSON (inspect command)
  --out, -o <dir>    Destination directory (default: ./<filename>-layers)
  --include-hidden   Also extract hidden PSD layers
  --full-canvas      Pad every PNG layer to the full PSD canvas dimensions
  --help, -h         Show this help message
`;

function parseArgs(argv) {
  const args = [];
  const flags = {
    json: false,
    includeHidden: false,
    fullCanvas: false,
    help: false,
    out: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") flags.json = true;
    else if (arg === "--include-hidden") flags.includeHidden = true;
    else if (arg === "--full-canvas") flags.fullCanvas = true;
    else if (arg === "--help" || arg === "-h") flags.help = true;
    else if ((arg === "--out" || arg === "-o") && argv[i + 1]) {
      flags.out = argv[++i];
    } else {
      args.push(arg);
    }
  }
  return { args, flags };
}

async function main() {
  const { args, flags } = parseArgs(process.argv.slice(2));
  if (flags.help || args.length < 2) {
    process.stdout.write(USAGE);
    process.exit(flags.help ? 0 : 1);
  }

  const [command, inputFile] = args;
  const buffer = await fs.readFile(inputFile);

  if (command === "inspect") {
    const report = inspectPsd(buffer);
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else {
      process.stdout.write(`${formatLayerTree(report)}\n`);
    }
    return;
  }

  if (command === "extract") {
    const base = path.basename(inputFile, path.extname(inputFile));
    const outDir = path.resolve(flags.out || `${base}-layers`);
    await fs.mkdir(outDir, { recursive: true });

    const result = extractPsdLayers(buffer, {
      includeHidden: flags.includeHidden,
      fullCanvas: flags.fullCanvas,
    });

    const manifestLayers = [];
    for (const layer of result.layers) {
      await fs.writeFile(path.join(outDir, layer.file), layer.png);
      const { png: _png, ...meta } = layer;
      manifestLayers.push(meta);
    }

    const manifest = {
      source: path.basename(inputFile),
      width: result.width,
      height: result.height,
      bitsPerChannel: result.bitsPerChannel,
      fullCanvas: flags.fullCanvas,
      layers: manifestLayers,
    };

    await fs.writeFile(
      path.join(outDir, "layers.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );

    process.stdout.write(
      `Extracted ${manifestLayers.length} layer(s) + layers.json into ${outDir}\n`,
    );
    return;
  }

  process.stderr.write(`Unknown command: ${command}\n\n${USAGE}`);
  process.exit(1);
}

main().catch((err) => {
  process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
