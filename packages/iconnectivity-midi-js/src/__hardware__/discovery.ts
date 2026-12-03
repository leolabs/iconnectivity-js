import { describe, expect, it } from "vitest";
import { MIDIPortType, OpMode } from "../data-classes";
import { Ping } from "../messages/ping";
import { getNextTransactionId, sendMessage } from "../send-message";
import { parseFrame } from "../util/message";
import { HardwareContext } from "./device";

export const discoverySuite = (ctx: () => HardwareContext) =>
  describe("discovery and session", () => {
    it("discovers the device with its session parameters", () => {
      const { device } = ctx();
      const session = device.session;

      console.log("Testing device:", {
        port: device.output.name,
        productId: device.productId,
        serial: device.serialNumberString,
        session,
      });

      expect(device.productId).toBeGreaterThanOrEqual(0x0e);
      expect(device.serialNumber.length).toBe(5);
      expect(session?.opMode).toBe(OpMode.Application);
      expect(session?.devInSizeMax).toBeGreaterThan(0);
      expect(session?.devOutSizeMax).toBeGreaterThan(0);
      expect(device.maxMessageSize).toBe(session?.devInSizeMax);
      expect(Object.values(MIDIPortType)).toContain(
        session?.midiPortInfo?.type
      );
    });

    it("answers Ping messages", async () => {
      const { device } = ctx();
      const response = await sendMessage({ device, message: new Ping() });
      const frame = parseFrame(response);
      expect(frame.content).toEqual([]);
      expect(frame.productId).toBe(device.productId);
    });

    it("echoes 28-bit transaction IDs", async () => {
      const { device } = ctx();
      // Use a transaction ID that doesn't fit into 14 bits
      const transactionId = 0x0abcdef;
      const response = await sendMessage({
        device,
        message: new Ping(),
        transactionId,
      });
      expect(parseFrame(response).transactionId).toBe(transactionId);
      expect(getNextTransactionId()).toBeGreaterThan(0);
    });
  });
