import { describe, expect, it } from "vitest";
import {
	areCompatible,
	caretRange,
	compareVersions,
	formatPypiVersion,
	formatVersion,
	nextVersions,
	parsePypiVersion,
	parseVersion,
} from "../src/semver.js";

describe("versions", () => {
	it.each([
		["0.1.0-dev.0", "0.1.0.dev0"],
		["0.1.0-rc.2", "0.1.0rc2"],
		["10.0.1", "10.0.1"],
	])("writes %s as %s for PyPI, and reads both back", (npm, pypi) => {
		const version = parseVersion(npm);
		expect(version && formatPypiVersion(version)).toBe(pypi);
		const back = parsePypiVersion(pypi);
		expect(back && formatVersion(back)).toBe(npm);
	});

	it("reads a leading v", () => {
		const version = parseVersion("v0.1.0");
		expect(version && formatVersion(version)).toBe("0.1.0");
	});

	it.each(["0.1", "01.0.0", "0.1.0-beta.1", "0.1.0-dev", "0.1.0.dev0"])(
		"doesn't read %s",
		(text) => {
			expect(parseVersion(text)).toBeUndefined();
		},
	);

	it("orders dev versions, then candidates, then the release", () => {
		const sorted = [
			"0.2.0",
			"0.1.0-rc.10",
			"0.1.0",
			"0.1.0-dev.1",
			"0.1.0-rc.2",
			"0.1.0-dev.0",
		]
			.map((text) => parseVersion(text) ?? expect.fail(text))
			.sort(compareVersions)
			.map(formatVersion);
		expect(sorted).toEqual([
			"0.1.0-dev.0",
			"0.1.0-dev.1",
			"0.1.0-rc.2",
			"0.1.0-rc.10",
			"0.1.0",
			"0.2.0",
		]);
	});

	it.each([
		[
			"0.1.0-dev.3",
			["release 0.1.0", "candidate 0.1.0-rc.0", "dev 0.2.0-dev.0"],
		],
		["0.1.0-rc.1", ["release 0.1.0", "candidate 0.1.0-rc.2"]],
		["1.2.3", ["dev 1.3.0-dev.0", "patch 1.2.4"]],
	])("offers what comes after %s", (current, expected) => {
		const version = parseVersion(current) ?? expect.fail(current);
		expect(
			nextVersions(version).map(
				(next) => `${next.kind} ${formatVersion(next.version)}`,
			),
		).toEqual(expected);
	});

	it.each([
		["0.2.0-dev.1", "^0.2.0"],
		["0.2.0-rc.0", "^0.2.0"],
		["0.2.3", "^0.2.0"],
		["1.4.0", "^1.4.0"],
	])("gives %s the range %s", (text, range) => {
		const version = parseVersion(text) ?? expect.fail(text);
		expect(caretRange(version)).toBe(range);
	});

	it.each([
		["0.2.0", "0.2.3", true],
		["0.2.0", "0.3.0", false],
		["0.9.0", "1.0.0", false],
		["1.0.0", "1.4.2", true],
		["1.4.0", "2.0.0", false],
	])("compares %s and %s for compatibility: %s", (a, b, compatible) => {
		const earlier = parseVersion(a) ?? expect.fail(a);
		const later = parseVersion(b) ?? expect.fail(b);
		expect(areCompatible(earlier, later)).toBe(compatible);
	});
});
