// Sequential Take 5 SysEx codec.
// Header: F0 01 (Sequential/DSI) 35 (Take 5) <command> ...
// Program data is 4102 bytes, sent in "packed MS bit" format: groups of 8 MIDI bytes,
// first byte holds bit 7 of the following 7 bytes (bit i -> byte i).

export const SEQ_ID = 0x01;
export const TAKE5_ID = 0x35;
export const PROGRAM_BYTES = 4102;
export const PACKED_BYTES = 4688; // 586 groups * 8

export const CMD = {
  PROGRAM_DUMP: 0x02,
  EDIT_BUFFER_DUMP: 0x03,
  REQUEST_PROGRAM: 0x05,
  REQUEST_EDIT_BUFFER: 0x06,
} as const;

export const USER_BANKS = 16; // wire banks 0..15
export const FACTORY_BANK_OFFSET = 16; // wire banks 16..31 (read only)
export const PROGRAMS_PER_BANK = 16;

export function pack(data: Uint8Array): Uint8Array {
  const groups = Math.ceil(data.length / 7);
  const out = new Uint8Array(groups * 8);
  for (let g = 0; g < groups; g++) {
    let msb = 0;
    for (let i = 0; i < 7; i++) {
      const idx = g * 7 + i;
      const b = idx < data.length ? data[idx] : 0;
      if (b & 0x80) msb |= 1 << i;
      out[g * 8 + 1 + i] = b & 0x7f;
    }
    out[g * 8] = msb;
  }
  return out;
}

export function unpack(packed: Uint8Array, length = PROGRAM_BYTES): Uint8Array {
  const out = new Uint8Array(length);
  let o = 0;
  for (let g = 0; g * 8 < packed.length && o < length; g++) {
    const msb = packed[g * 8];
    for (let i = 0; i < 7 && o < length; i++) {
      const p = g * 8 + 1 + i;
      if (p >= packed.length) break;
      out[o++] = packed[p] | ((msb >> i) & 1 ? 0x80 : 0);
    }
  }
  return out;
}

export const requestProgram = (bank: number, program: number) =>
  new Uint8Array([0xf0, SEQ_ID, TAKE5_ID, CMD.REQUEST_PROGRAM, bank & 0x7f, program & 0x7f, 0xf7]);

export const requestEditBuffer = () => new Uint8Array([0xf0, SEQ_ID, TAKE5_ID, CMD.REQUEST_EDIT_BUFFER, 0xf7]);

export const identityRequest = () => new Uint8Array([0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]);

export function programDump(bank: number, program: number, data: Uint8Array): Uint8Array {
  const p = pack(data);
  const out = new Uint8Array(6 + p.length + 1);
  out.set([0xf0, SEQ_ID, TAKE5_ID, CMD.PROGRAM_DUMP, bank & 0x7f, program & 0x7f]);
  out.set(p, 6);
  out[out.length - 1] = 0xf7;
  return out;
}

export function editBufferDump(data: Uint8Array): Uint8Array {
  const p = pack(data);
  const out = new Uint8Array(4 + p.length + 1);
  out.set([0xf0, SEQ_ID, TAKE5_ID, CMD.EDIT_BUFFER_DUMP]);
  out.set(p, 4);
  out[out.length - 1] = 0xf7;
  return out;
}

export type ParsedDump =
  | { kind: 'program'; bank: number; program: number; data: Uint8Array }
  | { kind: 'edit'; data: Uint8Array };

export function parseDump(msg: Uint8Array): ParsedDump | null {
  if (msg.length < 8 || msg[0] !== 0xf0 || msg[1] !== SEQ_ID || msg[2] !== TAKE5_ID) return null;
  const end = msg[msg.length - 1] === 0xf7 ? msg.length - 1 : msg.length;
  if (msg[3] === CMD.PROGRAM_DUMP) {
    return { kind: 'program', bank: msg[4], program: msg[5], data: unpack(msg.subarray(6, end)) };
  }
  if (msg[3] === CMD.EDIT_BUFFER_DUMP) {
    return { kind: 'edit', data: unpack(msg.subarray(4, end)) };
  }
  return null;
}

/** Split a .syx file into F0..F7 messages. */
export function splitSysex(bytes: Uint8Array): Uint8Array[] {
  const out: Uint8Array[] = [];
  let start = -1;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0xf0) start = i;
    else if (bytes[i] === 0xf7 && start >= 0) {
      out.push(bytes.slice(start, i + 1));
      start = -1;
    }
  }
  return out;
}

export const NAME_OFFSET = 195;
export const NAME_LENGTH = 20;

export function getName(data: Uint8Array): string {
  let s = '';
  for (let i = 0; i < NAME_LENGTH; i++) {
    const c = data[NAME_OFFSET + i];
    s += c >= 32 && c < 127 ? String.fromCharCode(c) : ' ';
  }
  return s.trimEnd();
}

export function setName(data: Uint8Array, name: string) {
  const clean = name.replace(/[^\x20-\x7e]/g, '?').slice(0, NAME_LENGTH).padEnd(NAME_LENGTH, ' ');
  for (let i = 0; i < NAME_LENGTH; i++) data[NAME_OFFSET + i] = clean.charCodeAt(i);
}

export const slotLabel = (bank: number, program: number) => {
  const factory = bank >= FACTORY_BANK_OFFSET;
  const b = (bank % 16) + 1;
  return `${factory ? 'F' : 'U'}${b}-${String(program + 1).padStart(2, '0')}`;
};
