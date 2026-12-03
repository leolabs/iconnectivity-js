import {
  NotificationClass,
  registerNotifications,
  unregisterNotifications,
} from "../commands";
import { ParmList } from "../data-blocks/parm-list";
import { DataClassType, DeviceInfo } from "../data-classes";
import { MessageClass } from "../messages";
import { getParmVal } from "../messages/get-parm-val";
import { NotParmVal } from "../messages/not-parm-val";
import { Ping } from "../messages/ping";
import { setCmdVal } from "../messages/set-cmd-val";
import {
  MessageOptions,
  SESSION_ID,
  getNextTransactionId,
  sendMessage,
} from "../send-message";

export interface NotificationSubscription {
  /** Unregisters the notification classes and stops listening. */
  unsubscribe: () => Promise<void>;
}

/** Returns the device's notification timeout in milliseconds, if it supports it. */
const getNotificationTimeout = async (params: MessageOptions) => {
  try {
    const res = await getParmVal({
      ...params,
      dataType: DataClassType.DeviceInfo,
      parmList: new ParmList([DeviceInfo.NotificationTimeout]),
    });
    const timeout = res.getValue(DeviceInfo.NotificationTimeout)?.[0];
    return timeout ? timeout * 1000 : undefined;
  } catch (_) {
    return undefined;
  }
};

/**
 * Registers for automatic parameter updates and calls `onNotification` for every
 * NotParmVal message the device sends. The device cancels notifications if the
 * host doesn't communicate regularly, so a Ping is sent at half the device's
 * `DeviceInfo:NotificationTimeout` (or `keepAliveInterval`).
 *
 * Notifications are not supported on DIN ports.
 */
export const subscribeNotifications = async ({
  classes = [NotificationClass.NotifyAll],
  onNotification,
  onError,
  keepAliveInterval,
  ...params
}: MessageOptions & {
  classes?: NotificationClass[];
  onNotification: (notification: NotParmVal<any>) => void;
  /** Called if a notification can't be parsed or a keep-alive ping fails. */
  onError?: (error: Error) => void;
  /** Interval for keep-alive pings in milliseconds. */
  keepAliveInterval?: number;
}): Promise<NotificationSubscription> => {
  const { device } = params;
  const interval =
    keepAliveInterval ?? ((await getNotificationTimeout(params)) ?? 4000) / 2;

  // Notifications use the session ID and transaction ID of the Register command
  const transactionId = getNextTransactionId();

  const removeListener = device.onMessage((_, frame) => {
    if (
      frame.sessionId !== SESSION_ID ||
      frame.transactionId !== transactionId ||
      frame.content[0] !== MessageClass.NotParmVal
    ) {
      return;
    }

    try {
      onNotification(NotParmVal.fromData(frame.content));
    } catch (e: any) {
      onError?.(e);
    }
  });

  try {
    await setCmdVal({
      ...params,
      transactionId,
      commands: registerNotifications(classes),
    });
  } catch (e) {
    removeListener();
    throw e;
  }

  const timer = setInterval(() => {
    sendMessage({ ...params, message: new Ping() }).catch((e) => onError?.(e));
  }, interval);

  return {
    unsubscribe: async () => {
      clearInterval(timer);
      removeListener();
      await setCmdVal({
        ...params,
        commands: unregisterNotifications(classes),
      });
    },
  };
};
