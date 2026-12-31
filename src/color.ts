import type { WriteStream } from "node:tty";

type ColorStream = Pick<WriteStream, "getColorDepth">;

/** The code that starts green text. clack uses it for the current choice and for finished questions. */
const GREEN = "\x1b[32m";

/**
 * Whether the terminal can show any hex color. False with NO_COLOR. In macOS's
 * Terminal, Node counts only 256 colors, so COLORTERM decides.
 */
export function showsHexColors(
	stream: ColorStream,
	env: NodeJS.ProcessEnv = process.env,
): boolean {
	const depth = stream.getColorDepth(env);
	if (depth === 24) return true;
	return depth > 1 && env.COLORTERM === "truecolor";
}

/** A small block of a #rrggbb color. */
export function colorTile(hex: string): string {
	const [r, g, b] = [1, 3, 5].map((start) =>
		Number.parseInt(hex.slice(start, start + 2), 16),
	);
	return `\x1b[48;2;${r};${g};${b}m   \x1b[49m`;
}

/** The same stream, with green text in the terminal's usual text color. clack has no setting for its colors. */
export function withoutGreen(stream: WriteStream): WriteStream {
	const write = (chunk: string | Uint8Array, ...rest: never[]) =>
		stream.write(
			typeof chunk === "string" ? chunk.replaceAll(GREEN, "") : chunk,
			...rest,
		);
	return new Proxy(stream, {
		get(target, key) {
			if (key === "write") return write;
			const value = Reflect.get(target, key);
			return typeof value === "function" ? value.bind(target) : value;
		},
	});
}
