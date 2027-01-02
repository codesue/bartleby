import type { Server } from "node:http";
import path from "node:path";
import { readProjectConfig } from "../../config.js";
import type { Context } from "../../context.js";
import { exists } from "../../files.js";
import { SITE_DIRECTORY } from "../../gitignore.js";
import { savedAddress, sitePath } from "../../inputs.js";
import { errors, report } from "../../messages.js";
import { serve } from "../../server.js";

export interface PreviewSiteOptions {
	/** Let other devices on the network open the site. */
	host?: boolean;
}

/**
 * Serves what's in _site/, whether Bartleby or another tool built it, at the
 * path it'll have once it's published, or at / with no site_url saved. Builds
 * nothing. Bartleby keeps running until the server closes, which Ctrl+C does.
 */
export async function previewSite(
	options: PreviewSiteOptions,
	ctx: Context,
): Promise<Server> {
	const directory = path.join(ctx.cwd, SITE_DIRECTORY);
	if (!(await exists(path.join(directory, "index.html"))))
		throw errors.noBuiltSite(`${SITE_DIRECTORY}index.html`, SITE_DIRECTORY);
	const config = await readProjectConfig(ctx.cwd);
	const address = savedAddress(config, "site_url");
	const base = address ? sitePath(address) : "/";
	const hasDocs = await exists(path.join(directory, "docs", "index.html"));
	const { server, url, networkUrls } = await serve(directory, base, {
		network: options.host,
	});
	const shared = options.host ? networkUrls : undefined;
	// The blank lines set off what came before, such as build site's output, and
	// what the terminal shows after Ctrl+C.
	ctx.stdout.write(
		`\n${report.preview(SITE_DIRECTORY, url, hasDocs, shared)}\n\n`,
	);
	return server;
}
