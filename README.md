# Take 5 Lab

Preset librarian, panel editor and randomizer for the **Sequential Take 5**, running in the browser over Web MIDI.

## Run it

```bash
npm install
npm run dev        # opens http://localhost:5173
```

Use **Chrome, Edge or Opera**. Safari and Firefox have no Web MIDI with SysEx. When the browser asks, allow MIDI **with SysEx**.

## Take 5 settings (GLOBALS)

- MIDI Sysex: **On**
- MIDI Sysex Cable: **USB** (or MIDI if you use a DIN interface)
- MIDI Out Select: **USB** or **All**
- For the NRPN audition mode only: MIDI Param Receive **NRPN**

## What it does

- **Devices:** pick the synth and the MIDI in/out ports. Ports named "Take 5" are picked automatically.
- **Library:** *Read bank* or *Read all* (user U1–U16, or the read-only factory banks). Double-click an empty slot to read just that one. You can also import or export `.syx` files.
- **Drag & drop:** drag a preset onto another slot to **copy** it. Hold **Alt/Option** while dropping to **swap**. While dragging, hover a bank number to switch banks. Changed slots get an orange dot.
- **Write:** *Write N changed to synth* asks for confirmation. Before writing, it downloads a `.syx` backup of the slots it will overwrite (on by default). Nothing is sent to program memory before you press Write.
- **Randomize:** set the amount from 1 to 100 %. Knobs are blended toward a random value by that amount. Switches and menus change with that probability. Press **R** or use the 🎲 button. Undo and redo use Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. *Revert* goes back to the stored preset.
- **Click a control** (when "Click on a control: randomizes" is selected) to randomize only that control. Click a **section title** to randomize only that section.
- **Locks:** the 🔒 on each control, or on a section header, keeps it out of randomizing. The defaults lock volume, bend, arp/clock, unison on/voices, envelope routing and mod slots 5–16. Locks are saved in the browser.
- **Live audition:** every edit is sent to the synth's edit buffer as SysEx, so you hear it at once. Use NRPN mode if you prefer, or turn audition off. *Grab synth's current sound* pulls the sound from the front panel into the editor.

## Notes and caveats

- The parameter byte offsets come from community analysis of Sequential's factory banks for OS 2.x, not from an official table. Parameters marked `*` are not confirmed. Test with the backup option on, and write into spare slots first.
- Factory banks are read-only. Drag from Factory into a User slot to copy.
- Run the tests with `npm test`. `SYX=/path/to/bank.syx npm test` also checks that a real bank decodes and re-encodes byte for byte.
