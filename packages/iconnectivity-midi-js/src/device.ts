import { Connection } from "./connection";
import type { DiscoveredDevice } from "./functions/discover-device";
import { Product } from "./types";
import { Data, formatData } from "./util/data";

/** Represents an iConnectivity device with a MIDI input and output */
export class Device extends Connection {
  constructor(
    public readonly input: MIDIInput,
    public readonly output: MIDIOutput,
    public readonly productId: Product,
    public readonly serialNumber: Data,
    /** Session parameters returned by the device during discovery. */
    public readonly session?: DiscoveredDevice
  ) {
    super(input, output);
  }

  /** Maximum length of messages the device accepts (DevInSizeMax). */
  get maxMessageSize() {
    return this.session?.devInSizeMax;
  }

  /** The device's serial number as a human-readable string */
  get serialNumberString() {
    return formatData(this.serialNumber);
  }
}
