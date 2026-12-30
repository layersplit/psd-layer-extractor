export interface PsdLayerNode {
  name: string;
  path: string;
  type: "group" | "layer" | "text";
  visible: boolean;
  opacity: number;
  blendMode: string;
  box: [number, number, number, number];
  width: number;
  height: number;
  text?: string;
  children?: PsdLayerNode[];
}

export interface PsdInspectReport {
  width: number;
  height: number;
  channels: number;
  bitsPerChannel: number;
  colorMode: number;
  layerCount: number;
  layers: PsdLayerNode[];
}

export interface ExtractedPsdLayer {
  zIndex: number;
  file: string;
  name: string;
  path: string;
  type: "layer" | "text";
  visible: boolean;
  opacity: number;
  blendMode: string;
  box: [number, number, number, number];
  sourceBox: [number, number, number, number];
  width: number;
  height: number;
  text?: string;
  png: Buffer;
}

export interface PsdExtractResult {
  width: number;
  height: number;
  channels: number;
  bitsPerChannel: number;
  colorMode: number;
  tree: PsdLayerNode[];
  layers: ExtractedPsdLayer[];
}

export function inspectPsd(
  buffer: Uint8Array | ArrayBuffer,
  options?: { includeHidden?: boolean },
): PsdInspectReport;

export function extractPsdLayers(
  buffer: Uint8Array | ArrayBuffer,
  options?: { includeHidden?: boolean; fullCanvas?: boolean },
): PsdExtractResult;

export function formatLayerTree(report: PsdInspectReport): string;
