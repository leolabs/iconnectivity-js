import { describe, expect, it } from "vitest";
import { BulkRequestCommand, NotificationClass } from "../commands";
import { BulkPacketType, BulkStartData } from "../data-blocks/bulk-hdr";
import { DataClassType } from "../data-classes";
import { backup } from "../functions/bulk-transfer";
import { subscribeNotifications } from "../functions/notifications";
import { BulkTransfer } from "../messages/bulk-transfer";
import { NotParmVal } from "../messages/not-parm-val";
import { parseFrame } from "../util/message";
import { HardwareContext } from "./device";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const notificationsBulkSuite = (ctx: () => HardwareContext) =>
  describe("notifications and bulk transfer", () => {
    it("receives meter notifications until unsubscribing", async () => {
      const notifications: NotParmVal<any>[] = [];
      const errors: Error[] = [];

      const subscription = await subscribeNotifications({
        device: ctx().device,
        classes: [
          NotificationClass.NotifyAudioMeter,
          NotificationClass.NotifyMIDIMeter,
        ],
        onNotification: (n) => notifications.push(n),
        onError: (e) => errors.push(e),
      });

      try {
        for (let i = 0; i < 30 && notifications.length < 3; i++) {
          await wait(100);
        }
      } finally {
        await subscription.unsubscribe();
      }

      const classes = new Set(
        notifications.map((n) => DataClassType[n.dataClass])
      );
      console.log(
        `Received ${notifications.length} notifications:`,
        [...classes].join(", ")
      );

      expect(errors).toEqual([]);
      expect(notifications.length).toBeGreaterThan(0);
      for (const n of notifications) {
        expect([DataClassType.AudioPortInfo, DataClassType.MIDIInfo]).toContain(
          n.dataClass
        );
        expect(n.parmVals.length).toBeGreaterThan(0);
      }

      // No more notifications after unsubscribing (allow messages in flight)
      await wait(300);
      const count = notifications.length;
      await wait(1500);
      expect(notifications.length).toBe(count);
    });

    it(
      "backs up the global settings",
      async () => {
        const { device } = ctx();
        const messages = await backup({
          device,
          command: BulkRequestCommand.BackupGlobal,
        });

        const headers = messages.map(
          (m) => BulkTransfer.fromData(parseFrame(m).content).header
        );
        console.log(
          `Backup: ${messages.length} messages, ${messages.reduce(
            (sum, m) => sum + m.length,
            0
          )} bytes`
        );

        expect(headers[0].packet.type).toBe(BulkPacketType.BulkStart);
        expect(headers[headers.length - 1].packet.type).toBe(
          BulkPacketType.BulkEnd
        );
        // Sequence numbers start at 1 and increase. The reference says they
        // increment by 1, but the PlayAUDIO1U skips numbers (1, 2, 145, …).
        expect(headers[0].sequenceNumber).toBe(1);
        headers
          .slice(1)
          .forEach((h, i) =>
            expect(h.sequenceNumber).toBeGreaterThan(headers[i].sequenceNumber)
          );

        const start = headers[0].packet as BulkStartData;
        expect(start.productId).toBe(device.productId);
        expect(start.serialNumber).toEqual([...device.serialNumber]);
        expect(start.chapterCount).toBeGreaterThan(0);
        expect(start.firmwareVersion).toEqual(
          expect.objectContaining({ major: expect.any(Number) })
        );
        console.log("Backup firmware version:", start.firmwareVersion);

        const chapters = headers.filter(
          (h) => h.packet.type === BulkPacketType.ChapterStart
        );
        expect(chapters.length).toBe(start.chapterCount);
      },
      { timeout: 60_000 }
    );
  });
