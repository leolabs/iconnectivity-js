import { MessageClass } from ".";
import { Data } from "../util/data";
import { Ack } from "./ack";
import { BulkTransfer } from "./bulk-transfer";
import { DevSesnVal } from "./dev-sesn-val";
import { GetCmdDef } from "./get-cmd-def";
import { GetParmDef } from "./get-parm-def";
import { GetParmVal } from "./get-parm-val";
import { HstSesnVal } from "./hst-sesn-val";
import { NotParmVal } from "./not-parm-val";
import { Ping } from "./ping";
import { RetCmdDef } from "./ret-cmd-def";
import { RetParmDef } from "./ret-parm-def";
import { RetParmVal } from "./ret-parm-val";
import { SetCmdVal } from "./set-cmd-val";
import { SetParmVal } from "./set-parm-val";

/** Parsers for every message class. */
const parsers = {
  [MessageClass.HstSesnVal]: HstSesnVal.fromData,
  [MessageClass.GetParmDef]: GetParmDef.fromData,
  [MessageClass.GetParmVal]: GetParmVal.fromData,
  [MessageClass.GetCmdDef]: GetCmdDef.fromData,
  [MessageClass.SetParmVal]: SetParmVal.fromData,
  [MessageClass.SetCmdVal]: SetCmdVal.fromData,
  [MessageClass.Ack]: Ack.fromData,
  [MessageClass.DevSesnVal]: DevSesnVal.fromData,
  [MessageClass.RetParmDef]: RetParmDef.fromData,
  [MessageClass.RetParmVal]: RetParmVal.fromData,
  [MessageClass.RetCmdDef]: RetCmdDef.fromData,
  [MessageClass.NotParmVal]: NotParmVal.fromData,
  [MessageClass.BulkTransfer]: BulkTransfer.fromData,
} as const;

/** Any message that can be parsed by {@link parseMessage}. */
export type AnyMessage = ReturnType<typeof parsers[MessageClass]> | Ping;

/**
 * Parses the given message content (starting with the message class, as
 * returned by `parseFrame` or `getResponseBody`) into the matching message
 * class. Empty content is parsed as a {@link Ping} message.
 */
export const parseMessage = (content: Data): AnyMessage => {
  if (content.length === 0) {
    return new Ping();
  }

  const parser = parsers[content[0] as MessageClass];

  if (!parser) {
    throw new Error(`Unknown message class 0x${content[0].toString(16)}`);
  }

  return parser(content);
};
