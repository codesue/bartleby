import { devNull } from "node:os";
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: "unit",
					include: ["test/**/*.test.ts"],
					exclude: ["test/packed-install.test.ts", "test/**/*.browser.test.ts"],
					// Leaves out your own git settings, such as your name.
					env: { GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: "1" },
				},
			},
			{
				// Runs the scripts on built pages in Chromium and WebKit. It needs their
				// downloads, so it runs on its own: npm run test:browser
				test: {
					name: "browser",
					include: ["test/**/*.browser.test.ts"],
					testTimeout: 30_000,
					hookTimeout: 30_000,
					expect: { poll: { timeout: 10_000 } },
				},
			},
			{
				// Packs the package, installs it into an empty directory, and runs it.
				// Slow, so it runs on its own: npm run test:packed
				test: {
					name: "packed",
					include: ["test/packed-install.test.ts"],
					testTimeout: 300_000,
					hookTimeout: 300_000,
				},
			},
		],
	},
});
