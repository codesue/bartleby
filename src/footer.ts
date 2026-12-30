// The links in the site's footer, from footer_links in bartleby.toml. People
// can't open a private repository, so a link to GitHub is there only if the
// project asks for it.
import path from "node:path";
import { CHANGELOG_FILE } from "./changelog.js";
import { CONFIG_FILE, listSetting, type ProjectConfig } from "./config.js";
import { exists } from "./files.js";
import { fileLink, repositoryPage } from "./github.js";
import { errors, listWords } from "./messages.js";

export const FOOTER_LINKS = ["docs", "code", "changelog", "issues"] as const;
export type FooterLinkName = (typeof FOOTER_LINKS)[number];

/** How the footer shows each link. */
const LABELS: Record<FooterLinkName, string> = {
	docs: "Docs",
	code: "Code",
	changelog: "Changelog",
	issues: "Issues",
};

/** A link in the footer. `href` starts from the project page if `onSite` is true. */
export interface FooterLink {
	label: string;
	href: string;
	onSite: boolean;
}

function isFooterLink(value: string): value is FooterLinkName {
	return (FOOTER_LINKS as readonly string[]).includes(value);
}

/** The links in footer_links, in its order and without repeats, or only the docs if it's missing. */
function savedFooterLinks(config: ProjectConfig): FooterLinkName[] {
	const saved = listSetting(config, "footer_links");
	if (saved === undefined) return ["docs"];
	const unknown = saved.find((name) => !isFooterLink(name));
	if (unknown !== undefined)
		throw errors.unknownFooterLink(
			CONFIG_FILE,
			unknown,
			listWords([...FOOTER_LINKS]),
		);
	return [...new Set(saved as FooterLinkName[])];
}

/**
 * The footer's links for the project in `root`. Leaves out one with nowhere to
 * go: the docs or changelog of a project without them, or the changelog or
 * issues of a repository that isn't on GitHub, where they could be anywhere.
 */
export async function footerLinks(
	root: string,
	config: ProjectConfig,
	repository: string,
	docs: string | undefined,
): Promise<FooterLink[]> {
	const github = repositoryPage(repository);
	const hasChangelog = await exists(path.join(root, CHANGELOG_FILE));
	const addresses: Record<FooterLinkName, string | undefined> = {
		docs,
		code: github ?? repository,
		changelog: hasChangelog
			? fileLink(repository, CHANGELOG_FILE, "blob")
			: undefined,
		issues: github && `${github}/issues`,
	};
	return savedFooterLinks(config).flatMap((name) => {
		const href = addresses[name];
		if (!href) return [];
		return [{ label: LABELS[name], href, onSite: name === "docs" }];
	});
}
