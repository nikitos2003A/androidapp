// Store already-compressed JPEGs in one portable ZIP, without re-encoding them.
export function crc32(bytes: Uint8Array) {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ ~0) >>> 0;
}
export function imageZip(files: { name: string; data: Uint8Array }[]) {
  const names = files.map(({ name }) => {
    if (!/^[\w.-]+$/.test(name)) throw Error("Недопустимое имя файла.");
    return Uint8Array.from(name, (char) => char.charCodeAt(0));
  });
  const bodyLength = files.reduce((total, { data }, i) => total + 30 + names[i].length + data.length, 0);
  const directoryLength = names.reduce((total, name) => total + 46 + name.length, 0);
  const bytes = new Uint8Array(bodyLength + directoryLength + 22);
  const view = new DataView(bytes.buffer);
  const word = (at: number, n: number) => view.setUint16(at, n, true);
  const long = (at: number, n: number) => view.setUint32(at, n, true);
  let body = 0, dir = bodyLength;
  files.forEach(({ data }, i) => {
    const name = names[i], crc = crc32(data);
    long(body, 0x04034b50); word(body + 4, 20); word(body + 12, 0x21);
    long(body + 14, crc); long(body + 18, data.length); long(body + 22, data.length);
    word(body + 26, name.length);
    bytes.set(name, body + 30); bytes.set(data, body + 30 + name.length);
    long(dir, 0x02014b50); word(dir + 4, 20); word(dir + 6, 20); word(dir + 14, 0x21);
    long(dir + 16, crc); long(dir + 20, data.length); long(dir + 24, data.length);
    word(dir + 28, name.length); long(dir + 42, body);
    bytes.set(name, dir + 46);
    body += 30 + name.length + data.length;
    dir += 46 + name.length;
  });
  long(dir, 0x06054b50); word(dir + 8, files.length); word(dir + 10, files.length);
  long(dir + 12, directoryLength); long(dir + 16, bodyLength);
  return bytes;
}
