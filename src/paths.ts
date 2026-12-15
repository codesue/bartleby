import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeFsError, errors } from "./messages.js";

/** The package root. This file sits one level down, in src/ or dist/. */
export const packageRoot = fileURLToPath(new URL("..", import.meta.url));

export function assetPath(...parts: string[]): string {
	return path.join(packageRoot, "assets", ...parts);
}

export async function readAsset(...parts: string[]): Promise<Buffer> {
	try {
		return await readFile(assetPath(...parts));
	} catch (error) {
		throw errors.missingAsset(
			["assets", ...parts].join("/"),
			describeFsError(error, "read"),
		);
	}
}

export function templatePath(...parts: string[]): string {
	return path.join(packageRoot, "templates", ...parts);
}

export async function readTemplate(...parts: string[]): Promise<Buffer> {
	try {
		return await readFile(templatePath(...parts));
	} catch (error) {
		throw errors.missingAsset(
			["templates", ...parts].join("/"),
			describeFsError(error, "read"),
		);
	}
}

export function packageVersion(): string {
	const manifest = JSON.parse(
		readFileSync(path.join(packageRoot, "package.json"), "utf8"),
	) as { version: string };
	return manifest.version;
}
