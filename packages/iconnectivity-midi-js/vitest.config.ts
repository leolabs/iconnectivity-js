import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Hardware tests need a connected device, run them with `yarn test:hardware`
    exclude: [...configDefaults.exclude, "src/__hardware__/**"],
  },
});
