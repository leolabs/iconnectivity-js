import { MessageClass } from "./messages";
import { getMessageName } from "./send-message";
import { Data, formatData } from "./util/data";
import { hasMessageHeader, MessageFrame, parseFrame } from "./util/message";

/** The default time to wait for a response, in milliseconds. */
export const DEFAULT_TIMEOUT = 500;

export interface SendMessageOptions {
  debug?: boolean;
  /** The class of the sent message, `null` for Ping messages. */
  messageClass: MessageClass | null;
  /** The session ID of the sent message, responses must match it. */
  sessionId: number;
  /** The transaction ID of the sent message, responses must match it. */
  transactionId: number;
  /** Time to wait for a response in milliseconds, defaults to {@link DEFAULT_TIMEOUT}. */
  timeout?: number;
}

/** Listener for valid iConnectivity messages received from a device. */
export type MessageListener = (message: Data, frame: MessageFrame) => void;

export interface Connectable {
  /** The device's serial number, used to send commands to a specific device. */
  serialNumber?: Data;
  /**
   * The maximum length of SysEx messages the device accepts (DevInSizeMax).
   * Larger messages are rejected before they're sent.
   */
  maxMessageSize?: number;
  /** Sends a raw MIDI message to the device and returns the raw response data. */
  sendMessage: (message: Data, options: SendMessageOptions) => Promise<Data>;
  /** Sends a raw MIDI message to the device without waiting for a response. */
  send: (message: Data) => void;
  /**
   * Calls the listener for every valid iConnectivity message received from
   * the device, including unsolicited ones like notifications.
   * Returns a function that removes the listener.
   */
  onMessage: (listener: MessageListener) => () => void;
}

/** Thrown when a message doesn't receive a response within the timeout threshold */
export class TimeoutError extends Error {
  constructor(
    message: string,
    public readonly commandName: string,
    public readonly transactionId: number,
    public readonly request: string
  ) {
    super(message);
    this.name = "TimeoutError";
  }
}

/** Parses an incoming MIDI message, returns null if it isn't a valid iConnectivity message. */
const parseIncoming = (data: Data) => {
  if (!hasMessageHeader(data)) {
    return null;
  }

  try {
    return parseFrame(data);
  } catch (e: any) {
    console.warn(`Invalid message received (${e.message}):`, formatData(data));
    return null;
  }
};

export class Connection implements Connectable {
  constructor(
    public readonly input: MIDIInput,
    public readonly output: MIDIOutput
  ) {}

  /** Sends a raw message to the device without waiting for a response. */
  send = (message: Data) => {
    this.output.send(message);
  };

  /** Listens for all valid iConnectivity messages coming from the device. */
  onMessage = (listener: MessageListener) => {
    const handler = (m: MIDIMessageEvent) => {
      const frame = parseIncoming(m.data);
      if (frame) {
        listener(m.data, frame);
      }
    };

    this.input.addEventListener("midimessage", handler as any);
    return () => this.input.removeEventListener("midimessage", handler as any);
  };

  /** Sends a message to the device and waits for a response. */
  sendMessage = async (message: Data, options: SendMessageOptions) => {
    return await new Promise<Data>((res, rej) => {
      const timeout = setTimeout(() => {
        removeListener();
        const commandName = getMessageName(options.messageClass);
        rej(
          new TimeoutError(
            `Command ${commandName} timed out`,
            commandName,
            options.transactionId,
            formatData(message)
          )
        );
      }, options.timeout ?? DEFAULT_TIMEOUT);

      const removeListener = this.onMessage((data, frame) => {
        if (
          frame.sessionId !== options.sessionId ||
          frame.transactionId !== options.transactionId ||
          // Notifications reuse the transaction ID of the Register command,
          // but they're never a response to a message.
          frame.content[0] === MessageClass.NotParmVal
        ) {
          return;
        }

        clearTimeout(timeout);
        removeListener();
        res(data);

        if (options.debug) {
          console.log({
            command: getMessageName(options.messageClass),
            transactionId: options.transactionId,
            request: formatData(message),
            response: formatData(data),
          });
        }
      });

      this.output.send(message);
    });
  };
}
