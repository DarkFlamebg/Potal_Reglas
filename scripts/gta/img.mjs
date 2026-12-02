// Lector de archivos IMG versión 2 (GTA San Andreas). Solo lectura.
import fs from "node:fs";

export class ImgArchive {
  constructor(file) {
    this.file = file;
    this.fd = fs.openSync(file, "r");
    const head = Buffer.alloc(8);
    fs.readSync(this.fd, head, 0, 8, 0);
    if (head.toString("latin1", 0, 4) !== "VER2") throw new Error(`${file}: no es un IMG VER2`);
    const n = head.readUInt32LE(4);
    const dir = Buffer.alloc(n * 32);
    fs.readSync(this.fd, dir, 0, dir.length, 8);
    this.entries = new Map();
    for (let i = 0; i < n; i++) {
      const o = i * 32;
      const offset = dir.readUInt32LE(o) * 2048;
      const size = (dir.readUInt16LE(o + 4) || dir.readUInt16LE(o + 6)) * 2048;
      const raw = dir.toString("latin1", o + 8, o + 32);
      const name = raw.slice(0, raw.indexOf("\0") >= 0 ? raw.indexOf("\0") : 24).toLowerCase();
      this.entries.set(name, { offset, size });
    }
  }
  has(name) { return this.entries.has(name.toLowerCase()); }
  read(name) {
    const e = this.entries.get(name.toLowerCase());
    if (!e) return null;
    const buf = Buffer.alloc(e.size);
    fs.readSync(this.fd, buf, 0, e.size, e.offset);
    return buf;
  }
  close() { fs.closeSync(this.fd); }
}
