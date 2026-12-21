// opentype.js 2 ships no type definitions, and @types/opentype.js covers 1.x.
// These declare only the parts Bartleby uses. The package is CommonJS, so
// it's imported as a default export.
declare module "opentype.js" {
	interface BoundingBox {
		x1: number;
		y1: number;
		x2: number;
		y2: number;
	}

	interface Path {
		getBoundingBox(): BoundingBox;
		toPathData(options?: { decimalPlaces?: number; flipY?: boolean }): string;
	}

	interface Glyph {
		getPath(x: number, y: number, fontSize: number): Path;
	}

	interface Font {
		unitsPerEm: number;
		tables: { os2?: { sCapHeight?: number } };
		hasChar(character: string): boolean;
		charToGlyph(character: string): Glyph;
		/** The text as one path, kerned, with its baseline at y. */
		getPath(text: string, x: number, y: number, fontSize: number): Path;
		getAdvanceWidth(text: string, fontSize: number): number;
	}

	const opentype: {
		parse(buffer: ArrayBuffer): Font;
	};
	export default opentype;
	export type { Font };
}
