import { describe, expect, it } from "vitest";
import * as fixtures from "../__fixtures__/playaudio2d";
import { AudioChannelInfo } from "../data-classes";
import { RetParmVal } from "../messages/ret-parm-val";
import { getResponseBody } from "../send-message";
import {
  AudioControlID,
  decodeAudioChannelTypeDetail,
  decodeAudioControlValues,
  decodeMeterValues,
  decodePortChannelCountSupport,
  encodeAudioChannelTypeDetail,
  encodeAudioControlValues,
} from "./audio";
import {
  KeyboardModifier,
  SystemEventAction,
  SystemEventLoadMode,
  decodeControlButtonColours,
  decodeControlButtonConfig,
  decodeKeyboardReportGroup,
  decodeSystemEvent,
  encodeControlButtonColours,
  encodeControlButtonConfig,
  encodeKeyboardReportGroup,
  encodeSystemEvent,
} from "./device-feature";
import {
  MIDIGobBlockType,
  decodeGobData,
  decodeMIDIGobData,
  encodeGobData,
  encodeMIDIGobData,
} from "./midi-gob";
import { decodeCCProcessor, encodeCCProcessor } from "./midi";
import {
  decodeFirmwareVersion,
  decodeIPConfig,
  decodeMACAddress,
  encodeIPConfig,
  encodeMACAddress,
  formatFirmwareVersion,
} from "./structures";
import { decodeSubIdBlock, field } from "./sub-id-block";

describe("sub-ID blocks", () => {
  it("throws on unknown sub-IDs and incomplete values", () => {
    const schema = { a: field.byte(0x01), b: field.u14(0x02) };
    expect(decodeSubIdBlock(schema, [0x01, 0x05, 0x02, 0x01, 0x00])).toEqual({
      a: 5,
      b: 128,
    });
    expect(() => decodeSubIdBlock(schema, [0x03, 0x00])).toThrow(
      /Unknown sub-ID/
    );
    expect(() => decodeSubIdBlock(schema, [0x02, 0x01])).toThrow(
      /needs 2 bytes/
    );
  });
});

describe("audio control values", () => {
  it("decodes the control values of a real PlayAUDIO2D channel", () => {
    const res = RetParmVal.fromData(
      getResponseBody(fixtures.DC_0A_BLOCKS_14_ARGS_2)
    );
    const data = res.groups[0].block.get(
      AudioChannelInfo.ChannelControlValueDST
    );
    expect(decodeAudioControlValues(data ?? [])).toEqual({
      mute: false,
      stereoLink: true,
      dimEnable: false,
      volume: -Infinity,
      dimLevel: -20,
      pan: 0,
    });
  });

  it("encodes single controls", () => {
    expect(encodeAudioControlValues({ mute: true })).toEqual([0x01, 0x01]);
    expect(encodeAudioControlValues({ volume: -2.5, pan: -1 })).toEqual([
      ...[0x10, 0x03, 0x7b, 0x00],
      ...[0x13, 0x03, 0x7f, 0x7f],
    ]);
    const all = {
      mute: true,
      pad: false,
      soloVolume: 0,
      frequency: 1000,
    };
    expect(decodeAudioControlValues(encodeAudioControlValues(all))).toEqual(
      all
    );
  });

  it("round-trips an audio channel type detail", () => {
    const detail = {
      flags: 0x01,
      mute: { editable: true, stereoLink: true },
      pad: {
        editable: false,
        stereoLink: false,
        line: true,
        mic: false,
        pad: -10,
      },
      volume: {
        editable: true,
        stereoLink: true,
        supportsMute: true,
        min: -80,
        max: 0,
        resolution: 0.5,
      },
      pan: { editable: true, stereoLink: false, max: 127 },
      frequency: {
        editable: true,
        stereoLink: false,
        min: 20,
        max: 20000,
        resolution: 0.25,
      },
    };
    const encoded = encodeAudioChannelTypeDetail(detail);
    expect(encoded[0]).toBe(0x00);
    expect(encoded.length).toBe(2 + 2 + 5 + 11 + 5 + 14);
    expect(decodeAudioChannelTypeDetail(encoded)).toEqual(detail);
    expect(AudioControlID.Frequency).toBe(0x14);
  });

  it("decodes meter values", () => {
    expect(decodeMeterValues([0x40, 0x00, 0x4c, 0x08, 0x00, 0x00])).toEqual([
      { channel: 1, valueRaw: 0x2000, valueDb: 0 },
      { channel: 2, valueRaw: 9736, valueDb: 20 * Math.log10(9736 / 8192) },
      { channel: 3, valueRaw: 0, valueDb: -Infinity },
    ]);
  });

  it("decodes the PortChannelCountSupport example", () => {
    expect(
      decodePortChannelCountSupport([1, 20, 0x00, 100, 2, 18, 2, 18, 10, 10])
    ).toEqual([
      {
        configId: 1,
        sumMax: 20,
        productMax: 100,
        dst: { min: 2, max: 18, default: 10 },
        src: { min: 2, max: 18, default: 10 },
      },
    ]);
  });
});

