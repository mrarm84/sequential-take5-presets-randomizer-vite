// Thin Web MIDI wrapper: port lists, SysEx send, and a request/response helper.

export interface Ports {
  inputs: MIDIInput[];
  outputs: MIDIOutput[];
}

let access: MIDIAccess | null = null;
const listeners = new Set<(msg: Uint8Array) => void>();
let boundInput: MIDIInput | null = null;
let boundOutput: MIDIOutput | null = null;

export async function initMidi(onPortsChange: (p: Ports) => void): Promise<Ports> {
  if (!('requestMIDIAccess' in navigator)) {
    throw new Error('This browser has no Web MIDI. Use Chrome, Edge or Opera.');
  }
  access = await navigator.requestMIDIAccess({ sysex: true });
  const read = (): Ports => ({
    inputs: [...access!.inputs.values()],
    outputs: [...access!.outputs.values()],
  });
  access.onstatechange = () => onPortsChange(read());
  return read();
}

export function bindPorts(inputId: string | null, outputId: string | null) {
  if (!access) return;
  if (boundInput) boundInput.onmidimessage = null;
  boundInput = inputId ? access.inputs.get(inputId) ?? null : null;
  boundOutput = outputId ? access.outputs.get(outputId) ?? null : null;
  if (boundInput) {
    boundInput.onmidimessage = e => {
      if (!e.data) return;
      const d = new Uint8Array(e.data);
      listeners.forEach(l => l(d));
    };
  }
}

export const hasOutput = () => !!boundOutput;
export const hasInput = () => !!boundInput;

export function send(bytes: Uint8Array | number[]) {
  if (!boundOutput) throw new Error('No MIDI output selected');
  boundOutput.send(bytes instanceof Uint8Array ? Array.from(bytes) : bytes);
}

export function onMessage(fn: (msg: Uint8Array) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Send a request and resolve with the first message that `match` accepts. */
export function request<T>(bytes: Uint8Array, match: (msg: Uint8Array) => T | null, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const off = onMessage(msg => {
      const r = match(msg);
      if (r !== null) {
        clearTimeout(timer);
        off();
        resolve(r);
      }
    });
    const timer = setTimeout(() => {
      off();
      reject(new Error('Timed out waiting for the synth'));
    }, timeoutMs);
    try {
      send(bytes);
    } catch (e) {
      clearTimeout(timer);
      off();
      reject(e);
    }
  });
}

export function sendNrpn(channel: number, param: number, value: number) {
  const st = 0xb0 | (channel & 0x0f);
  send([st, 99, (param >> 7) & 0x7f, st, 98, param & 0x7f, st, 6, (value >> 7) & 0x7f, st, 38, value & 0x7f]);
}

export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
