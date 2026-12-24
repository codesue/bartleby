// The versions Bartleby writes: a dev version during development, release
// candidates for testing, then the release. npm and PyPI write them differently.

/** dev comes before rc, and both come before the release itself. */
const STAGES = ["dev", "rc", "release"] as const;
export type Stage = (typeof STAGES)[number];

export interface Version {
	major: number;
	minor: number;
	patch: number;
	stage: Stage;
	/** The N in -dev.N or -rc.N. 0 for a release. */
	number: number;
}

const NUMBER = "(0|[1-9]\\d*)";
const CORE = `${NUMBER}\\.${NUMBER}\\.${NUMBER}`;
const NPM = new RegExp(`^v?${CORE}(?:-(dev|rc)\\.${NUMBER})?$`);
const PYPI = new RegExp(`^v?${CORE}(?:(\\.dev|rc)${NUMBER})?$`);

function fromMatch(match: RegExpExecArray | null): Version | undefined {
	if (!match) return undefined;
	const [, major, minor, patch, stage, number] = match;
	let parsed: Stage = "release";
	if (stage === "dev" || stage === ".dev") parsed = "dev";
	if (stage === "rc") parsed = "rc";
	return {
		major: Number(major),
		minor: Number(minor),
		patch: Number(patch),
		stage: parsed,
		number: Number(number ?? 0),
	};
}

/** Reads 0.1.0, 0.1.0-dev.0, or 0.1.0-rc.0, with or without a leading v. */
export function parseVersion(text: string): Version | undefined {
	return fromMatch(NPM.exec(text.trim()));
}

/** Reads PyPI's forms: 0.1.0, 0.1.0.dev0, or 0.1.0rc0. */
export function parsePypiVersion(text: string): Version | undefined {
	return fromMatch(PYPI.exec(text.trim()));
}

/** npm's form, which Bartleby uses everywhere but pyproject.toml: 0.1.0-dev.0. */
export function formatVersion(version: Version): string {
	const core = `${version.major}.${version.minor}.${version.patch}`;
	if (version.stage === "release") return core;
	return `${core}-${version.stage}.${version.number}`;
}

/** The release branch for a version, such as release/0.1 for 0.1.2. */
export function releaseBranch(version: Version): string {
	return `release/${version.major}.${version.minor}`;
}

/** PyPI's form: 0.1.0.dev0, 0.1.0rc0, or 0.1.0. */
export function formatPypiVersion(version: Version): string {
	const core = `${version.major}.${version.minor}.${version.patch}`;
	if (version.stage === "dev") return `${core}.dev${version.number}`;
	if (version.stage === "rc") return `${core}rc${version.number}`;
	return core;
}

/** Negative when `a` comes before `b`, positive when after, 0 when they're the same. */
export function compareVersions(a: Version, b: Version): number {
	const order = (v: Version) => [
		v.major,
		v.minor,
		v.patch,
		STAGES.indexOf(v.stage),
		v.number,
	];
	const left = order(a);
	const right = order(b);
	for (let i = 0; i < left.length; i++) {
		const difference = (left[i] ?? 0) - (right[i] ?? 0);
		if (difference !== 0) return difference;
	}
	return 0;
}

export interface NextVersion {
	version: Version;
	/** Which choice this is, such as "the release" or "patch". */
	kind: "dev" | "release" | "candidate" | "patch";
}

/**
 * The versions `bartleby release` offers after `current`. From a candidate:
 * the release and the next candidate. From a dev version: those, then the
 * next minor version's first dev version, for main once a release branch
 * has its release. From a release: that dev version first, for main, then
 * the next patch, for the release branch. A release branch holds one minor
 * version, so it never goes on to the next minor or major release.
 */
export function nextVersions(current: Version): NextVersion[] {
	const { major, minor, patch } = current;
	const nextDev: NextVersion = {
		kind: "dev",
		version: { major, minor: minor + 1, patch: 0, stage: "dev", number: 0 },
	};
	if (current.stage === "release") {
		return [
			nextDev,
			{
				kind: "patch",
				version: {
					major,
					minor,
					patch: patch + 1,
					stage: "release",
					number: 0,
				},
			},
		];
	}
	const candidate = current.stage === "rc" ? current.number + 1 : 0;
	const choices: NextVersion[] = [
		{
			kind: "release",
			version: { major, minor, patch, stage: "release", number: 0 },
		},
		{
			kind: "candidate",
			version: { major, minor, patch, stage: "rc", number: candidate },
		},
	];
	if (current.stage === "dev") choices.push(nextDev);
	return choices;
}

/**
 * The npm range for `version`'s minor version, such as ^0.2.0 for 0.2.0,
 * 0.2.3, or 0.2.0-dev.1. It holds that release and every later one npm treats
 * as compatible, but no dev versions or candidates.
 */
export function caretRange(version: Version): string {
	return `^${version.major}.${version.minor}.0`;
}

/**
 * True if npm treats the two versions as compatible, so the earlier one's
 * range includes the later one. Before 1.0, they must share a minor version.
 * From 1.0, they only need to share a major version.
 */
export function areCompatible(a: Version, b: Version): boolean {
	if (a.major !== b.major) return false;
	if (a.major === 0) return a.minor === b.minor;
	return true;
}
