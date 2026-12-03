import type { OutgoingMessage } from "../messages";
import { Product } from "../types/product";
import { Data, toArray } from "./data";
import {
  decode28x4,
  decode32x5,
  encode28x4,
  mergeNumber,
  splitNumber,
} from "./number";

// From the manual:
//
// Header:
// 0xF0 - start of system exclusive
// 0x00, 0x01, 0x73 - iConnectivity's manufacturer ID code
// 0x7D - system exclusive class code
//
// Body:
// Device ID - 7 bytes (2 bytes for product ID, 5 bytes for serial number)
// Session ID - 4 bytes (28 bit value)
// Transaction ID - 4 bytes (28 bit value)
// Message Length - 2 bytes, number of bytes in message content (14 bit value)
// Message Content - variable length depending on message
// Checksum - 1 byte
//
// Footer:
// 0xF7 - 1 byte, end of system exclusive

/** The header that is sent with every SysEx message. */
export const MESSAGE_HEADER = [0xf0, 0x00, 0x01, 0x73, 0x7d];

/** Byte offsets of the fields in a complete message (including the 0xF0 header byte). */
export const MESSAGE_OFFSETS = {
  productId: 5,
  serialNumber: 7,
  sessionId: 12,
  transactionId: 16,
  messageLength: 20,
  content: 22,
} as const;

/**
 * Builds the checksum of a given body.
 *
 * From the docs:
 * This field contains the 2s complement of the sum of all bytes in the body,
 * excluding the checksum byte. In other words, summing all the bytes in the
 * body should result in 0x00. Note that the checksum byte must be 0x7F or
 * less to be compatible with MIDI sysex format (i.e. if the calculated checksum
 * value is 0x83 then the checksum value used in the sysex message should be 0x03).
 */
const buildChecksum = (sum: number) => ((~sum + 1) >>> 0) % 128;

export interface BodyParameters {
  message: OutgoingMessage;
  /** Product ID, 0 or omitted is a wildcard for all products. */
  productId?: Product | Data;
  /** Serial number (5 bytes, 32x5), omitted is a wildcard for all serial numbers. */
  serialNumber?: Data;
  /** 28-bit session ID. */
  sessionId?: number;
  /** 28-bit transaction ID. */
  transactionId: number;
}

/** Builds the message body from the given parameters. */
export const buildBody = ({
  message,
  productId,
  serialNumber,
  sessionId,
  transactionId,
}: BodyParameters) => {
  if (typeof productId === "number") {
    productId = splitNumber(productId);
  }

  const msgData = toArray(message.toData());

  return [
    ...(productId ?? [0, 0]), // product ID, if set
    ...(serialNumber ?? [0, 0, 0, 0, 0]), // serial number, if set
    ...encode28x4(sessionId ?? 0), // session ID
    ...encode28x4(transactionId), // transaction ID
    ...splitNumber(msgData.length), // message length
    ...msgData, // message data
  ];
};

/** Builds a message based on the given body that conforms to iConnectivity's spec. */
export const buildMessage = (body: Data) => {
  const output = [...MESSAGE_HEADER, ...body];
  const bodySum = [...body].reduce((acc, cur) => acc + cur, 0);
  output.push(buildChecksum(bodySum), 0xf7);
  return output;
};

/** Returns true if the given data starts with iConnectivity's SysEx header. */
export const hasMessageHeader = (input: Data) =>
  input.length >= MESSAGE_HEADER.length &&
  MESSAGE_HEADER.every((byte, i) => input[i] === byte);

/** Validates an incoming message. */
export const isValidMessage = (input: Data) => {
  const sum = [...input].slice(5, -1).reduce((acc, cur) => (acc += cur), 0);
  return buildChecksum(sum) === 0;
};

/** The fields of a received message. */
export interface MessageFrame {
  /** Product ID of the device. */
  productId: number;
  /** Raw serial number (5 bytes, 32x5). */
  serialNumber: number[];
  /** Serial number as a number. */
  serialNumberValue: number;
  /** 28-bit session ID. */
  sessionId: number;
  /** 28-bit transaction ID. */
  transactionId: number;
  /**
   * Message content, starting with the message class and data class.
   * Empty for Ping messages.
   */
  content: number[];
}

/** Minimum length of a complete message (a Ping message without content). */
const MIN_MESSAGE_LENGTH = MESSAGE_OFFSETS.content + 2;

/**
 * Parses a complete message (including the 0xF0 header and 0xF7 footer),
 * validating its header, length and checksum.
 */
export const parseFrame = (input: Data): MessageFrame => {
  const data = toArray(input);

  if (!hasMessageHeader(data)) {
    throw new Error("Message doesn't start with iConnectivity's header");
  }

  if (data.length < MIN_MESSAGE_LENGTH || data[data.length - 1] !== 0xf7) {
    throw new Error("Message is incomplete");
  }

  if (!isValidMessage(data)) {
    throw new Error("Message has an invalid checksum");
  }

  const o = MESSAGE_OFFSETS;
  const length = mergeNumber(data.slice(o.messageLength, o.content));
  const content = data.slice(o.content, data.length - 2);

  if (content.length !== length) {
    throw new Error(
      `Message length is ${length}, but content is ${content.length} bytes long`
    );
  }

  const serialNumber = data.slice(o.serialNumber, o.sessionId);

  return {
    productId: mergeNumber(data.slice(o.productId, o.serialNumber)),
    serialNumber,
    serialNumberValue: decode32x5(serialNumber),
    sessionId: decode28x4(data.slice(o.sessionId, o.transactionId)),
    transactionId: decode28x4(data.slice(o.transactionId, o.messageLength)),
    content,
  };
};
