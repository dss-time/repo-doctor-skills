import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { deflateRawSync, inflateRawSync } from "node:zlib";

const LOCAL_FILE_HEADER_SIG = 0x04034b50;
const CENTRAL_DIR_HEADER_SIG = 0x02014b50;
const END_OF_CENTRAL_DIR_SIG = 0x06054b50;
const VERSION_MADE_BY_UNIX = (3 << 8) | 20;
const VERSION_NEEDED = 20;
const UTF8_FLAG = 0x0800;
const DOS_TIME_2000 = 0x0000;
const DOS_DATE_2000 = ((2000 - 1980) << 9) | (1 << 5) | 1; // 2000-01-01
const SPECIAL_UNIX_MODES = new Set([0o120000, 0o010000, 0o020000, 0o060000, 0o140000]);

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let bit = 0; bit < 8; bit += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[i] = c >>> 0;
}

export function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = crcTable[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createDeterministicZip(baseDir, entries, destinationPath) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const relativeEntry of entries) {
    const normalized = relativeEntry.split(path.sep).join("/");
    if (!normalized || normalized.startsWith("/") || normalized.split("/").includes("..")) {
      throw new Error(`Unsafe ZIP entry path: ${relativeEntry}`);
    }
    const absolute = path.join(baseDir, ...normalized.split("/"));
    const stat = lstatSync(absolute);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new Error(`ZIP entry must be a regular file: ${normalized}`);
    }
    const raw = readFileSync(absolute);
    const checksum = crc32(raw);
    const deflated = deflateRawSync(raw, { level: 9 });
    const useDeflate = deflated.length < raw.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? deflated : raw;
    const nameBytes = Buffer.from(normalized, "utf8");
    const unixMode = (stat.mode & 0o111) ? 0o100755 : 0o100644;
    const externalAttrs = (unixMode << 16) >>> 0;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(LOCAL_FILE_HEADER_SIG, 0);
    localHeader.writeUInt16LE(VERSION_NEEDED, 4);
    localHeader.writeUInt16LE(UTF8_FLAG, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(DOS_TIME_2000, 10);
    localHeader.writeUInt16LE(DOS_DATE_2000, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(CENTRAL_DIR_HEADER_SIG, 0);
    centralHeader.writeUInt16LE(VERSION_MADE_BY_UNIX, 4);
    centralHeader.writeUInt16LE(VERSION_NEEDED, 6);
    centralHeader.writeUInt16LE(UTF8_FLAG, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(DOS_TIME_2000, 12);
    centralHeader.writeUInt16LE(DOS_DATE_2000, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(externalAttrs, 38);
    centralHeader.writeUInt32LE(offset, 42);

    localParts.push(localHeader, nameBytes, payload);
    centralParts.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + payload.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(END_OF_CENTRAL_DIR_SIG, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  mkdirSync(path.dirname(destinationPath), { recursive: true });
  writeFileSync(destinationPath, Buffer.concat([...localParts, centralDirectory, eocd]));
}

function findEndOfCentralDirectory(buffer) {
  const minOffset = Math.max(0, buffer.length - 22 - 65535);
  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) !== END_OF_CENTRAL_DIR_SIG) continue;
    const commentLength = buffer.readUInt16LE(offset + 20);
    if (offset + 22 + commentLength === buffer.length) return offset;
  }
  throw new Error("Invalid ZIP archive: End of Central Directory not found");
}

export function readZipArchive(zipPath) {
  const buffer = readFileSync(zipPath);
  if (buffer.length < 22) throw new Error("Invalid ZIP archive: file is too small");
  const eocdOffset = findEndOfCentralDirectory(buffer);
  const diskNumber = buffer.readUInt16LE(eocdOffset + 4);
  const centralDisk = buffer.readUInt16LE(eocdOffset + 6);
  if (diskNumber !== 0 || centralDisk !== 0) {
    throw new Error("Unsupported multi-disk ZIP archive");
  }
  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const centralSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralOffset = buffer.readUInt32LE(eocdOffset + 16);
  if (centralOffset + centralSize > eocdOffset) {
    throw new Error("Invalid ZIP archive: Central Directory exceeds archive bounds");
  }

  const entries = [];
  let cursor = centralOffset;
  for (let i = 0; i < entryCount; i += 1) {
    if (cursor + 46 > centralOffset + centralSize) {
      throw new Error("Invalid ZIP archive: truncated Central Directory entry");
    }
    if (buffer.readUInt32LE(cursor) !== CENTRAL_DIR_HEADER_SIG) {
      throw new Error("Invalid ZIP archive: bad Central Directory signature");
    }
    const versionMadeBy = buffer.readUInt16LE(cursor + 4);
    const flags = buffer.readUInt16LE(cursor + 8);
    if (flags & 0x0001) throw new Error("Unsupported encrypted ZIP entry");
    const method = buffer.readUInt16LE(cursor + 10);
    const expectedCrc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const externalAttrs = buffer.readUInt32LE(cursor + 38);
    const localOffset = buffer.readUInt32LE(cursor + 42);

    const nameEnd = cursor + 46 + nameLength;
    const nextCursor = nameEnd + extraLength + commentLength;
    if (nextCursor > centralOffset + centralSize) {
      throw new Error("Invalid ZIP archive: Central Directory entry out of bounds");
    }
    const name = buffer.subarray(cursor + 46, nameEnd).toString("utf8");
    cursor = nextCursor;

    if (localOffset + 30 > centralOffset || buffer.readUInt32LE(localOffset) !== LOCAL_FILE_HEADER_SIG) {
      throw new Error(`Invalid ZIP archive: bad Local File Header for ${name}`);
    }
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const localName = buffer.subarray(localOffset + 30, localOffset + 30 + localNameLength).toString("utf8");
    if (localName !== name) {
      throw new Error(`Invalid ZIP archive: local/central filename mismatch (${localName} vs ${name})`);
    }
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > centralOffset) {
      throw new Error(`Invalid ZIP archive: entry payload out of bounds for ${name}`);
    }
    const payload = buffer.subarray(dataStart, dataEnd);
    let data;
    if (method === 0) data = Buffer.from(payload);
    else if (method === 8) data = inflateRawSync(payload);
    else throw new Error(`Unsupported ZIP compression method ${method} for ${name}`);

    if (data.length !== uncompressedSize) {
      throw new Error(`ZIP integrity error: size mismatch for ${name}`);
    }
    if (crc32(data) !== expectedCrc) {
      throw new Error(`ZIP integrity error: CRC-32 mismatch for ${name}`);
    }
    const unixFileType = (versionMadeBy >>> 8) === 3 ? ((externalAttrs >>> 16) & 0o170000) : 0;
    const isSpecialOrSymlink = SPECIAL_UNIX_MODES.has(unixFileType);
    entries.push({ name, data, method, crc: expectedCrc, unixFileType, isSpecialOrSymlink });
  }
  return entries;
}

export function listZipEntries(zipPath) {
  return readZipArchive(zipPath).map((entry) => entry.name);
}

export function readZipEntry(zipPath, entryName) {
  const entry = readZipArchive(zipPath).find((item) => item.name === entryName);
  if (!entry) throw new Error(`ZIP entry not found: ${entryName}`);
  return entry.data;
}

export function extractZipArchive(zipPath, destination) {
  const entries = readZipArchive(zipPath);
  const resolvedRoot = path.resolve(destination);
  mkdirSync(resolvedRoot, { recursive: true });
  for (const entry of entries) {
    if (entry.isSpecialOrSymlink) {
      throw new Error(`Refusing to extract symlink or special ZIP entry: ${entry.name}`);
    }
    if (entry.name.endsWith("/")) continue;
    if (!entry.name || entry.name.startsWith("/") || entry.name.includes("\\") || entry.name.split("/").includes("..")) {
      throw new Error(`Unsafe ZIP entry path: ${entry.name}`);
    }
    const target = path.resolve(resolvedRoot, ...entry.name.split("/"));
    if (!target.startsWith(`${resolvedRoot}${path.sep}`)) {
      throw new Error(`ZIP entry escapes destination: ${entry.name}`);
    }
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, entry.data);
  }
  return entries;
}
