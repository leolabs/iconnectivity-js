# Changelog

## 2.0.0

This release implements the complete
[Common System Exclusive Commands TNG](https://www.iconnectivity.com/user-guides#sysex-tng)
reference (revision 5, 2026-11-20). Names now match the reference exactly, which
required some breaking changes.

### Fixes

- Fixed parsing of device responses. `getResponseBody` returned the content one
  byte too early, which made `RetParmVal` report the wrong data class, drop
  ArgVal blocks and loop forever on responses with two or more arguments (for
  example every `AudioChannelInfo` read).
- Parsers no longer loop forever on blocks with a size of 0.
- `getMeterValues` now converts meter values to dB using `log10` (it used the
  natural logarithm before, so all dB values were off by a factor of ~2.3).
- Fixed the `BulkHdr` data block type (`0x70`, was `0x07`).
- Session and transaction IDs now use the full 28 bits, and responses are
  matched by both session ID and transaction ID.

### New

- PlayAUDIO2D support.
- All parameters of all data classes, including keyboard reports, control
  buttons, audio global mute, AOIP, Ethernet switch ports and channel links.
- Enums for all value sets and bit flags.
- Encoders and decoders for all parameter blocks and structures (audio controls,
  channel type details, system events, AMP operators, MIDI-Gobs, filters,
  program selectors, automation controls, IP and MAC addresses, …).
- Data conversions: 16x3, 28x4, 32x5, BAx2 (incl. bitmaps), 8.8 and 16.12 fixed
  point, IPv4 addresses and MIDI channel masks.
- `fromData` for every message class, a `parseMessage` dispatcher and Ping
  messages.
- All commands, including the new DeviceOperation command, with typed builders
  and helper functions (`executeCommands`, `rebootDevice`, `sendPanic`, …).
- `subscribeNotifications` for automatic parameter updates.
- `backup` and `restore` for bulk data transfers.
- Discovery now sends `HstInSizeMax` and parses the DevSesnVal response. The
  device's `DevInSizeMax` is respected when sending messages.
- All modules (messages, data blocks, parameter blocks) are exported from the
  package root.
- A hardware test suite (`yarn test:hardware`) that runs against a connected
  device, see the README.

### Device Behaviour

Testing with a PlayAUDIO1U (firmware 1.5.0) showed some differences to the
reference:

- `backup` doesn't use handshaking by default. In handshake mode, the device
  stops sending after the first ChapterStart packet.
- The firmware version in BulkStart packets uses the version bytes of
  `DeviceInfo:FirmwareVersion`, not the 28x4 format the reference describes.
  `BulkStartData.firmwareVersion` is a `FirmwareVersion` object.
- Backup sequence numbers aren't consecutive (1, 2, 145, …).
- Unknown and unimplemented parameters return an empty ParmVal block instead of
  a ParameterIdInvalid Ack.
- The device defines an undocumented parameter, DeviceInfo `0x46` (WNGT, 1
  byte).
- The RetParmDef response for MIDIPortInfo can't be received: the device puts 67
  definitions into a single data block of 137 bytes, and its size byte (`0x89`)
  isn't a valid SysEx data byte.

### Breaking Changes

| Before                                                                                                                                                                                                                                                                               | After                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DataClassType.MidiInfo` / `MidiPortInfo` / `MidiFeature`                                                                                                                                                                                                                            | `MIDIInfo` / `MIDIPortInfo` / `MIDIFeature`                                                                                                                                                                                                                             |
| `ArgValId.AreaId`, `SceneId`, `HwPortType`, `HwPortId`, `MidiPortId`, `MidiChannel`, `MidiAmpId`, `UsbHMidiId`, `PresetId`, `MidiCcProcessorId`, `MidiMonitorEventId`, `MidiGobId`, `AudioPortId`, `AudioChannelNumberDst`, `AudioChannelNumberSrc`, `AudioMixerSnapshotId`, `ACAId` | `AreaID`, `SceneID`, `HWPortType`, `HWPortID`, `MIDIPortID`, `MIDIChannel`, `AMPID`, `USBHMIDIID`, `PresetID`, `MIDICCProcessorID`, `MIDIMonitorEventID`, `MIDIGobID`, `AudioPortID`, `AudioChannelNumberDST`, `AudioChannelNumberSRC`, `AudioMixerSnapshotID`, `ACAID` |
| `Command.SaveLoad`, `Command.MidiOperation`                                                                                                                                                                                                                                          | `Command.SaveLoadInit`, `Command.MIDIOperation`                                                                                                                                                                                                                         |
| `HardwareInfo.EthIPMode`                                                                                                                                                                                                                                                             | `HardwareInfo.EthConfigFlags` (now a bit field, see `EthConfigFlags`)                                                                                                                                                                                                   |
| `HardwareInfo.USBDAudioEnable`                                                                                                                                                                                                                                                       | `HardwareInfo.USBDEnableAudio`                                                                                                                                                                                                                                          |
| `MIDIInfo.AutomationContrPortSupportFlags`                                                                                                                                                                                                                                           | `MIDIInfo.AutomationControlPortSupportFlags`                                                                                                                                                                                                                            |
| `MIDIFeature.AMPAlgUserData`                                                                                                                                                                                                                                                         | Removed (removed from the protocol)                                                                                                                                                                                                                                     |
| `AudioClockType.USB`                                                                                                                                                                                                                                                                 | `AudioClockType.USBDevice`                                                                                                                                                                                                                                              |
| `AudioMidiState`                                                                                                                                                                                                                                                                     | `USBPortStatus`                                                                                                                                                                                                                                                         |
| `DataBlockType.BulkHdr = 0x07`                                                                                                                                                                                                                                                       | `DataBlockType.BulkHdr = 0x70`                                                                                                                                                                                                                                          |
| `new GetParmVal(dataClass, argVal, parmLists)`                                                                                                                                                                                                                                       | `new GetParmVal(dataClass, [argVal, ...parmLists])` (same for `SetParmVal`, `RetParmVal` and `NotParmVal`)                                                                                                                                                              |
| `RetParmVal.argVal` / `parmVals` fields                                                                                                                                                                                                                                              | Getters; use `blocks`, `groups` or `getValue(id)`                                                                                                                                                                                                                       |
| `HstSesnVal(dataBlocks)`                                                                                                                                                                                                                                                             | `HstSesnVal(parmVals)`                                                                                                                                                                                                                                                  |
| `BulkTransfer(dataBlocks)`                                                                                                                                                                                                                                                           | `BulkTransfer(header, payload, payloadBlockCount)`                                                                                                                                                                                                                      |
| `*.fromData(content)`                                                                                                                                                                                                                                                                | All message parsers expect the message content starting with the message class (as returned by `getResponseBody`)                                                                                                                                                       |
| `getResponseBody`                                                                                                                                                                                                                                                                    | Returns the content starting with the message class (was one byte early)                                                                                                                                                                                                |
| `Ack.fromData`                                                                                                                                                                                                                                                                       | Expects the content starting with the message class                                                                                                                                                                                                                     |
| `parseBlocksFromData(data, cb)`                                                                                                                                                                                                                                                      | Expects the data to start with the number of blocks                                                                                                                                                                                                                     |
| `cmd-def.ts`: `parameterValueToBytes` / `bytesToParameterValue`                                                                                                                                                                                                                      | `commandDefinitionToBytes` / `bytesToCommandDefinition`                                                                                                                                                                                                                 |
| `BodyParameters.sessionId` (4 bytes)                                                                                                                                                                                                                                                 | 28-bit number                                                                                                                                                                                                                                                           |
| `Connectable`                                                                                                                                                                                                                                                                        | Requires `send` and `onMessage` in addition to `sendMessage`                                                                                                                                                                                                            |
| `discoverDevice` returns `{ productId, serial }`                                                                                                                                                                                                                                     | Also returns `devInSizeMax`, `devOutSizeMax`, `opMode` and `midiPortInfo`                                                                                                                                                                                               |
| `getMeterValues` returns `{ portId, outputs }`                                                                                                                                                                                                                                       | Returns `{ portId, direction, channels }` and accepts `direction` and `channel`                                                                                                                                                                                         |
| Unknown data block types throw in `parseDataBlock`                                                                                                                                                                                                                                   | Returned as `RawDataBlock`                                                                                                                                                                                                                                              |
