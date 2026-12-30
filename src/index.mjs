import { initializeCanvas, readPsd } from "ag-psd";
import { encodeRgbaToPng } from "./png.mjs";

// Pure-JS ImageData allocator so `readPsd(..., { useImageData: true })` runs in Node with zero native canvas bindings.
initializeCanvas(
  () => {
    throw new Error("HTML canvas is not required when using useImageData mode");
  },
  (width, height) => ({
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  }),
);

function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  throw new TypeError("Expected Uint8Array, Buffer, or ArrayBuffer");
}

function sanitizeFileSegment(name, fallback) {
  const clean = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return clean || fallback;
}

function collectNodes(children, parentPath, flatOut, options) {
  const nodes = [];
  for (const child of children || []) {
    const name = child.name || "Untitled Layer";
    const visible = child.hidden !== true;
    const isGroup = Array.isArray(child.children);
    const left = Number.isFinite(child.left) ? Math.round(child.left) : 0;
    const top = Number.isFinite(child.top) ? Math.round(child.top) : 0;
    const right = Number.isFinite(child.right) ? Math.round(child.right) : left;
    const bottom = Number.isFinite(child.bottom) ? Math.round(child.bottom) : top;
    const width = Math.max(0, right - left);
    const height = Math.max(0, bottom - top);
    const opacity = typeof child.opacity === "number" ? Number(child.opacity.toFixed(3)) : 1;
    const blendMode = child.blendMode || "normal";
    const text = typeof child.text?.text === "string" ? child.text.text : null;
    const pathParts = [...parentPath, name];

    const node = {
      name,
      path: pathParts.join(" / "),
      type: isGroup ? "group" : text !== null ? "text" : "layer",
      visible,
      opacity,
      blendMode,
      box: [left, top, right, bottom],
      width,
      height,
      ...(text !== null ? { text } : {}),
    };

    if (isGroup) {
      node.children = collectNodes(child.children, pathParts, flatOut, options);
    } else if ((visible || options.includeHidden) && child.imageData && width > 0 && height > 0) {
      flatOut.push({
        node,
        imageData: child.imageData,
      });
    }

    nodes.push(node);
  }
  return nodes;
}

/**
 * Inspects a PSD/PSB buffer and returns document metadata plus its full hierarchical layer tree.
 */
export function inspectPsd(buffer, options = {}) {
  const bytes = toUint8Array(buffer);
  const psd = readPsd(bytes, {
    skipLayerImageData: true,
    skipCompositeImageData: true,
    skipThumbnail: true,
  });

  const flat = [];
  const tree = collectNodes(psd.children, [], flat, {
    includeHidden: options.includeHidden !== false,
  });

  const countLayers = (nodes) =>
    nodes.reduce(
      (sum, n) => sum + (n.type === "group" ? countLayers(n.children || []) : 1),
      0,
    );

  return {
    width: psd.width,
    height: psd.height,
    channels: psd.channels,
    bitsPerChannel: psd.bitsPerChannel,
    colorMode: psd.colorMode,
    layerCount: countLayers(tree),
    layers: tree,
  };
}

/**
 * Extracts rasterized layers from a PSD buffer into transparent PNG buffers
 * plus a JSON-serializable manifest (ordered bottom-to-top, matching PSD z-index).
 */
export function extractPsdLayers(buffer, options = {}) {
  const includeHidden = options.includeHidden === true;
  const fullCanvas = options.fullCanvas === true;
  const bytes = toUint8Array(buffer);
  const psd = readPsd(bytes, {
    useImageData: true,
    skipCompositeImageData: true,
    skipThumbnail: true,
  });

  const flat = [];
  const tree = collectNodes(psd.children, [], flat, { includeHidden });
  const usedNames = new Set();

  const layers = flat.map(({ node, imageData }, idx) => {
    const zIndex = idx + 1;
    const prefix = String(zIndex).padStart(2, "0");
    const slug = sanitizeFileSegment(node.name, `layer-${prefix}`);
    let file = `${prefix}-${slug}.png`;
    let suffix = 2;
    while (usedNames.has(file)) {
      file = `${prefix}-${slug}-${suffix}.png`;
      suffix += 1;
    }
    usedNames.add(file);

    let outW = imageData.width;
    let outH = imageData.height;
    let rgba = imageData.data;

    if (fullCanvas && psd.width > 0 && psd.height > 0) {
      outW = psd.width;
      outH = psd.height;
      const canvas = new Uint8ClampedArray(outW * outH * 4);
      const [left, top] = node.box;
      for (let y = 0; y < imageData.height; y += 1) {
        const dstY = top + y;
        if (dstY < 0 || dstY >= outH) continue;
        for (let x = 0; x < imageData.width; x += 1) {
          const dstX = left + x;
          if (dstX < 0 || dstX >= outW) continue;
          const srcIdx = (y * imageData.width + x) * 4;
          const dstIdx = (dstY * outW + dstX) * 4;
          canvas[dstIdx] = rgba[srcIdx];
          canvas[dstIdx + 1] = rgba[srcIdx + 1];
          canvas[dstIdx + 2] = rgba[srcIdx + 2];
          canvas[dstIdx + 3] = rgba[srcIdx + 3];
        }
      }
      rgba = canvas;
    }

    return {
      zIndex,
      file,
      name: node.name,
      path: node.path,
      type: node.type,
      visible: node.visible,
      opacity: node.opacity,
      blendMode: node.blendMode,
      box: fullCanvas ? [0, 0, outW, outH] : node.box,
      sourceBox: node.box,
      width: outW,
      height: outH,
      ...(node.text !== undefined ? { text: node.text } : {}),
      png: encodeRgbaToPng(rgba, outW, outH),
    };
  });

  return {
    width: psd.width,
    height: psd.height,
    channels: psd.channels,
    bitsPerChannel: psd.bitsPerChannel,
    colorMode: psd.colorMode,
    tree,
    layers,
  };
}

/**
 * Formats an `inspectPsd()` result into a readable ASCII tree for terminal output.
 */
export function formatLayerTree(report) {
  const lines = [
    `Canvas: ${report.width}x${report.height}px (${report.bitsPerChannel}-bit, ${report.layerCount} layer${report.layerCount === 1 ? "" : "s"})`,
  ];

  const walk = (nodes, indent) => {
    // Display top-to-bottom like Photoshop's Layers panel
    const topDown = [...nodes].reverse();
    for (const node of topDown) {
      const vis = node.visible ? "●" : "○";
      const tag = node.type === "group" ? "[group]" : node.type === "text" ? "[text]" : "[layer]";
      const dims = node.type === "group" ? "" : ` ${node.width}x${node.height} @ (${node.box[0]},${node.box[1]})`;
      const textPreview = node.text ? ` "${node.text.replace(/\s+/g, " ").slice(0, 40)}"` : "";
      lines.push(`${indent}${vis} ${tag} ${node.name}${dims}${textPreview}`);
      if (node.children?.length) {
        walk(node.children, `${indent}  `);
      }
    }
  };

  walk(report.layers, "  ");
  return lines.join("\n");
}
