import { MessageClass } from "./messages";
import { Connectable } from "./connection";
import {
  BodyParameters,
  Data,
  MAX_28BIT,
  buildBody,
  buildMessage,
  formatData,
  parseFrame,
  random28bit,
} from "./util";
import { Ack, ErrorCode } from "./messages/ack";

export interface SendCommandOptions
  extends Omit<BodyParameters, "transactionId" | "sessionId"> {
  device: Connectable;
  debug?: boolean;
  /**
   * A fixed transaction ID to use for this message. By default, every
   * message gets a new transaction ID.
   */
  transactionId?: number;
  /** Time to wait for a response in milliseconds. */
  timeout?: number;
}

export type MessageOptions = Omit<SendCommandOptions, "message">;

/** Returns a command name based on the given command code. */
export const getMessageName = (message: MessageClass | null) =>
  message === null
    ? "Ping"
    : MessageClass[message] ?? `Unknown message 0x${message.toString(16)}`;

/** The random 28-bit session ID used for all messages sent by this library. */
export const SESSION_ID = random28bit();

/** The current transaction ID, increases with every sent command. */
let transactionId = 0;

/**
 * Increases the transaction ID by 1 and returns it.
 * If the transaction ID is larger than 28 bits, it wraps around to 0.
 */
export const getNextTransactionId = () => {
  transactionId = (transactionId + 1) % (MAX_28BIT + 1);
  return transactionId;
};

/** Thrown when a device responds with an Ack message that contains an error code. */
export class AckError extends Error {
  constructor(public readonly ack: Ack) {
    super(
      `Command failed with error code ${formatData([ack.errorCode])} (${
        ErrorCode[ack.errorCode]
      })`
    );
    this.name = "AckError";
  }
}

/**
 * Throws an {@link AckError} if the given message content
 * is an Ack message with an error code.
 */
export const assertNoAckError = (content: Data) => {
  if (content[0] === MessageClass.Ack) {
    const ack = Ack.fromData(content);
    if (ack.errorCode !== ErrorCode.NoError) {
      throw new AckError(ack);
    }
  }
};

/** Builds a complete message (with a header, IDs and checksum) for the given options. */
export const compileMessage = ({
  message,
  productId,
  serialNumber,
  transactionId,
}: Omit<SendCommandOptions, "device" | "debug" | "timeout"> & {
  serialNumber?: Data;
  transactionId: number;
}) =>
  buildMessage(
    buildBody({
      message,
      productId,
      serialNumber,
      transactionId,
      sessionId: SESSION_ID,
    })
  );

/**
 * Sends a message to the given output and waits for a response
 * from the input. This function builds a MIDI message based on
 * the parameters, automatically adding required headers, a
 * transaction ID, and a checksum.
 *
 * Throws an {@link AckError} if the device responds with an error.
 */
export const sendMessage = async ({
  device,
  message,
  productId,
  serialNumber,
  debug,
  timeout,
  transactionId = getNextTransactionId(),
}: SendCommandOptions) => {
  const compiled = compileMessage({
    message,
    productId,
    serialNumber: serialNumber ?? device.serialNumber,
    transactionId,
  });

  if (device.maxMessageSize && compiled.length > device.maxMessageSize) {
    throw new Error(
      `Message is ${compiled.length} bytes long, but the device only accepts ` +
        `messages up to ${device.maxMessageSize} bytes`
    );
  }

  const result = await device.sendMessage(compiled, {
    messageClass: message.type,
    debug,
    sessionId: SESSION_ID,
    transactionId,
    timeout,
  });

  assertNoAckError(getResponseBody(result));
  return result;
};

/**
 * Returns the content of a response message, starting
 * with the message class and data class.
 */
export const getResponseBody = (response: Data) => {
  return parseFrame(response).content;
};