describe("keyboard reports", () => {
  // Reports #1 and #3 of the KRGData example in the reference
  const KRG = [
    ...[0x11, 0x03, 0x12, 0x01, 0x13, 0x02, 0x00, 0x14],
    ...[0x04, 0x00, 0x05, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
    ...[0x31, 0x01, 0x32, 0x03, 0x33, 0x01, 0x04, 0x34],
    ...[0x0a, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  ];

  it("decodes and encodes the reference example", () => {
    const reports = decodeKeyboardReportGroup(KRG);
    expect(reports[0]).toEqual({
      portRoute: 0x03,
      flags: 0x01,
      modifiers: { left: KeyboardModifier.Shift, right: 0 },
      keycodes: [0x04, 0x05, 0, 0, 0, 0],
    });
    expect(reports[1]).toEqual({});
    expect(reports[2].modifiers).toEqual({
      left: KeyboardModifier.Control,
      right: KeyboardModifier.Alt,
    });
    expect(reports[2].keycodes?.[0]).toBe(0x2a);
    expect(encodeKeyboardReportGroup(reports)).toEqual(KRG);
  });
});

describe("system events and control buttons", () => {
  it("round-trips a system event", () => {
    const event = {
      controlPort2: SystemEventAction.Toggle,
      failoverArm: SystemEventAction.SetActive,
      presetLoad: { mode: SystemEventLoadMode.Load as const, value: 3 },
      sceneChange: {
        mode: SystemEventLoadMode.Increment as const,
        min: 1,
        max: 2,
        wraparound: true,
      },
      panic: true,
      aca1: { action: SystemEventAction.Toggle, acaId: 4 },
      audioGlobalMute: SystemEventAction.SetInactive,
    };
    const encoded = encodeSystemEvent(event);
    expect(encoded.slice(0, 4)).toEqual([0x02, 0x03, 0x05, 0x01]);
    expect(decodeSystemEvent(encoded)).toEqual(event);
  });

  it("round-trips control button configs and colours", () => {
    const config = decodeControlButtonConfig(0b110101);
    expect(config).toEqual({
      enabled: true,
      doubleClick: false,
      doubleClickExclusive: true,
      momentary: false,
      presetState: 3,
    });
    expect(encodeControlButtonConfig(config)).toEqual([0b110101]);

    const colours = [0x01, 0x00, 0x32, 0x1f, 0x07, 0x00];
    expect(
      encodeControlButtonColours(decodeControlButtonColours(colours))
    ).toEqual(colours);
    expect(decodeControlButtonColours(colours)[1]).toEqual({
      main: 0x02,
      alt: 0x03,
      flashing: true,
      frequency: 3,
      dutyCycle: 3,
    });
  });
});

describe("MIDI blocks", () => {
  it("round-trips a CC processor", () => {
    const value = { mode: 1, channels: [1, 16], ccId1: 7, ccId2: 10 };
    const encoded = encodeCCProcessor(value);
    expect(encoded).toEqual([
      0x01, 0x01, 0x02, 0x02, 0x00, 0x01, 0x03, 0x07, 0x04, 0x0a,
    ]);
    expect(decodeCCProcessor(encoded)).toEqual(value);
  });

  it("decodes the MIDI-Gob example from the reference", () => {
    const raw = [
      ...[0x01, 0x46, 0x3c, 0x08],
      ...[0x02, 0xf0, 0x03],
      ...[0x03, 0x06, 0xb0, 0x01, 0x00, 0xb0, 0x07, 0x00],
      ...[0x03, 0x03, 0xb7, 0x01, 0x40],
    ];
    const blocks = decodeMIDIGobData(raw, 20);
    expect(blocks).toEqual([
      {
        type: MIDIGobBlockType.MIDIRoute,
        ports: [2, 3, 7, 11, 12, 13, 14, 20],
      },
      { type: MIDIGobBlockType.MIDIChannel, channels: [1, 2, 13, 14, 15, 16] },
      {
        type: MIDIGobBlockType.MIDIData,
        messages: [0xb0, 0x01, 0x00, 0xb0, 0x07, 0x00],
      },
      { type: MIDIGobBlockType.MIDIData, messages: [0xb7, 0x01, 0x40] },
    ]);
    expect(encodeMIDIGobData(blocks, 20)).toEqual(raw);

    const gobData = encodeGobData(raw, 32);
    expect(gobData.length).toBe(64);
    expect(decodeGobData(gobData, raw.length)).toEqual(raw);
  });
});

describe("structures", () => {
  it("decodes the MAC address example", () => {
    const mac = [
      0x06, 0x05, 0x04, 0x03, 0x02, 0x01, 0x02, 0x04, 0x0a, 0x07, 0x0c, 0x0a,
    ];
    expect(decodeMACAddress(mac)).toBe("AC:7A:42:12:34:56");
    expect(encodeMACAddress("AC:7A:42:12:34:56")).toEqual(mac);
  });

  it("decodes the EthCurrentIP example", () => {
    const ip = [
      ...[0x0a, 0x4f, 0x78, 0x00, 0x08],
      ...[0x0f, 0x7f, 0x7c, 0x00, 0x00],
      ...[0x0a, 0x4f, 0x78, 0x00, 0x01],
    ];
    const config = decodeIPConfig(ip);
    expect(config).toEqual({
      address: "169.254.0.8",
      subnetMask: "255.255.0.0",
      gateway: "169.254.0.1",
    });
    expect(encodeIPConfig(config)).toEqual(ip);
  });

  it("formats firmware versions", () => {
    expect(formatFirmwareVersion(decodeFirmwareVersion([1, 2, 3, 0]))).toBe(
      "1.2.3"
    );
    expect(formatFirmwareVersion(decodeFirmwareVersion([2, 0, 11, 4]))).toBe(
      "2.0.11b4"
    );
  });
});
