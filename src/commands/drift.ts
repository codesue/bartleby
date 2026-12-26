// What bartleby check finds when a project's own files don't agree:
// package.json, pyproject.toml, the license file, and bartleby.toml each hold
// some of the same values. A version or repository that would stop a release is
// a problem, and so is a missing lockfile. Anything else is a difference,
// because it can be deliberate.
import path from "node:path";
import { CONFIG_FILE, type ProjectConfig, textSetting } from "../config.js";
import { type PackageDetails, packageDetails } from "../details.js";
import { BartlebyError } from "../errors.js";
import { exists } from "../files.js";
import { packageRepositoryName, repositoryName } from "../github.js";
import { savedAddress } from "../inputs.js";
import {
	licenseByName,
	licenseInFile,
	projectLicense,
	savedLicense,
	showsLicense,
} from "../license.js";
import { checks, listWords, type Problem } from "../messages.js";
import { savedTopics, topicsFromKeywords } from "../topics.js";
import {
	projectVersion,
	readPackageJson,
	readVersionFiles,
} from "../versions.js";
import {
	PUBLISH_WORKFLOW,
	publishWorkflowRegistries,
	publishWorkflowRunsNpmCi,
} from "../workflows.js";

/**
 * The version problem that would stop bartleby release: files that disagree,
 * or a version in a form it can't read. A project with no version yet has no
 * problem.
 */
async function versionProblems(
	root: string,
	config: ProjectConfig,
): Promise<Problem[]> {
	if ((await projectVersion(root, config)) === undefined) return [];
	try {
		await readVersionFiles(root, config);
		return [];
	} catch (error) {
		if (!(error instanceof BartlebyError)) throw error;
		return [{ what: `${error.what}: ${error.why}.`, fix: error.next }];
	}
}

/**
 * A repository in package.json that would stop publish.yml from publishing to
 * npm, which checks it against the GitHub repository the workflow runs in.
 * npm never publishes a private package, so it doesn't matter there.
 */
async function repositoryProblems(
	root: string,
	config: ProjectConfig,
): Promise<Problem[]> {
	const manifest = (await readPackageJson(root))?.data;
	if (!manifest || manifest.private === true) return [];
	if (!(await publishWorkflowRegistries(root)).includes("npm")) return [];
	const repository = savedAddress(config, "repository");
	const name = repository && repositoryName(repository);
	if (!name) return [];

	const { written, name: packageName } = packageRepositoryName(
		manifest.repository,
	);
	if (written === undefined)
		return [checks.noPackageRepository(PUBLISH_WORKFLOW, name)];
	if (packageName === name) return [];
	return [
		checks.otherPackageRepository(
			written,
			CONFIG_FILE,
			repository,
			PUBLISH_WORKFLOW,
		),
	];
}

/**
 * A missing lockfile, when publish.yml runs npm ci, which installs only from
 * one. As with the repository, it doesn't matter in a private package.
 */
async function lockfileProblems(root: string): Promise<Problem[]> {
	const manifest = (await readPackageJson(root))?.data;
	if (!manifest || manifest.private === true) return [];
	if (!(await publishWorkflowRunsNpmCi(root))) return [];
	for (const file of ["package-lock.json", "npm-shrinkwrap.json"])
		if (await exists(path.join(root, file))) return [];
	return [checks.noLockfile(PUBLISH_WORKFLOW)];
}

/** What in the project's own files would stop a release. */
export async function releaseProblems(
	root: string,
	config: ProjectConfig,
): Promise<Problem[]> {
	return [
		...(await versionProblems(root, config)),
		...(await repositoryProblems(root, config)),
		...(await lockfileProblems(root)),
	];
}

/** How one package file's keywords differ from the saved topics, or undefined if they match. */
function keywordDifference(
	file: string,
	keywords: string[],
	topics: string[],
): string | undefined {
	const asTopics = topicsFromKeywords(keywords);
	const onlyKeywords = asTopics.filter((topic) => !topics.includes(topic));
	const onlyTopics = topics.filter((topic) => !asTopics.includes(topic));
	if (onlyKeywords.length === 0 && onlyTopics.length === 0) return undefined;
	return checks.differentKeywords(file, onlyKeywords, CONFIG_FILE, onlyTopics);
}

/** How one package file differs from the project's settings and license. */
async function packageDifferences(
	{ file, description, authors, license, keywords }: PackageDetails,
	root: string,
	config: ProjectConfig,
): Promise<string[]> {
	const lines: string[] = [];
	const tagline = textSetting(config, "tagline");
	if (description && tagline && description !== tagline)
		lines.push(
			checks.differentTagline(file, description, CONFIG_FILE, tagline),
		);

	const author = textSetting(config, "author");
	if (authors.length > 0 && author && !authors.includes(author))
		lines.push(
			checks.differentValue(
				"author",
				file,
				listWords(authors),
				CONFIG_FILE,
				author,
			),
		);

	const own = await projectLicense(config, root);
	if (license && own && !showsLicense(license, own)) {
		// Without a license file, the license comes from bartleby.toml.
		const inFile = await licenseInFile(root);
		const source = inFile?.file ?? CONFIG_FILE;
		const id = licenseByName(own.title)?.id ?? own.title;
		lines.push(checks.differentValue("license", file, license, source, id));
	}

	const topics = savedTopics(config);
	if (keywords && topics && topics.length > 0) {
		const difference = keywordDifference(file, keywords, topics);
		if (difference) lines.push(difference);
	}
	return lines;
}

/** How the license file differs from the license setting, or undefined if they match or one is missing. */
async function licenseDifference(
	root: string,
	config: ProjectConfig,
): Promise<string | undefined> {
	const saved = savedLicense(config);
	const inFile = await licenseInFile(root);
	if (!saved || !inFile || inFile.title === saved.title) return undefined;
	const { file, title } = inFile;
	const known = licenseByName(title);
	if (!known)
		return checks.otherLicense(CONFIG_FILE, saved.id, file, saved.title);
	return checks.differentValue(
		"license",
		file,
		known.id,
		CONFIG_FILE,
		saved.id,
	);
}

/**
 * How the license file differs from bartleby.toml, and how package.json and
 * pyproject.toml differ from both. Compares only the values that both sides
 * have.
 */
export async function fileDifferences(
	root: string,
	config: ProjectConfig,
): Promise<string[]> {
	const lines: string[] = [];
	const license = await licenseDifference(root, config);
	if (license) lines.push(license);
	for (const details of await packageDetails(root))
		lines.push(...(await packageDifferences(details, root, config)));
	return lines;
}
