import { BulkRequestCommand, bulkRequest } from "../commands";
import { BulkAckCode, BulkHdr, BulkPacketType } from "../data-blocks/bulk-hdr";
import { MessageClass } from "../messages";
import { BulkTransfer } from "../messages/bulk-transfer";
import { setCmdVal } from "../messages/set-cmd-val";
import {
  MessageOptions,
  SESSION_ID,
  compileMessage,
  getNextTransactionId,
  getResponseBody,
  sendMessage,
} from "../send-message";
import { Data, toArray } from "../util/data";
import { parseFrame } from "../util/message";

/**
 * Backs up globals and/or presets from the device's non-volatile storage and
 * returns the raw BulkTransfer messages, which can be stored in a file and sent
 * back to the device using {@link restore}.
 *
 * All messages of a backup use the transaction ID of the BulkRequest command.
 * With `handshake` enabled, a BulkAck is sent for every message, which lets the
 * device resend corrupted messages.
 *
 * Handshaking is disabled by default: a PlayAUDIO1U with firmware 1.5.0 stops
 * sending after the first ChapterStart packet when handshaking is used, while
 * it sends the complete backup without handshaking.
 */
export const backup = ({
  command = BulkRequestCommand.BackupAll,
  preset,
  handshake = false,
  timeout = 10000,
  ...params
}: MessageOptions & {
  command?: BulkRequestCommand;
  /** Preset number for BackupPreset and BackupGlobalPreset. */
  preset?: number;
  /** Send a BulkAck for every received message (default: false). */
  handshake?: boolean;
  /** Maximum time to wait for the next message in milliseconds. */
  timeout?: number;
}) =>
  new Promise<number[][]>((resolve, reject) => {
    const { device } = params;
    const transactionId = getNextTransactionId();
    const messages = new Map<number, number[]>();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (error?: Error) => {
      clearTimeout(timer);
      removeListener();
      if (error) {
        reject(error);
      } else {
        resolve(
          [...messages.entries()].sort(([a], [b]) => a - b).map(([, m]) => m)
        );
      }
    };

    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => finish(new Error("Backup timed out")), timeout);
    };

    const removeListener = device.onMessage((data, frame) => {
      if (
        frame.sessionId !== SESSION_ID ||
        frame.transactionId !== transactionId ||
        frame.content[0] !== MessageClass.BulkTransfer
      ) {
        return;
      }

      let message: BulkTransfer;
      try {
        message = BulkTransfer.fromData(frame.content);
      } catch (e: any) {
        return finish(e);
      }

      const { packet, sequenceNumber } = message.header;

      if (packet.type === BulkPacketType.BulkAck) {
        if (packet.errorCode === BulkAckCode.Abort) {
          finish(new Error("Device aborted the backup"));
        }
        return;
      }

      // Messages that are sent again replace the previous ones
      messages.set(sequenceNumber, toArray(data));
      resetTimer();

      if (handshake) {
        device.send(
          compileMessage({
            message: new BulkTransfer(
              new BulkHdr(
                { type: BulkPacketType.BulkAck, errorCode: BulkAckCode.OK },
                sequenceNumber
              )
            ),
            productId: params.productId,
            serialNumber: params.serialNumber ?? device.serialNumber,
            transactionId,
          })
        );
      }

      if (packet.type === BulkPacketType.BulkEnd) {
        finish();
      }
    });

    resetTimer();

    setCmdVal({
      ...params,
      transactionId,
      commands: bulkRequest(command, 0, preset),
    }).catch((e) => finish(e));
  });

/**
 * Restores a backup created with {@link backup}. The messages are sent with a
 * new transaction ID, one at a time, waiting for the device's BulkAck after
 * every message. Messages are resent if the device requests it.
 */
export const restore = async ({
  messages,
  retries = 3,
  timeout = 5000,
  ...params
}: MessageOptions & {
  /** Raw BulkTransfer messages as returned by {@link backup}. */
  messages: Data[];
  /** How many times a message is resent if the device requests it. */
  retries?: number;
  /** Maximum time to wait for a BulkAck in milliseconds. */
  timeout?: number;
}) => {
  const transactionId = getNextTransactionId();

  for (const raw of messages) {
    const message = BulkTransfer.fromData(parseFrame(raw).content);

    for (let attempt = 0; ; attempt++) {
      const response = await sendMessage({
        ...params,
        message,
        transactionId,
        timeout,
      });

      const ack = BulkTransfer.fromData(getResponseBody(response)).header;

      if (ack.packet.type !== BulkPacketType.BulkAck) {
        throw new Error(
          `Expected a BulkAck, but got ${BulkPacketType[ack.packet.type]}`
        );
      }

      if (ack.packet.errorCode === BulkAckCode.OK) {
        break;
      }

      if (ack.packet.errorCode === BulkAckCode.Resend && attempt < retries) {
        continue;
      }

      throw new Error(
        `Device aborted the restore at sequence number ${message.header.sequenceNumber}`
      );
    }
  }
};
