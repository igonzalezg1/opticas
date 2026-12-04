import { once } from 'node:events';
import type { Writable } from 'node:stream';
import { crc32, createDeflateRaw } from 'node:zlib';

const UINT32_MAX = 0xffffffff;
const UINT16_MAX = 0xffff;
const UTF8_NAMES = 0x0800;
const SIZES_AFTER_DATA = 0x0008;
const STORED = 0;
const DEFLATED = 8;

interface Entry {
  name: Buffer;
  flags: number;
  method: number;
  crc: number;
  compressedSize: number;
  size: number;
  offset: number;
}

/**
 * Escribe un ZIP directo a un flujo, entrada por entrada, sin tener el archivo completo en
 * memoria. Pasa a ZIP64 cuando el archivo rebasa 4 GB o 65 535 entradas; cada entrada debe
 * medir menos de 4 GB.
 */
export class ZipWriter {
  private readonly entries: Entry[] = [];
  private offset = 0;

  constructor(private readonly out: Writable) {}

  /** Entrada de tamaño conocido, sin comprimir: imágenes y PDF ya vienen comprimidos. */
  async addFile(path: string, data: Buffer): Promise<void> {
    const entry: Entry = {
      name: Buffer.from(path, 'utf8'),
      flags: UTF8_NAMES,
      method: STORED,
      crc: crc32(data),
      compressedSize: data.length,
      size: data.length,
      offset: this.offset,
    };
    await this.write(this.localHeader(entry));
    await this.write(data);
    this.entries.push(entry);
  }

  /** Entrada comprimida que se va generando: su tamaño se anota después de los datos. */
  async addStream(path: string, chunks: AsyncIterable<Buffer>): Promise<void> {
    const entry: Entry = {
      name: Buffer.from(path, 'utf8'),
      flags: UTF8_NAMES | SIZES_AFTER_DATA,
      method: DEFLATED,
      crc: 0,
      compressedSize: 0,
      size: 0,
      offset: this.offset,
    };
    await this.write(this.localHeader(entry));

    const deflate = createDeflateRaw();
    const flushed = (async () => {
      for await (const piece of deflate as AsyncIterable<Buffer>) {
        entry.compressedSize += piece.length;
        await this.write(piece);
      }
    })();
    try {
      for await (const chunk of chunks) {
        entry.crc = crc32(chunk, entry.crc);
        entry.size += chunk.length;
        if (!deflate.write(chunk)) await once(deflate, 'drain');
      }
    } finally {
      deflate.end();
    }
    await flushed;

    const descriptor = Buffer.alloc(16);
    descriptor.writeUInt32LE(0x08074b50, 0);
    descriptor.writeUInt32LE(entry.crc, 4);
    descriptor.writeUInt32LE(entry.compressedSize, 8);
    descriptor.writeUInt32LE(entry.size, 12);
    await this.write(descriptor);
    this.entries.push(entry);
  }

  /** Cierra el archivo: escribe el índice. No cierra el flujo de salida. */
  async end(): Promise<void> {
    const start = this.offset;
    for (const entry of this.entries) {
      await this.write(this.centralHeader(entry));
    }
    const size = this.offset - start;
    const count = this.entries.length;
    const zip64 = count > UINT16_MAX || start > UINT32_MAX || size > UINT32_MAX;
    if (zip64) {
      const record = Buffer.alloc(56);
      record.writeUInt32LE(0x06064b50, 0);
      record.writeBigUInt64LE(44n, 4);
      record.writeUInt16LE(45, 12);
      record.writeUInt16LE(45, 14);
      record.writeBigUInt64LE(BigInt(count), 24);
      record.writeBigUInt64LE(BigInt(count), 32);
      record.writeBigUInt64LE(BigInt(size), 40);
      record.writeBigUInt64LE(BigInt(start), 48);
      const locator = Buffer.alloc(20);
      locator.writeUInt32LE(0x07064b50, 0);
      locator.writeBigUInt64LE(BigInt(this.offset), 8);
      locator.writeUInt32LE(1, 16);
      await this.write(record);
      await this.write(locator);
    }
    const tail = Buffer.alloc(22);
    tail.writeUInt32LE(0x06054b50, 0);
    tail.writeUInt16LE(Math.min(count, UINT16_MAX), 8);
    tail.writeUInt16LE(Math.min(count, UINT16_MAX), 10);
    tail.writeUInt32LE(Math.min(size, UINT32_MAX), 12);
    tail.writeUInt32LE(Math.min(start, UINT32_MAX), 16);
    await this.write(tail);
  }

  private localHeader(entry: Entry): Buffer {
    const sizesLater = (entry.flags & SIZES_AFTER_DATA) !== 0;
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(entry.flags, 6);
    header.writeUInt16LE(entry.method, 8);
    header.writeUInt32LE(sizesLater ? 0 : entry.crc, 14);
    header.writeUInt32LE(sizesLater ? 0 : entry.compressedSize, 18);
    header.writeUInt32LE(sizesLater ? 0 : entry.size, 22);
    header.writeUInt16LE(entry.name.length, 26);
    return Buffer.concat([header, entry.name]);
  }

  private centralHeader(entry: Entry): Buffer {
    const farOffset = entry.offset >= UINT32_MAX;
    const extra = Buffer.alloc(farOffset ? 12 : 0);
    if (farOffset) {
      extra.writeUInt16LE(0x0001, 0);
      extra.writeUInt16LE(8, 2);
      extra.writeBigUInt64LE(BigInt(entry.offset), 4);
    }
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(farOffset ? 45 : 20, 4);
    header.writeUInt16LE(farOffset ? 45 : 20, 6);
    header.writeUInt16LE(entry.flags, 8);
    header.writeUInt16LE(entry.method, 10);
    header.writeUInt32LE(entry.crc, 16);
    header.writeUInt32LE(entry.compressedSize, 20);
    header.writeUInt32LE(entry.size, 24);
    header.writeUInt16LE(entry.name.length, 28);
    header.writeUInt16LE(extra.length, 30);
    header.writeUInt32LE(farOffset ? UINT32_MAX : entry.offset, 42);
    return Buffer.concat([header, entry.name, extra]);
  }

  private async write(data: Buffer): Promise<void> {
    if (this.out.destroyed) throw new Error('La descarga se interrumpió');
    this.offset += data.length;
    if (this.out.write(data)) return;
    // Si quien descarga se va, `drain` nunca llega: `close` evita quedarse esperando.
    const closed = new AbortController();
    const onClose = () => closed.abort();
    this.out.once('close', onClose);
    try {
      await once(this.out, 'drain', { signal: closed.signal });
    } catch {
      throw new Error('La descarga se interrumpió');
    } finally {
      this.out.off('close', onClose);
    }
  }
}
