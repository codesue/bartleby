import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	type PreviewSiteOptions,
	previewSite,
} from "../../src/commands/preview/site.js";
import { serve } from "../../src/server.js";
import { cli, FakePrompter, snapshotTree, tempDir } from "../helpers.js";
import { write } from "../project.js";

const servers: Server[] = [];
afterEach(() => {
	for (const server of servers.splice(0)) server.close();
	vi.restoreAllMocks();
});

/** Writes files into a new directory, and returns its path. */
async function directory(files: Record<string, string>): Promise<string> {
	const dir = await tempDir();
	await write(dir, files);
	return dir;
}

/** Puts this computer on a network at each of `addresses`, as far as os knows. */
function onNetwork(...addresses: string[]) {
	const at = (address: string, internal: boolean) => ({
		address,
		netmask: "255.255.255.0",
		family: "IPv4" as const,
		mac: "00:00:00:00:00:00",
		internal,
		cidr: `${address}/24`,
	});
	vi.spyOn(os, "networkInterfaces").mockReturnValue({
		lo0: [at("127.0.0.1", true)],
		en0: addresses.map((address) => at(address, false)),
	});
}

/** Runs bartleby preview site in `cwd`, and returns what it printed and its port. */
async function run(cwd: string, options: PreviewSiteOptions = {}) {
	let stdout = "";
	const server = await previewSite(options, {
		cwd,
		prompter: new FakePrompter({}, false),
		stdout: { write: (text: string) => (stdout += text) },
		stderr: { write: () => expect.unreachable("previewSite never warns") },
		now: new Date(2026, 11, 15),
	});
	servers.push(server);
	const { port } = server.address() as AddressInfo;
	return {
		stdout: stdout
			.replaceAll(`localhost:${port}`, "HOST")
			.replaceAll(`:${port}`, ":PORT"),
		port,
	};
}

/** Serves the files at /lantern/, on any free port. */
async function site(files: Record<string, string>, port = 0) {
	const { server, url } = await serve(await directory(files), "/lantern/", {
		port,
	});
	servers.push(server);
	return url;
}

describe("bartleby preview site", () => {
	it("serves what's in _site/ and changes nothing, even when the page has changed since", async () => {
		const cwd = await directory({
			"bartleby.toml": 'site_url = "https://suzenfylke.com/lantern"\n',
			"site/index.md": "# Lantern\n\n## Install\n",
			"_site/index.html": "<p>Changed by a script.</p>",
			"_site/docs/index.html": "<p>Docs</p>",
		});
		const before = await snapshotTree(cwd);
		const { stdout, port } = await run(cwd);
		expect(stdout).toBe(`
To see the site in _site/, open:

  Project page: http://HOST/lantern/
  Docs:         http://HOST/lantern/docs/

Press Ctrl+C to stop the server.

`);
		const response = await fetch(`http://localhost:${port}/lantern/`);
		expect(await response.text()).toBe("<p>Changed by a script.</p>");
		expect(await snapshotTree(cwd)).toEqual(before);
	});

	it("serves a site that Bartleby didn't build at /, with one link", async () => {
		const cwd = await directory({ "_site/index.html": "<p>Page</p>" });
		const { stdout, port } = await run(cwd);
		expect(stdout).toBe(`
To see the site in _site/, open:

  http://HOST/

Press Ctrl+C to stop the server.

`);
		const response = await fetch(`http://localhost:${port}/`);
		expect(await response.text()).toBe("<p>Page</p>");
	});

	it("lets other devices open the site with --host, and links to each address", async () => {
		onNetwork("192.168.1.20", "10.0.0.5");
		const cwd = await directory({
			"bartleby.toml": 'site_url = "https://suzenfylke.com/lantern"\n',
			"_site/index.html": "<p>Page</p>",
			"_site/docs/index.html": "<p>Docs</p>",
		});
		const { stdout, port } = await run(cwd, { host: true });
		expect(stdout).toBe(`
To see the site in _site/, open:

  Project page: http://HOST/lantern/
  Docs:         http://HOST/lantern/docs/

From another device on your network, open:

  Project page: http://192.168.1.20:PORT/lantern/
  Docs:         http://192.168.1.20:PORT/lantern/docs/

  Project page: http://10.0.0.5:PORT/lantern/
  Docs:         http://10.0.0.5:PORT/lantern/docs/

Press Ctrl+C to stop the server.

`);
		const response = await fetch(`http://localhost:${port}/lantern/`);
		expect(await response.text()).toBe("<p>Page</p>");
	});

	it("reports when there's no network for --host", async () => {
		onNetwork();
		const cwd = await directory({ "_site/index.html": "<p>Page</p>" });
		const { stdout } = await run(cwd, { host: true });
		expect(stdout).toBe(`
To see the site in _site/, open:

  http://HOST/

This computer isn't on a network, so other devices can't open the site.

Press Ctrl+C to stop the server.

`);
	});

	it("stops when there's no page in _site/, and prints how to make one", async () => {
		const cwd = await directory({ "_site/docs/index.html": "<p>Docs</p>" });
		expect(await cli(["preview", "site"], { cwd })).toEqual({
			code: 1,
			stdout: "",
			stderr:
				"Could not find _site/index.html: bartleby preview site shows the site in _site/.\nTo add a page with Bartleby, run bartleby add site. To build it, run bartleby build site.\n",
		});
	});
});

