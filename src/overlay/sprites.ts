import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type { AnimationMetadata, CreatureDefinition } from "@/types";

// Bundled sprite sheets, resolved by file name at build time.
const bundled = import.meta.glob("../assets/creatures/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

// Baked scenery props (KayKit Halloween Bits, CC0), keyed by file name without extension.
const propFiles = import.meta.glob("../assets/props/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
export const PROP_URLS: [string, string][] = Object.entries(propFiles).map(([p, url]) => [p.split("/").pop()!.replace(/\.png$/, ""), url]);

const blobCache = new Map<string, string>();

/**
 * URL of a creature's sprite sheet.
 * - `builtin:<name>` resolves to a bundled asset.
 * - `asset:<id>` is an imported sheet; its (sanitized) bytes come from the `get_asset`
 *   command and are wrapped in a blob URL. Cached so repeated loads are cheap.
 * - anything else is treated as a file path via the asset protocol.
 */
export async function resolveSpriteUrl(def: CreatureDefinition): Promise<string | null> {
  if (def.assetPath.startsWith("builtin:")) {
    return bundled[`../assets/creatures/${def.assetPath.slice("builtin:".length)}.png`] ?? null;
  }
  if (def.assetPath.startsWith("asset:")) {
    const id = def.assetPath.slice("asset:".length);
    const cached = blobCache.get(id);
    if (cached) return cached;
    const bytes = await invoke<ArrayBuffer>("get_asset", { id });
    const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    blobCache.set(id, url);
    return url;
  }
  return def.assetPath ? convertFileSrc(def.assetPath) : null;
}

export function metaFromDefinition(def: CreatureDefinition): AnimationMetadata {
  return { id: def.id, name: def.name, sprite: def.sprite, frameWidth: def.frameWidth, frameHeight: def.frameHeight, animations: def.animations };
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(url: string): Promise<HTMLImageElement> {
  let p = imageCache.get(url);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        imageCache.delete(url);
        reject(new Error(`could not load ${url}`));
      };
      img.src = url;
    });
    imageCache.set(url, p);
  }
  return p;
}

/** Drop a cached imported sheet so an edited creature reloads its artwork. */
export function invalidateAsset(assetId: string): void {
  const url = blobCache.get(assetId);
  if (url) {
    URL.revokeObjectURL(url);
    blobCache.delete(assetId);
    imageCache.delete(url);
  }
}
