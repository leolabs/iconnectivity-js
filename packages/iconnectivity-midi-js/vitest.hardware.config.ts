import { defineConfig } from "vitest/config";

/**
 * Tests that run against a real iConnectivity device connected via USB.
 * Run them with `yarn test:hardware`, see the README for details.
 *
 * All suites run from a single entry file so that only one MIDI session
 * talks to the device at a time.
 */
export default defineConfig({
  test: {
    include: ["src/__hardware__/hardware.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
