import { PassThrough, Readable } from 'node:stream';
import { readZip } from './zip-reader.fixtures';
import { ZipWriter } from './zip-writer';

async function build(fill: (zip: ZipWriter) => Promise<void>): Promise<Buffer> {
  const out = new PassThrough();
  const pieces: Buffer[] = [];
  out.on('data', (piece: Buffer) => pieces.push(piece));
  const zip = new ZipWriter(out);
  await fill(zip);
  await zip.end();
  out.end();
  return Buffer.concat(pieces);
}

describe('ZipWriter', () => {
  it('guarda entradas sin comprimir y comprimidas que se leen igual', async () => {
    const photo = Buffer.from([0xff, 0xd8, 1, 2, 3, 4]);
    const lines = [
      'id,nombre\r\n',
      '1,José Núñez\r\n',
      '2,"Ana, la de Tepic"\r\n',
    ];
    const zip = await build(async (writer) => {
      await writer.addFile('imágenes/1.jpg', photo);
      await writer.addStream(
        'pacientes.csv',
        Readable.from(lines.map((line) => Buffer.from(line, 'utf8'))),
      );
      await writer.addStream('vacío.csv', Readable.from([]));
    });
    const files = readZip(zip);
    expect([...files.keys()]).toEqual([
      'imágenes/1.jpg',
      'pacientes.csv',
      'vacío.csv',
    ]);
    expect(files.get('imágenes/1.jpg')).toEqual(photo);
    expect(files.get('pacientes.csv')?.toString('utf8')).toBe(lines.join(''));
    expect(files.get('vacío.csv')?.length).toBe(0);
  });
});
