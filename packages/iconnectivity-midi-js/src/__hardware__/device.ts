import { DeviceManager } from "..";
import { Device } from "../device";
import { Product } from "../types/product";
import { requestNodeMIDIAccess } from "./web-midi";

/** Env var: product name to test, e.g. `PlayAUDIO1U` (default: first device found). */
const PRODUCT = process.env.ICONNECTIVITY_PRODUCT;
/** Env var: serial number to test, as shown by the device, e.g. `00 00 00 03 47`. */
const SERIAL = process.env.ICONNECTIVITY_SERIAL;
/** Env var: set to `0` to skip all tests that write to the device. */
export const ALLOW_WRITES = process.env.ICONNECTIVITY_ALLOW_WRITES !== "0";

/** Time to wait for a device to be discovered. */
const DISCOVERY_TIMEOUT = 10_000;

export interface HardwareContext {
  device: Device;
  manager: DeviceManager;
  close: () => Promise<void>;
}

/**
 * Discovers a connected iConnectivity device using the library's DeviceManager
 * and returns it. Throws if no matching device is found.
 */
export const openDevice = async (): Promise<HardwareContext> => {
  const midi = await requestNodeMIDIAccess();
  const product = PRODUCT
    ? (Product[PRODUCT as keyof typeof Product] as Product | undefined)
    : undefined;

  if (PRODUCT && product === undefined) {
    throw new Error(`Unknown product "${PRODUCT}"`);
  }

  const manager = new DeviceManager(midi.access, product);

  const close = async () => {
    manager.handleMidiStateChange.cancel();
    manager.destroy();
    await midi.close();
  };

  try {
    const devices = (await Promise.race([
      manager.waitForDevices(),
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("No iConnectivity device found")),
          DISCOVERY_TIMEOUT
        )
      ),
    ])) as Device[];

    const device = devices.find(
      (d) => !SERIAL || d.serialNumberString === SERIAL.toUpperCase()
    );

    if (!device) {
      throw new Error(
        `No device with serial number ${SERIAL} found. Found: ${devices
          .map((d) => d.serialNumberString)
          .join(", ")}`
      );
    }

    return { device, manager, close };
  } catch (e) {
    await close();
    throw e;
  }
};
