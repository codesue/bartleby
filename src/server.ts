// The web server that bartleby preview site runs. A page's address ends in a
// slash, as in docs/install/, so its links need a server that finds the
// index.html there.
import { readFile, stat } from "node:fs/promises";
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

/** The year "Bartleby, the Scrivener" came out. */
const PORT = 1853;

const TYPES: Record<string, string> = {
	".css": "text/css; charset=utf-8",
	".gif": "image/gif",
	".html": "text/html; charset=utf-8",
	".ico": "image/x-icon",
	".jpeg": "image/jpeg",
	".jpg": "image/jpeg",
	".js": "text/javascript; charset=utf-8",
	".json": "application/json",
	".mjs": "text/javascript; charset=utf-8",
	".mp4": "video/mp4",
	".pdf": "application/pdf",
	".png": "image/png",
	".svg": "image/svg+xml",
	".txt": "text/plain; charset=utf-8",
	".wasm": "application/wasm",
	".webm": "video/webm",
	".webp": "image/webp",
	".woff2": "font/woff2",
	".xml": "application/xml",
};

/**
 * The file in `directory` that `address` names, with index.html for an address
 * that ends in a slash. Undefined for one outside `base`, or that isn't valid.
 */
function fileFor(directory: string, base: string, address: string) {
	if (!address.startsWith(base)) return undefined;
	let name: string;
	try {
		name = decodeURIComponent(address.slice(base.length));
	} catch {
		return undefined;
	}
	if (name === "" || name.endsWith("/")) name += "index.html";
	const file = path.join(directory, name);
	const inside = file.startsWith(path.join(directory, path.sep));
	return inside && !name.includes("\0") ? file : undefined;
}

/** Answers a request for `url`, and adds a missing slash as GitHub Pages does. */
async function answer(
	directory: string,
	base: string,
	url: string,
	response: ServerResponse,
): Promise<void> {
	const address = url.replace(/[?#].*$/, "");
	const redirect = (to: string) => {
		response.writeHead(302, { Location: to }).end();
	};
	const nearBase = address === "/" || `${address}/` === base;
	if (nearBase && address !== base) return redirect(base);

	const file = fileFor(directory, base, address);
	if (file) {
		const info = await stat(file).catch(() => undefined);
		if (info?.isDirectory()) return redirect(`${address}/`);
		const body = await readFile(file).catch(() => undefined);
		if (body) {
			const type = TYPES[path.extname(file).toLowerCase()];
			response.writeHead(200, {
				"Content-Type": type ?? "application/octet-stream",
				// So that refreshing the page shows a new build.
				"Cache-Control": "no-cache",
			});
			response.end(body);
			return;
		}
	}
	response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
	response.end(`There's nothing at ${address}\n`);
}

/** Starts listening locally, not on the network. Rejects if the port is taken. */
function listen(server: Server, port: number): Promise<void> {
	return new Promise((resolve, reject) => {
		server.once("error", reject);
		server.listen(port, "localhost", () => {
			server.off("error", reject);
			resolve();
		});
	});
}

/**
 * Serves the files in `directory` at `base`, such as /lantern/, as GitHub Pages
 * does. Uses any free port if `port` is taken. Runs until it's closed.
 */
export async function serve(
	directory: string,
	base: string,
	port = PORT,
): Promise<{ server: Server; url: string }> {
	const server = createServer((request, response) => {
		void answer(directory, base, request.url ?? "/", response);
	});
	try {
		await listen(server, port);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
		await listen(server, 0);
	}
	const address = server.address() as AddressInfo;
	return { server, url: `http://localhost:${address.port}${base}` };
}