describe("serve", () => {
	const files = {
		"index.html": "<p>Page</p>",
		"docs/index.html": "<p>Docs</p>",
		"docs/a b.css": "p {}",
		"data.bin": "bytes",
	};

	it.each([
		["", 200, "text/html; charset=utf-8", "<p>Page</p>"],
		["?a=/b/", 200, "text/html; charset=utf-8", "<p>Page</p>"],
		["docs/", 200, "text/html; charset=utf-8", "<p>Docs</p>"],
		["docs/a%20b.css", 200, "text/css; charset=utf-8", "p {}"],
		["data.bin", 200, "application/octet-stream", "bytes"],
		["gone/", 404, "text/plain; charset=utf-8", undefined],
		["%", 404, "text/plain; charset=utf-8", undefined],
		["%00", 404, "text/plain; charset=utf-8", undefined],
	])("answers /lantern/%s with %i", async (address, status, type, body) => {
		const response = await fetch((await site(files)) + address);
		expect(response.status).toBe(status);
		expect(response.headers.get("content-type")).toBe(type);
		const text = await response.text();
		if (body !== undefined) expect(text).toBe(body);
	});

	it.each([
		["bytes=0-1", 206, "bytes 0-1/5", "by"],
		["bytes=3-", 206, "bytes 3-4/5", "es"],
		["bytes=2-99", 206, "bytes 2-4/5", "tes"],
		["bytes=-2", 206, "bytes 3-4/5", "es"],
		["bytes=9-", 200, null, "bytes"],
		["lines=1-2", 200, null, "bytes"],
	])(
		"answers a request for %s, so Safari can play a video",
		async (range, status, part, body) => {
			const response = await fetch(`${await site(files)}data.bin`, {
				headers: { Range: range },
			});
			expect(response.status).toBe(status);
			expect(response.headers.get("content-range")).toBe(part);
			expect(await response.text()).toBe(body);
		},
	);

	it.each(["gone", "docs/instal/", "docs/guides/gone/page.html?a=b", "%"])(
		"answers /lantern/%s with 404.html, as GitHub Pages does",
		async (address) => {
			const url = await site({ ...files, "404.html": "<p>No page</p>" });
			const response = await fetch(url + address);
			expect(response.status).toBe(404);
			expect(response.headers.get("content-type")).toBe(
				"text/html; charset=utf-8",
			);
			expect(await response.text()).toBe("<p>No page</p>");
		},
	);

	it("answers a missing address in plain text when there's no 404.html", async () => {
		const response = await fetch(`${await site(files)}docs/guides/gone/`);
		expect(response.status).toBe(404);
		expect(response.headers.get("content-type")).toBe(
			"text/plain; charset=utf-8",
		);
		expect(await response.text()).toBe(
			"There's nothing at /lantern/docs/guides/gone/\n",
		);
	});

	it("doesn't show 404.html for an address outside the site", async () => {
		const url = await site({ ...files, "404.html": "<p>No page</p>" });
		const response = await fetch(new URL("/docs/", url));
		expect(response.status).toBe(404);
		expect(await response.text()).toBe("There's nothing at /docs/\n");
	});

	it.each([
		["/", "/lantern/"],
		["/lantern", "/lantern/"],
		["/lantern/docs", "/lantern/docs/"],
	])("sends %s to %s, as GitHub Pages does", async (from, to) => {
		const url = new URL(from, await site(files));
		const response = await fetch(url, { redirect: "manual" });
		expect(response.status).toBe(302);
		expect(response.headers.get("location")).toBe(to);
	});

	it("serves nothing outside the directory or the page's path", async () => {
		const dir = await directory({
			"secret.txt": "no",
			"_site-old/index.html": "no",
			"_site/index.html": "yes",
		});
		const { server, url } = await serve(path.join(dir, "_site"), "/lantern/", {
			port: 0,
		});
		servers.push(server);
		for (const address of [
			"..%2fsecret.txt",
			"..%2f_site-old%2findex.html",
			"/docs/",
			"/lanterns/",
		]) {
			const response = await fetch(new URL(address, url));
			expect(response.status, address).toBe(404);
		}
	});

	it("listens on the network only when it's asked to", async () => {
		const dir = await directory(files);
		for (const network of [false, true]) {
			const { server } = await serve(dir, "/lantern/", { port: 0, network });
			servers.push(server);
			const { address } = server.address() as AddressInfo;
			// Every address is ::, or 0.0.0.0 on a computer without IPv6.
			expect(["::", "0.0.0.0"].includes(address), address).toBe(network);
		}
	});

	it("uses another port on the network if its own is taken on localhost", async () => {
		const taken = Number(new URL(await site(files)).port);
		const { server, url } = await serve(
			await directory({ "index.html": "<p>Mine</p>" }),
			"/lantern/",
			{ port: taken, network: true },
		);
		servers.push(server);
		expect(Number(new URL(url).port)).not.toBe(taken);
		expect(await (await fetch(url)).text()).toBe("<p>Mine</p>");
	});

	it("uses another port if its own is taken", async () => {
		const taken = Number(new URL(await site(files)).port);
		const url = await site(files, taken);
		expect(Number(new URL(url).port)).not.toBe(taken);
		expect((await fetch(url)).status).toBe(200);
	});
});
