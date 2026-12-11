import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { ImagePickerAsset } from "expo-image-picker";

/** Longest side of a chat photo, in pixels: plenty for a phone screen, small enough for a slow network. */
const MAX_SIDE = 1600;

/** Scale a picked photo down and re-encode it as JPEG before upload; on failure, send the original. */
export async function shrinkPhoto(a: ImagePickerAsset): Promise<{ uri: string; name: string; type: string }> {
  try {
    const ctx = ImageManipulator.manipulate(a.uri);
    if (a.width > MAX_SIDE || a.height > MAX_SIDE) ctx.resize(a.width >= a.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
    return { uri: out.uri, name: "photo.jpg", type: "image/jpeg" };
  } catch {
    return { uri: a.uri, name: a.fileName ?? "photo.jpg", type: a.mimeType ?? "image/jpeg" };
  }
}
