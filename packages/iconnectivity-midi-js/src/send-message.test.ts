import { describe, expect, it } from "vitest";
import * as fixtures from "./__fixtures__/playaudio2d";
import { Connectable } from "./connection";
import { ArgValId } from "./data-blocks/arg-val";
import { ParmList } from "./data-blocks/parm-list";
import { DataClassType } from "./data-classes";
import { MessageClass } from "./messages";
import { ErrorCode } from "./messages/ack";
import { getParmVal } from "./messages/get-parm-val";
import { parseMessage } from "./messages/parse-message";
import { Ping } from "./messages/ping";
import { RetParmVal } from "./messages/ret-parm-val";
import { AckError, getResponseBody, sendMessage } from "./send-message";
import { Data } from "./util/data";
import { buildMessage, parseFrame } from "./util/message";

/** A fake device that answers every message with the given response. */
const mockDevice = (response: Data): Connectable & { sent: Data[] } => {
  const sent: Data[] = [];
  return {
    sent,
    send: (m) => sent.push(m),
    onMessage: () => () => undefined,
    sendMessage: async (message) => {
      sent.push(message);
      return response;
    },
  };
};

const parseReply = (fixture: Data) =>
  RetParmVal.fromData(getResponseBody(fixture));

describe("Parsing real device responses", () => {
  it("parses the frame of a response", () => {
    const frame = parseFrame(fixtures.DC_09_BLOCKS_2_ARGS_1);
    expect(frame.productId).toBe(0x13);
    expect(frame.serialNumberValue).toBe(1);
    expect(frame.content[0]).toBe(MessageClass.RetParmVal);
    expect(frame.content[1]).toBe(DataClassType.AudioPortInfo);
  });

  it.each(Object.entries(fixtures))(
    "parses %s and round-trips its content",
    (_, fixture) => {
      const content = getResponseBody(fixture);
      const message = parseMessage(content);
      expect(message).toBeInstanceOf(RetParmVal);
      expect((message as RetParmVal<any>).dataClass).toBe(content[1]);
      expect((message as RetParmVal<any>).toData()).toEqual(content);
    }
  );

  it("parses a response without an ArgVal block", () => {
    const res = parseReply(fixtures.DC_03_BLOCKS_1_NO_ARGVAL);
    expect(res.dataClass).toBe(DataClassType.DeviceFeature);
    expect(res.argVal).toBeNull();
    expect(res.getValue(0x04)).toEqual([0x01]); // SceneNumber
  });

  it("parses a response with an empty ArgVal block", () => {
    const res = parseReply(fixtures.DC_08_BLOCKS_2_EMPTY_ARGVAL);
    expect(res.dataClass).toBe(DataClassType.AudioInfo);
    expect(res.argVal?.values).toEqual([]);
    expect(res.getValue(0x43)).toEqual([0x00]); // AudioGlobalMute
  });

  it("parses a response with a single argument", () => {
    const res = parseReply(fixtures.DC_09_BLOCKS_2_ARGS_1);
    expect(res.dataClass).toBe(DataClassType.AudioPortInfo);
    expect(res.argVal?.get(ArgValId.AudioPortID)).toBe(5);
    expect(res.getValue(0x01)).toEqual([0x03]); // PortType: mixer
    expect(res.getValue(0x09)).toEqual([0, 0, 0, 0]); // PortMeterSRC
  });

  it("parses responses with two and three arguments", () => {
    const two = parseReply(fixtures.DC_0A_BLOCKS_2_ARGS_2);
    expect(two.dataClass).toBe(DataClassType.AudioChannelInfo);
    expect(two.argVal?.get(ArgValId.AudioPortID)).toBe(3);
    expect(two.argVal?.get(ArgValId.AudioChannelNumberSRC)).toBe(1);

    const three = parseReply(fixtures.DC_0A_BLOCKS_2_ARGS_3);
    expect(three.argVal?.values.length).toBe(3);
    expect(three.argVal?.get(ArgValId.AudioPortID)).toBe(5);
    expect(three.argVal?.get(ArgValId.AudioMixerSnapshotID)).toBe(1);
  });

  it("groups parameter values with their arguments", () => {
    const res = parseReply(fixtures.DC_0A_BLOCKS_14_ARGS_2);
    expect(res.groups.length).toBe(7);
    for (const group of res.groups) {
      expect(group.argVal?.get(ArgValId.AudioPortID)).toBe(3);
      expect(group.block.values.length).toBe(1);
    }
    const channels = res.groups.map((g) =>
      g.argVal?.get(ArgValId.AudioChannelNumberDST)
    );
    expect(new Set(channels).size).toBe(7);
  });
});

describe("sendMessage", () => {
  it("returns the parsed response of getParmVal", async () => {
    const device = mockDevice(fixtures.DC_09_BLOCKS_2_ARGS_1);
    const res = await getParmVal({
      device,
      dataType: DataClassType.AudioPortInfo,
      parmList: new ParmList([0x01, 0x09]),
    });
    expect(res.getValue(0x09)).toEqual([0, 0, 0, 0]);

    // The request uses a 28-bit transaction ID and a valid checksum
    const request = parseFrame(device.sent[0]);
    expect(request.content[0]).toBe(MessageClass.GetParmVal);
    expect(request.transactionId).toBeGreaterThan(0);
  });

  it("throws an AckError if the device responds with an error", async () => {
    const ack = buildMessage([
      ...[0x00, 0x13, 0x00, 0x00, 0x00, 0x00, 0x01], // device ID
      ...[0x00, 0x00, 0x00, 0x00], // session ID
      ...[0x00, 0x00, 0x00, 0x01], // transaction ID
      ...[0x00, 0x05], // message length
      ...[0x40, 0x00, 0x03, 0x02, ErrorCode.ParameterIdInvalid],
    ]);

    const promise = sendMessage({
      device: mockDevice(ack),
      message: new Ping(),
    });
    await expect(promise).rejects.toThrow(AckError);
    await expect(promise).rejects.toThrow(/ParameterIdInvalid/);
  });

  it("sends Ping messages without content", async () => {
    const pong = buildMessage([
      ...[0x00, 0x13, 0x00, 0x00, 0x00, 0x00, 0x01],
      ...[0x00, 0x00, 0x00, 0x00],
      ...[0x00, 0x00, 0x00, 0x01],
      ...[0x00, 0x00],
    ]);
    const device = mockDevice(pong);
    await sendMessage({ device, message: new Ping() });
    expect(parseFrame(device.sent[0]).content).toEqual([]);
    expect(parseMessage(getResponseBody(pong))).toBeInstanceOf(Ping);
  });

  it("rejects messages that are larger than the device accepts", async () => {
    const device = { ...mockDevice([]), maxMessageSize: 10 };
    await expect(sendMessage({ device, message: new Ping() })).rejects.toThrow(
      /only accepts/
    );
  });
});

describe("parseFrame", () => {
  it("rejects invalid messages", () => {
    const valid = fixtures.DC_03_BLOCKS_1_NO_ARGVAL;
    expect(() => parseFrame(valid.slice(0, -3))).toThrow();

    const badChecksum = [...valid];
    badChecksum[badChecksum.length - 2] ^= 0x01;
    expect(() => parseFrame(badChecksum)).toThrow(/checksum/);

    expect(() => parseFrame([0xf0, 0x00, 0x20, 0x29])).toThrow(/header/);
  });
});
