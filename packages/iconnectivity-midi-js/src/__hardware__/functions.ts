import { describe, expect, test } from "vitest";
import { AudioPortFlags, DeviceInfo, OpMode } from "../data-classes";
import { getDeviceName } from "../functions/get-device-name";
import { getFailoverInfo } from "../functions/get-failover-info";
import { getMeterValues } from "../functions/get-meter-values";
import { getOpMode } from "../functions/get-opmode";
import { METER_0DB } from "../parameter-blocks";
import { HardwareContext } from "./device";
import { DeviceSnapshot } from "./values";

export const functionsSuite = (
  ctx: () => HardwareContext,
  snapshot: DeviceSnapshot
) =>
  describe("helper functions", () => {
    test("getDeviceName returns the product name", async () => {
      expect(await getDeviceName({ device: ctx().device })).toBe(
        snapshot.deviceInfo.get(DeviceInfo.ProductName)
      );
    });

    test("getOpMode returns application mode", async () => {
      expect(await getOpMode({ device: ctx().device })).toBe(
        OpMode.Application
      );
    });

    test("getFailoverInfo returns the failover state", async () => {
      const state = await getFailoverInfo({ device: ctx().device });
      console.log("Failover state:", state);
      const sceneMax =
        (snapshot.deviceInfo.get(DeviceInfo.SceneMax) as number[])?.[0] ?? 1;

      expect(typeof state.armed).toBe("boolean");
      expect(typeof state.alarm).toBe("boolean");
      expect(state.scene).toBeGreaterThanOrEqual(1);
      expect(state.scene).toBeLessThanOrEqual(sceneMax);
      for (const status of [
        state.mainAudioState,
        state.mainMidiState,
        state.backupAudioState,
        state.backupMidiState,
      ]) {
        expect(status).toBeGreaterThanOrEqual(0);
        expect(status).toBeLessThanOrEqual(3);
      }
    });

    test("getMeterValues returns meters for every port and direction", async () => {
      const summary: Record<string, unknown>[] = [];
      expect(snapshot.audioPorts.size).toBeGreaterThan(0);

      for (const [portId, flags] of snapshot.audioPortFlags) {
        for (const direction of ["DST", "SRC"] as const) {
          // Mixers need the channel of the other direction, see AudioPortInfo:PortFlags
          const needsChannel =
            direction === "DST"
              ? flags & AudioPortFlags.DSTMeterRequiresSRCChannel
              : flags & AudioPortFlags.SRCMeterRequiresDSTChannel;

          const result = await getMeterValues({
            device: ctx().device,
            portId,
            direction,
            channel: needsChannel ? 1 : undefined,
          });

          expect(result.portId).toBe(portId);
          for (const meter of result.channels) {
            expect(meter.valueRaw).toBeLessThanOrEqual(METER_0DB);
            expect(meter.valueDb).toBeLessThanOrEqual(0);
          }

          summary.push({
            port: portId,
            direction,
            channels: result.channels.length,
            loudest: Math.max(
              ...result.channels.map((c) => c.valueDb),
              -Infinity
            ),
          });
        }
      }
      console.table(summary);
    });
  });
