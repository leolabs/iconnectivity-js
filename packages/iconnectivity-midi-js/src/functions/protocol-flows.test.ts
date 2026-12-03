/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { describe, expect, it, test, vi } from "vitest";
import { Connectable, MessageListener } from "../connection";
import { NotificationClass } from "../commands";
import { ArgVal, ArgValId } from "../data-blocks/arg-val";
import { BulkAckCode, BulkHdr, BulkPacketType } from "../data-blocks/bulk-hdr";
import { CmdVal } from "../data-blocks/cmd-val";
import { ParmVal } from "../data-blocks/parm-val";
import { AudioInfo, DataClassType } from "../data-classes";
import { MessageClass } from "../messages";
import { Ack, ErrorCode } from "../messages/ack";
import { BulkTransfer } from "../messages/bulk-transfer";
import { NotParmVal } from "../messages/not-parm-val";
import { SetCmdVal } from "../messages/set-cmd-val";
import { Data, toArray } from "../util/data";
import {
  buildBody,
  buildMessage,
  MessageFrame,
  parseFrame,
} from "../util/message";
import { OutgoingMessage } from "../messages";
import { backup, restore } from "./bulk-transfer";
import { subscribeNotifications } from "./notifications";

const SERIAL = [0, 0, 0, 0, 1];

/** Builds a message from the device to the host. */
const fromDevice = (
  request: MessageFrame,
  message: OutgoingMessage,
  transactionId = request.transactionId
) =>
  buildMessage(
    buildBody({
      message,
      productId: 0x13,
      serialNumber: SERIAL,
      sessionId: request.sessionId,
      transactionId,
    })
  );

const ack = (request: MessageFrame) =>
  fromDevice(
    request,
    new Ack(request.content[0], request.content[1], ErrorCode.NoError)
  );

/**
 * A simulated device. `respond` returns the response to a message sent with
 * `sendMessage`, `onSend` is called for messages sent without a response.
 */
class FakeDevice implements Connectable {
  serialNumber = SERIAL;
  listeners: MessageListener[] = [];
  received: MessageFrame[] = [];

  constructor(
    private respond: (frame: MessageFrame) => Data,
    private onSend: (frame: MessageFrame) => void = () => undefined
  ) {}

  emit(message: Data) {
    const frame = parseFrame(message);
    this.listeners.forEach((l) => l(message, frame));
  }

  onMessage = (listener: MessageListener) => {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  };

  send = (message: Data) => {
    const frame = parseFrame(message);
    this.received.push(frame);
    this.onSend(frame);
  };

  sendMessage = async (message: Data) => {
    const frame = parseFrame(message);
    this.received.push(frame);
    return this.respond(frame);
  };
}

describe("subscribeNotifications", () => {
  it("registers, receives notifications, keeps alive and unregisters", async () => {
    vi.useFakeTimers();
    let register: MessageFrame | undefined;

    const device = new FakeDevice((frame) => {
      if (frame.content[0] === MessageClass.SetCmdVal && !register) {
        register = frame;
      }
      return frame.content.length === 0
        ? fromDevice(frame, { type: null, toData: () => [] } as any)
        : ack(frame);
    });

    const notifications: NotParmVal<any>[] = [];
    const subscription = await subscribeNotifications({
      device,
      classes: [NotificationClass.NotifyAudioControl],
      keepAliveInterval: 1000,
      onNotification: (n) => notifications.push(n),
    });

    const command = SetCmdVal.fromData(register!.content).cmdVals[0].values[0];
    expect(command.args).toEqual([NotificationClass.NotifyAudioControl]);

    // The device sends a notification with the transaction ID of the Register command
    device.emit(
      fromDevice(
        register!,
        new NotParmVal(DataClassType.AudioInfo, [
          new ArgVal([{ id: ArgValId.AreaID, value: 0 }]),
          new ParmVal([{ id: AudioInfo.AudioGlobalMute, data: [1] }]),
        ])
      )
    );
    // Messages with other transaction IDs are ignored
    device.emit(
      fromDevice(
        register!,
        new NotParmVal(DataClassType.AudioInfo, [
          new ParmVal([{ id: AudioInfo.AudioGlobalMute, data: [0] }]),
        ]),
        register!.transactionId + 1
      )
    );

    expect(notifications.length).toBe(1);
    expect(notifications[0].getValue(AudioInfo.AudioGlobalMute)).toEqual([1]);

    // Keep-alive pings
    await vi.advanceTimersByTimeAsync(2100);
    const pings = device.received.filter((f) => f.content.length === 0);
    expect(pings.length).toBe(2);

    await subscription.unsubscribe();
    const last = device.received[device.received.length - 1];
    const unregister = SetCmdVal.fromData(last.content).cmdVals[0].values[0];
    expect(unregister.value).toBe(0x02);
    expect(device.listeners.length).toBe(0);
    vi.useRealTimers();
  });
});

