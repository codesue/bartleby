// The web server that bartleby preview site runs. A page's address ends in a
// slash, as in docs/install/, so its links need a server that finds the
// index.html there.
import { readFile, stat } from "node:fs/promises";
import {
	createServer,
	type IncomingMessage,
	type Server,
	type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { NOT_FOUND_FILE } from "./files.js";

/** The year "Bartleby, the Scrivener" came out. */
const PORT = 1853;

const TYPES: Record<string, string> = {
	".avif": "image/avif",
	".css": "text/css; charset=utf-8",
	".gif": "image/gif",
	".html": "text/html; charset=utf-8",
	".ico": "image/x-icon",
	".jpeg": "image/jpeg",
	".jpg": "image/jpeg",
	".js": "text/javascript; charset=utf-8",
	".json": "application/json",
	".mjs": "text/javascript; charset=utf-8",
	".mov": "video/quicktime",
	".mp3": "audio/mpeg",
	".mp4": "video/mp4",
	".pdf": "application/pdf",
	".png": "image/png",
	".svg": "image/svg+xml",
	".ttf": "font/ttf",
	".txt": "text/plain; charset=utf-8",
	".wasm": "application/wasm",
	".wav": "audio/wav",
	".webm": "video/webm",
	".webp": "image/webp",
	".woff": "font/woff",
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

/**
 * The part of a file that a request asks for, as in bytes=0-1, with both ends
 * included. Undefined for the whole file. Safari plays a video or a sound only
 * from a server that sends parts.
 */
function requestedPart(
	range: string | undefined,
	size: number,
): { start: number; end: number } | undefined {
	const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range ?? "") ?? [];
	if (!from && !to) return undefined;
	// Without a start, as in bytes=-500, it's the last 500 bytes.
	const start = from ? Number(from) : Math.max(size - Number(to), 0);
	const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
	if (start > end) return undefined;
	return { start, end };
}

/**
 * Answers a request as GitHub Pages does: it adds a missing slash, and
 * shows 404.html for an address with nothing at it. Without that file, or for an
 * address outside `base`, which isn't part of the site, the answer is plain text.
 */
async function answer(
	directory: string,
	base: string,
	request: IncomingMessage,
	response: ServerResponse,
): Promise<void> {
	const address = (request.url ?? "/").replace(/[?#].*$/, "");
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
			const headers = {
				"Content-Type": type ?? "application/octet-stream",
				// So that refreshing the page shows a new build.
				"Cache-Control": "no-cache",
				"Accept-Ranges": "bytes",
			};
			const part = requestedPart(request.headers.range, body.length);
			if (!part) {
				response.writeHead(200, headers).end(body);
				return;
			}
			const { start, end } = part;
			response.writeHead(206, {
				...headers,
				"Content-Range": `bytes ${start}-${end}/${body.length}`,
			});
			response.end(body.subarray(start, end + 1));
			return;
		}
	}
	if (address.startsWith(base)) {
		const page = path.join(directory, NOT_FOUND_FILE);
		const body = await readFile(page).catch(() => undefined);
		if (body) {
			response.writeHead(404, {
				"Content-Type": "text/html; charset=utf-8",
				"Cache-Control": "no-cache",
			});
			response.end(body);
			return;
		}
	}
	response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
	response.end(`There's nothing at ${address}\n`);
}

/** Listens on `host`, or on every address if it's undefined. Rejects if the port is taken. */
function listen(server: Server, port: number, host?: string): Promise<void> {
	return new Promise((resolve, reject) => {
		server.once("error", reject);
		server.listen({ port, host }, () => {
			server.off("error", reject);
			resolve();
		});
	});
}

/** Starts listening locally, and on the network too if `network` is true. */
async function start(
	server: Server,
	port: number,
	network: boolean,
): Promise<void> {
	await listen(server, port, "localhost");
	if (!network) return;
	// macOS lets a server on every address share its port with another program's
	// on localhost, and then localhost leads to the other one. Listening there
	// first makes sure the port is free.
	await new Promise((resolve) => server.close(resolve));
	await listen(server, port);
}

/** This computer's IPv4 addresses on its networks, such as 192.168.1.20. */
function networkAddresses(): string[] {
	return Object.values(os.networkInterfaces())
		.flatMap((addresses) => addresses ?? [])
		.filter(({ family, internal }) => family === "IPv4" && !internal)
		.map(({ address }) => address);
}

/**
 * Serves the files in `directory` at `base`, such as /lantern/, as GitHub Pages
 * does. Uses any free port if `port` is taken. Runs until it's closed. Only
 * this computer can open `url`. With `network`, other devices on the network can
 * open `networkUrls`, which is empty without it.
 */
export async function serve(
	directory: string,
	base: string,
	{ port = PORT, network = false } = {},
): Promise<{ server: Server; url: string; networkUrls: string[] }> {
	const server = createServer((request, response) => {
		void answer(directory, base, request, response);
	});
	try {
		await start(server, port, network);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
		await start(server, 0, network);
	}
	const address = server.address() as AddressInfo;
	const urlAt = (host: string) => `http://${host}:${address.port}${base}`;
	return {
		server,
		url: urlAt("localhost"),
		networkUrls: network ? networkAddresses().map(urlAt) : [],
	};
}
