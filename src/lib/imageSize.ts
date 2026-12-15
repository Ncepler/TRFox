// Reads a photo's pixel size from the first few KB of the file (JPEG SOF
// or PNG IHDR), without downloading the whole image. Used to pick which
// photo can be shown full-screen without being stretched past its real
// resolution. Results are kept in memory for the life of the server
// instance, since an uploaded blob URL never changes content.

export type ImageSize = { width: number; height: number };

const cache = new Map<string, ImageSize | null>();

function readJpeg(b: Uint8Array): ImageSize | null {
  let i = 2;
  let orientation = 1;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = b[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    const len = (b[i + 2] << 8) | b[i + 3];
    // APP1 Exif: pick up the orientation so rotated phone photos report
    // the size they're actually displayed at.
    if (marker === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) {
      const t = i + 10;
      const le = b[t] === 0x49;
      const u16 = (o: number) => (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
      const u32 = (o: number) =>
        le
          ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0
          : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
      const ifd = t + u32(t + 4);
      const count = ifd + 2 <= b.length ? u16(ifd) : 0;
      for (let k = 0; k < count; k++) {
        const e = ifd + 2 + k * 12;
        if (e + 10 > b.length) break;
        if (u16(e) === 0x0112) orientation = u16(e + 8);
      }
    }
    const isSof =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      const height = (b[i + 5] << 8) | b[i + 6];
      const width = (b[i + 7] << 8) | b[i + 8];
      return orientation >= 5 ? { width: height, height: width } : { width, height };
    }
    i += 2 + len;
  }
  return null;
}

function readPng(b: Uint8Array): ImageSize | null {
  if (b.length < 24) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { width: dv.getUint32(16), height: dv.getUint32(20) };
}

export async function probeImageSize(url: string): Promise<ImageSize | null> {
  if (cache.has(url)) return cache.get(url)!;
  let size: ImageSize | null = null;
  try {
    const res = await fetch(url, {
      headers: { Range: "bytes=0-65535" },
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (res.ok) {
      const b = new Uint8Array(await res.arrayBuffer());
      if (b[0] === 0xff && b[1] === 0xd8) size = readJpeg(b);
      else if (b[0] === 0x89 && b[1] === 0x50) size = readPng(b);
    }
  } catch {
    size = null;
  }
  // Only remember successes, so a transient failure gets retried.
  if (size) cache.set(url, size);
  return size;
}
