// Reads the 8-bit RGBA PNGs resvg writes, so tests can check their pixels.
import { inflateSync } from "node:zlib";

export interface Image {
	width: number;
	height: number;
	/** RGBA at (x, y), each 0 to 255. */
	pixel(x: number, y: number): [number, number, number, number];
}

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function readPng(bytes: Uint8Array): Image {
	const png = Buffer.from(bytes);
	if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error("Not a PNG.");
	let width = 0;
	let height = 0;
	const data: Buffer[] = [];
	for (let at = 8; at < png.length; ) {
		const length = png.readUInt32BE(at);
		const type = png.toString("latin1", at + 4, at + 8);
		const body = png.subarray(at + 8, at + 8 + length);
		if (type === "IHDR") {
			width = body.readUInt32BE(0);
			height = body.readUInt32BE(4);
			const [depth, color, , , interlace] = body.subarray(8, 13);
			if (depth !== 8 || color !== 6 || interlace !== 0)
				throw new Error("Only 8-bit RGBA, non-interlaced PNGs are read.");
		}
		if (type === "IDAT") data.push(body);
		at += 12 + length;
	}

	const raw = inflateSync(Buffer.concat(data));
	const stride = width * 4;
	const pixels = Buffer.alloc(stride * height);
	for (let y = 0; y < height; y++) {
		const filter = raw[y * (stride + 1)];
		const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
		for (let i = 0; i < stride; i++) {
			const left = i >= 4 ? (pixels[y * stride + i - 4] ?? 0) : 0;
			const up = y > 0 ? (pixels[(y - 1) * stride + i] ?? 0) : 0;
			const upLeft =
				y > 0 && i >= 4 ? (pixels[(y - 1) * stride + i - 4] ?? 0) : 0;
			let predictor = 0;
			if (filter === 1) predictor = left;
			else if (filter === 2) predictor = up;
			else if (filter === 3) predictor = Math.floor((left + up) / 2);
			else if (filter === 4) {
				const p = left + up - upLeft;
				const [a, b, c] = [left, up, upLeft].map((v) => Math.abs(p - v));
				predictor =
					(a ?? 0) <= (b ?? 0) && (a ?? 0) <= (c ?? 0)
						? left
						: (b ?? 0) <= (c ?? 0)
							? up
							: upLeft;
			}
			pixels[y * stride + i] = ((line[i] ?? 0) + predictor) & 0xff;
		}
	}

	return {
		width,
		height,
		pixel(x, y) {
			const at = y * stride + x * 4;
			return [
				pixels[at] ?? 0,
				pixels[at + 1] ?? 0,
				pixels[at + 2] ?? 0,
				pixels[at + 3] ?? 0,
			];
		},
	};
}
