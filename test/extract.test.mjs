import assert from "node:assert/strict";
import test from "node:test";
import { writePsdBuffer } from "ag-psd";
import { extractPsdLayers, formatLayerTree, inspectPsd } from "../src/index.mjs";

function makeSolidRgba(width, height, r, g, b, a = 255) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = a;
  }
  return { width, height, data };
}

function makeFixturePsd() {
  return writePsdBuffer({
    width: 16,
    height: 12,
    children: [
      {
        name: "Background",
        left: 0,
        top: 0,
        imageData: makeSolidRgba(16, 12, 240, 244, 248, 255),
      },
      {
        name: "Foreground",
        children: [
          {
            name: "Red Badge",
            left: 2,
            top: 3,
            imageData: makeSolidRgba(6, 4, 214, 63, 20, 255),
          },
          {
            name: "Hidden Guide",
            hidden: true,
            left: 0,
            top: 0,
            imageData: makeSolidRgba(4, 4, 0, 255, 0, 128),
          },
        ],
      },
    ],
  });
}

test("inspectPsd returns canvas size, nested groups, and formatted ASCII tree", () => {
  const psdBuf = makeFixturePsd();
  const report = inspectPsd(psdBuf);
  assert.equal(report.width, 16);
  assert.equal(report.height, 12);
  assert.equal(report.layerCount, 3);
  assert.equal(report.layers.length, 2);
  assert.equal(report.layers[1].type, "group");
  assert.equal(report.layers[1].children.length, 2);

  const treeText = formatLayerTree(report);
  assert.match(treeText, /Canvas: 16x12px/);
  assert.match(treeText, /\[group\] Foreground/);
  assert.match(treeText, /Red Badge 6x4 @ \(2,3\)/);
});

test("extractPsdLayers extracts visible transparent PNGs by default and supports fullCanvas + includeHidden", () => {
  const psdBuf = makeFixturePsd();

  const trimmed = extractPsdLayers(psdBuf);
  assert.equal(trimmed.layers.length, 2);
  assert.equal(trimmed.layers[0].file, "01-background.png");
  assert.equal(trimmed.layers[1].file, "02-red-badge.png");
  assert.deepEqual(trimmed.layers[1].box, [2, 3, 8, 7]);
  // Verify valid PNG magic header
  assert.deepEqual([...trimmed.layers[1].png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);

  const padded = extractPsdLayers(psdBuf, { includeHidden: true, fullCanvas: true });
  assert.equal(padded.layers.length, 3);
  assert.equal(padded.layers[1].width, 16);
  assert.equal(padded.layers[1].height, 12);
  assert.deepEqual(padded.layers[1].sourceBox, [2, 3, 8, 7]);
  assert.equal(padded.layers[2].visible, false);
});