const bulk = (
  type: BulkPacketType,
  sequenceNumber: number,
  payload: number[] = []
) => {
  const packet =
    type === BulkPacketType.BulkStart
      ? {
          type,
          productId: 0x13,
          serialNumber: SERIAL,
          firmwareVersion: { major: 1, minor: 5, revision: 0, beta: 0 },
          chapterCount: 1,
        }
      : type === BulkPacketType.ChapterStart
      ? { type, chapter: 1, preset: 0 }
      : ({ type } as any);
  return new BulkTransfer(
    new BulkHdr(packet, sequenceNumber),
    payload,
    payload.length ? 1 : 0
  );
};

const BACKUP_SEQUENCE = [
  bulk(BulkPacketType.BulkStart, 1),
  bulk(BulkPacketType.ChapterStart, 2),
  bulk(BulkPacketType.PageData, 3, [0x05, 0x71, 0x01, 0x02, 0x03]),
  bulk(BulkPacketType.ChapterEnd, 4),
  bulk(BulkPacketType.BulkEnd, 5),
];

describe("backup", () => {
  it("collects all messages and acknowledges every one of them", async () => {
    let request: MessageFrame | undefined;
    const acks: number[] = [];

    const device: FakeDevice = new FakeDevice(
      (frame) => {
        request = frame;
        // The device starts the backup after acknowledging the BulkRequest
        setTimeout(() => device.emit(fromDevice(frame, BACKUP_SEQUENCE[0])));
        return ack(frame);
      },
      (frame) => {
        const hdr = BulkTransfer.fromData(frame.content).header;
        expect(hdr.packet).toEqual({
          type: BulkPacketType.BulkAck,
          errorCode: BulkAckCode.OK,
        });
        expect(frame.transactionId).toBe(request?.transactionId);
        acks.push(hdr.sequenceNumber);
        const next = BACKUP_SEQUENCE[hdr.sequenceNumber];
        if (next) device.emit(fromDevice(request!, next));
      }
    );

    const messages = await backup({ device, handshake: true });

    expect(messages.length).toBe(5);
    expect(acks).toEqual([1, 2, 3, 4, 5]);
    expect(
      messages.map(
        (m) =>
          BulkTransfer.fromData(parseFrame(m).content).header.sequenceNumber
      )
    ).toEqual([1, 2, 3, 4, 5]);
    expect(toArray(parseFrame(messages[2]).content)).toEqual(
      BACKUP_SEQUENCE[2].toData()
    );
    expect(device.listeners.length).toBe(0);
  });
});

describe("backup without handshake", () => {
  it("collects all messages without sending BulkAcks (default)", async () => {
    const sent: MessageFrame[] = [];
    const device: FakeDevice = new FakeDevice(
      (frame) => {
        // The device streams the whole backup after acknowledging the request
        setTimeout(() =>
          BACKUP_SEQUENCE.forEach((m) => device.emit(fromDevice(frame, m)))
        );
        return ack(frame);
      },
      (frame) => sent.push(frame)
    );

    const messages = await backup({ device });
    expect(messages.length).toBe(5);
    expect(sent).toEqual([]);
  });
});

describe("restore", () => {
  it("sends all messages and resends them when requested", async () => {
    const sent: number[] = [];
    let resent = false;

    const device = new FakeDevice((frame) => {
      const hdr = BulkTransfer.fromData(frame.content).header;
      sent.push(hdr.sequenceNumber);
      const code =
        hdr.sequenceNumber === 3 && !resent
          ? BulkAckCode.Resend
          : BulkAckCode.OK;
      if (code === BulkAckCode.Resend) resent = true;
      return fromDevice(
        frame,
        new BulkTransfer(
          new BulkHdr(
            { type: BulkPacketType.BulkAck, errorCode: code },
            hdr.sequenceNumber
          )
        )
      );
    });

    const messages = BACKUP_SEQUENCE.map((m) =>
      buildMessage(
        buildBody({
          message: m,
          productId: 0x13,
          serialNumber: SERIAL,
          transactionId: 37,
        })
      )
    );

    await restore({ device, messages });
    expect(sent).toEqual([1, 2, 3, 3, 4, 5]);

    // All messages use the same transaction ID
    expect(new Set(device.received.map((f) => f.transactionId)).size).toBe(1);
  });

  it("stops when the device aborts", async () => {
    const device = new FakeDevice((frame) =>
      fromDevice(
        frame,
        new BulkTransfer(
          new BulkHdr(
            { type: BulkPacketType.BulkAck, errorCode: BulkAckCode.Abort },
            1
          )
        )
      )
    );
    const messages = [
      buildMessage(
        buildBody({ message: BACKUP_SEQUENCE[0], transactionId: 1 })
      ),
    ];
    await expect(restore({ device, messages })).rejects.toThrow(/aborted/);
  });
});

describe("SetCmdVal", () => {
  test("CmdVal blocks are parsed from the request", () => {
    const content = new SetCmdVal([new CmdVal([{ id: 6, value: 1 }])]).toData();
    expect(SetCmdVal.fromData(content).cmdVals[0].values).toEqual([
      { id: 6, value: 1, args: [] },
    ]);
  });
});
