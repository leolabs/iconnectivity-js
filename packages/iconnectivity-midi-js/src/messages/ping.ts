import { Data } from "../util/data";

/**
 * A Ping message has a message length of 0 and no message content. The device
 * responds with a similar message if it supports this protocol. Pings can be
 * used to keep notification registrations alive, but should not be used for
 * device discovery (use HstSesnVal instead).
 */
export class Ping {
  /** Ping messages have no message class. */
  readonly type = null;

  toData(): Data {
    return [];
  }

  static fromData(data: Data) {
    if (data.length !== 0) {
      throw new Error("Ping messages must not have any content");
    }
    return new Ping();
  }
}
