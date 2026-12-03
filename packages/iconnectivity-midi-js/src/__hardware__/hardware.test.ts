import { afterAll, beforeAll } from "vitest";
import { HardwareContext, openDevice } from "./device";
import { DeviceDefinitions, definitionsSuite } from "./definitions";
import { discoverySuite } from "./discovery";
import { errorsSuite } from "./errors";
import { functionsSuite } from "./functions";
import { notificationsBulkSuite } from "./notifications-bulk";
import { createSnapshot, valuesSuite } from "./values";
import { writesSuite } from "./writes";

// Runs all hardware suites against one connected device, in order.
// Run with `yarn test:hardware`.

let context: HardwareContext | undefined;
const ctx = () => {
  if (!context) {
    throw new Error("Device is not connected");
  }
  return context;
};

beforeAll(async () => {
  context = await openDevice();
});

afterAll(async () => {
  await context?.close();
});

const definitions: DeviceDefinitions = new Map();

const snapshot = createSnapshot();

discoverySuite(ctx);
definitionsSuite(ctx, definitions);
valuesSuite(ctx, definitions, snapshot);
functionsSuite(ctx, snapshot);
notificationsBulkSuite(ctx);
errorsSuite(ctx);
writesSuite(ctx, definitions, snapshot);
