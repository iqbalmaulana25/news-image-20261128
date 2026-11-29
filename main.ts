// news-image-20261128 entry (Node 22, standard library only).
// The image is the entry.png beside this file: a one-page newspaper front
// page summing up Saturday 28 November 2026's world news. This program
// copies it to /output/entry.png (or $MAKEFUN_OUTPUT_DIR outside the
// grader) and reports on stderr any gate limit the picture is past, so a
// local run shows problems before submitting:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, existsSync, fstatSync, openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';

const SRC = new URL('./entry.png', import.meta.url);
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const DEST = join(OUT_DIR, 'entry.png');

copyFileSync(SRC, DEST);

// Confirm the copy landed before the gate preview runs, so a missing
// /output (rather than a bad picture) fails loudly instead of silently.
if (!existsSync(DEST)) throw new Error(`main.ts: copy failed, ${DEST} does not exist`);
console.error(`main.ts: wrote ${DEST}`);

for (const line of gateRefusals(SRC)) console.error(line);

// ---- local gate preview: PNG/JPEG size and byte caps ----

/** One line per gate limit the picture at `file` breaks, none when it is inside them. */
function gateRefusals(file: URL): string[] {
  const fd = openSync(file, 'r');
  let sizeBytes: number;
  let head: Buffer;
  try {
    sizeBytes = fstatSync(fd).size;
    head = Buffer.alloc(Math.min(sizeBytes, 4 * 1024 * 1024));
    head = head.subarray(0, readSync(fd, head, 0, head.length, 0));
  } finally {
    closeSync(fd);
  }
  const name = file.pathname.slice(file.pathname.lastIndexOf('/') + 1);
  const dims = pngOrJpegSize(head);
  const problems: string[] = [];
  if (sizeBytes > 1048576) problems.push(`picture cap: ${name} is ${sizeBytes.toLocaleString('en-US')} bytes (max 1,048,576)`);
  if (dims === null) problems.push(`picture: ${name} is neither a PNG nor a JPEG whose size can be read`);
  else if (dims.width > 1024 || dims.height > 1024) problems.push(`picture cap: ${name} is ${dims.width}x${dims.height} pixels (max 1024x1024)`);
  if (problems.length === 0) return [];
  const facts = dims === null ? `${sizeBytes.toLocaleString('en-US')} bytes` : `${sizeBytes.toLocaleString('en-US')} bytes, ${dims.width}x${dims.height} pixels`;
  return [`main.ts: copied ${name} (${facts}), but the gate refuses it:`, ...problems.map((p) => `  ${p}`)];
}

/** Width and height from a PNG IHDR or a JPEG frame header, else null. */
function pngOrJpegSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const u32 = (at: number): number => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 24 && pngSig.every((v, i) => b[i] === v) && String.fromCharCode(...b.subarray(12, 16)) === 'IHDR') {
    return { width: u32(16), height: u32(20) };
  }
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const m = b[at + 1]!;
    if (m === 0xff) at += 1;
    else if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) at += 2;
    else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: u16(at + 7), height: u16(at + 5) };
    else if (m === 0xd9 || m === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
