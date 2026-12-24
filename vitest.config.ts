import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: "unit",
					include: ["test/**/*.test.ts"],
					exclude: ["test/packed-install.test.ts"],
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
