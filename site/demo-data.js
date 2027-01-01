// Written by scripts/demo-data.ts. Don't edit it: run npm run demo:record instead.
window.BARTLEBY_DEMO = {
	"new": {
		"plain": {
			"files": {
				"done": [
					"Wrote %name%/README.md",
					"Wrote %name%/CHANGELOG.md",
					"Wrote %name%/RELEASING.md",
					"Wrote %name%/docs/index.md",
					"Wrote %name%/site/index.md",
					"Wrote %name%/.github/workflows/pages.yml",
					"Wrote %name%/.github/ISSUE_TEMPLATE/bug.md",
					"Wrote %name%/.github/ISSUE_TEMPLATE/idea.md",
					"Wrote %name%/.github/PULL_REQUEST_TEMPLATE.md",
					"Wrote %name%/.github/dependabot.yml",
					"Wrote %name%/.github/SECURITY.md",
					"Wrote %name%/.gitignore",
					"Wrote %name%/bartleby.toml (saves name, tagline, author, author_website, repository, site_url, initial, accent, docs_directory, registries, topics, and version)",
					"Wrote %name%/.bartleby/next-steps/setup.md",
					"Wrote %name%/.bartleby/.gitignore"
				],
				"dryRun": [
					"Would write %name%/README.md (new)",
					"Would write %name%/CHANGELOG.md (new)",
					"Would write %name%/RELEASING.md (new)",
					"Would write %name%/docs/index.md (new)",
					"Would write %name%/site/index.md (new)",
					"Would write %name%/.github/workflows/pages.yml (new)",
					"Would write %name%/.github/ISSUE_TEMPLATE/bug.md (new)",
					"Would write %name%/.github/ISSUE_TEMPLATE/idea.md (new)",
					"Would write %name%/.github/PULL_REQUEST_TEMPLATE.md (new)",
					"Would write %name%/.github/dependabot.yml (new)",
					"Would write %name%/.github/SECURITY.md (new)",
					"Would write %name%/.gitignore (new)",
					"Would write %name%/bartleby.toml (new; saves name, tagline, author, author_website, repository, site_url, initial, accent, docs_directory, registries, topics, and version)",
					"Would write %name%/.bartleby/next-steps/setup.md (new)",
					"Would write %name%/.bartleby/.gitignore (new)"
				]
			},
			"notes": {
				"done": [
					"",
					"Next, start a git repository and commit the new files:",
					"  cd %path%",
					"  git init -b main",
					"  git add .",
					"  git commit -m \"chore: start the project\"",
					"",
					"Then create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:",
					"  gh repo create codesue/demo --private --source . --push",
					"  gh repo edit codesue/demo --description %description% --homepage https://codesue.github.io/demo/",
					"",
					"If the repository is on GitHub already, run these instead of gh repo create:",
					"  git remote add origin https://github.com/codesue/demo.git",
					"  git push -u origin main",
					"",
					"After you commit the workflows, lock each action in them to an exact version:",
					"  gh extension install github/gh-actions-lock",
					"  gh actions-lock",
					"  git add .github/workflows",
					"  git commit -m \"chore: lock the actions\"",
					"",
					"To learn more about locking actions:",
					"  https://codesue.github.io/bartleby/docs/locking-actions/",
					"",
					"Before you publish the docs, write the first page in docs/index.md. Describe what %name% does, how to install it, and how to try it. Then list your other pages under Contents.",
					"",
					"To learn more about writing docs:",
					"  https://codesue.github.io/bartleby/docs/docs-site/",
					"",
					"To link to the docs from the project page, add a Docs section to site/index.md, or remove the comment marks around the one that's there:",
					"  ## Docs",
					"",
					"  - [Getting started](../docs/index.md): Install it and try it.",
					"",
					"To preview the page and docs locally, run:",
					"  bartleby build site",
					"  bartleby preview site",
					"",
					"Before you publish the page, change these in the repository's Settings:",
					"  Under Pages, set Source to GitHub Actions.",
					"  Under Environments, open github-pages and add a deployment tag rule for v*, so a version tag can publish the page.",
					"  In github-pages, also add a branch rule for release/*, so you can republish the page from a release branch.",
					"",
					"To change them with the gh CLI instead:",
					"  https://codesue.github.io/bartleby/docs/github-pages/",
					"",
					"After the repository is public, turn on private vulnerability reporting, so people can use the form that .github/SECURITY.md links to:",
					"  gh api -X PUT repos/codesue/demo/private-vulnerability-reporting",
					"",
					"To learn what to check before you make the repository public, and what else to do after:",
					"  https://codesue.github.io/bartleby/docs/going-public/",
					"",
					"These steps are also in %name%/.bartleby/next-steps/setup.md, in case you want to finish later."
				],
				"dryRun": []
			},
			"contents": [
				{
					"path": "README.md",
					"text": "# %name%\n\n%tagline%\n\n<!-- Describe the project in two or three sentences: what it does, who it's for, and why you made it. -->\n\n## Install\n\n<!-- How to install it, with the command in a sh code block. Add a sentence on requirements, if there are any. -->\n\n## Usage\n\n<!-- Start with the smallest real example in a sh code block, then say what it did. Add more as ### subheadings. -->\n\n## Contributing\n\nI'm not accepting pull requests for this project. It intentionally has no license, so I can't take in outside code. If you've found a bug or have an idea, please open an issue instead.\n\n## Copyright\n\nCopyright © %year% Suzen Fylke. All rights reserved.\n\nThis project intentionally does not have a license. You can read the code, but I haven't given permission to copy, change, or redistribute it.\n"
				},
				{
					"path": "CHANGELOG.md",
					"text": "# Changelog\n\nAll notable changes to %name% are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).\n\n## Unreleased\n"
				},
				{
					"path": "RELEASING.md",
					"text": "# Releasing\n\nHow to release a new version of %name%.\n\nWe cut releases from a release branch, one for each minor version, such as `release/0.1`. The release candidates, the release commit, and the tag live there, so main never holds a release version. We land changes on main first and cherry-pick them onto the release branch.\n\n`bartleby release` prints the git commands for each step, including the ones for the release branch. Bartleby doesn't run them for you.\n\n## List what changed\n\nOn main, list what changed since the last version under Unreleased in `CHANGELOG.md`.\n\nWrite one line for each change people will notice, and fold small fixes into the change they belong to. You can start with a sentence or two that sum up the release. The release notes keep the whole section, and drafts about the release start with that summary.\n\n## Optional: Test a release candidate\n\nOn main, set the first candidate's version and write its release notes:\n\n```sh\nbartleby release 0.1.0-rc.0\n```\n\nReplace `0.1.0-rc.0` with the candidate's version. `bartleby release` leaves what's under Unreleased where it is, and adds a line to the release notes that this is a candidate. Run the commands it prints: they start the release branch, commit, and push it.\n\nTo fix what you find, fix it on main, then cherry-pick the fix onto the release branch and set the next candidate's version:\n\n```sh\ngit switch release/0.1\ngit cherry-pick COMMIT\nbartleby release 0.1.0-rc.1\n```\n\nReplace `COMMIT` with the fix's commit on main. Then run the commands `bartleby release` prints.\n\n## Set the version\n\n```sh\nbartleby release\n```\n\nRun `bartleby release` on the release branch, or on main if you didn't test a candidate. It asks which version to release and sets it in the project's files. In `CHANGELOG.md`, it moves what's under Unreleased into a section for the release. It writes the release notes to `.bartleby/drafts/`, and saves the steps it prints in `.bartleby/next-steps/`.\n\n## Commit, tag, and publish\n\nCheck the release notes, then run the commands `bartleby release` printed: commit, tag, push, publish, and create the GitHub release. The GitHub release comes last, so people can install the version when they read its notes. If you started on main, the commands start the release branch first. If a workflow in `.github/workflows/` publishes the release, `bartleby release` prints which one. It also prints the commands to publish by hand, for when the workflow can't.\n\n## Bring the release into main\n\nMain needs the release's changelog section, but not its version. Run the last commands `bartleby release` printed. They switch to main, take the release commit without committing it, and keep main's version files. The last one sets the next dev version, such as 0.2.0-dev.0. Then run the commands `bartleby release` prints for the dev version, which commit the changelog section with it.\n\nIf git reports a conflict in a version file, such as `package.json`, keep going: the `git restore` command resolves it.\n\nBefore you commit, check `CHANGELOG.md`, even if it doesn't conflict. If main gained entries meanwhile, git can put them under the release. Keep main's new entries under Unreleased and the release's section below them, holding only what the release shipped.\n\n## Optional: Announce the release\n\nDraft a microblog post and a newsletter:\n\n```sh\nbartleby draft microblog release --release-version VERSION\nbartleby draft newsletter release --release-version VERSION\n```\n\nFor a blog post, such as a launch post:\n\n```sh\nbartleby draft post release --release-version VERSION\n```\n\nReplace `VERSION` with the version you released, such as `0.1.0`. Finish the drafts, then post and send them yourself.\n\n## Release a patch\n\nFor a fix to 0.1, such as 0.1.1, fix the bug on main, with its changelog entry under Unreleased. Then pick the fix onto the release branch:\n\n```sh\ngit switch release/0.1\ngit cherry-pick COMMIT\n```\n\nReplace `COMMIT` with the fix's commit on main. If `CHANGELOG.md` conflicts, keep only the fix's entry under Unreleased.\n\nThen release 0.1.1 from [Set the version](#set-the-version), and bring it into main. For a patch, main keeps its dev version, so `bartleby release` prints the commit instead of setting the next dev version.\n\n## Republish the page\n\nIf the Pages workflow publishes the project's page, pushing a version tag publishes it. To publish a page fix between releases, cherry-pick it onto the release branch. Then run the Pages workflow from the **Actions** tab, and choose the release branch. Don't run it from main: main's page would show the next dev version.\n\nBefore the first time, in the repository's **Settings**, under **Environments**, open **github-pages** and add a branch rule for `release/*`. To add it from the command line instead, see [Set up GitHub Pages with the gh CLI](https://codesue.github.io/bartleby/docs/github-pages/).\n\nIf the site is on another host, pushing a tag doesn't publish it. [Publish the site on another host](https://github.com/codesue/bartleby/blob/main/docs/dev/other-hosts.md) has the steps.\n"
				},
				{
					"path": "docs/index.md",
					"text": "# Get started with %name%\n\n<!-- Describe the project in a sentence or two, for people who come to the docs first. -->\n\n## Install %name%\n\n<!-- How to install it, with the command in a sh code block. Add a sentence on requirements, if there are any. -->\n\n## Try it\n\n<!-- Start with the smallest real example in a sh code block, then say what it did. -->\n\n<!-- When you add another page, remove the comment marks around this section and list the page here. The site has only the pages listed here, and shows them as a menu. To group them, use ### headings. -->\n\n<!--\n## Contents\n\n### Guides\n\n- [PAGE_TITLE](PAGE_FILE.md)\n-->\n"
				},
				{
					"path": "site/index.md",
					"text": "# %name%\n\n<!-- Describe the project in two or three sentences: what it does, who it's for, and why you made it. -->\n\n<!-- bartleby build site turns this file into _site/index.html. The tagline from bartleby.toml goes under the title, and each ## heading starts a section with the heading as its label. -->\n\n<!-- Add a demo where it helps most, in its own section or under Usage. It can be a command and its output in a sh code block, a screenshot, or HTML for a live demo. To make a demo span the whole page, give its HTML element the class wide-figure, as in <figure class=\"wide-figure\">. -->\n\n<!-- Keep a demo's files, such as demo.js or images, in site/ next to this page. To load a script or stylesheet in the page's <head>, put its HTML in site/head.html. -->\n\n## Install\n\n<!-- How to install it, with the command in a sh code block. Add a sentence on requirements, if there are any. -->\n\n## Usage\n\n<!-- Start with the smallest real example in a sh code block, then say what it did. -->\n\n<!-- When the project has a docs site, remove the comment marks around this section. List the guides people look up most, each with a link, a colon, and a short description. -->\n\n<!--\n## Docs\n\n- [Getting started](../docs/index.md): Install it and try it.\n- [GUIDE_TITLE](../docs/GUIDE.md): GUIDE_DESCRIPTION\n-->\n\n<!-- When the first post about %name% is live, remove the comment marks around this section. List every post, newest first. -->\n\n<!--\n## Writing\n\nI write about %name% as I build it.\n\n- [POST_TITLE](POST_URL)\n-->\n"
				},
				{
					"path": ".github/workflows/pages.yml",
					"text": "# Builds site/ with the newest Bartleby release in %range% and publishes it with GitHub Pages.\n# It runs when you push a version tag such as v0.1.0, or from the Actions tab.\n#\n# Before the first run, change these in the repository's Settings:\n# - Under Pages, set Source to GitHub Actions.\n# - Under Environments, open github-pages and add a deployment tag rule for v*.\n# - To run it from a release branch, also add a branch rule for release/* there.\n#\n# To change them with the gh CLI instead:\n# https://codesue.github.io/bartleby/docs/github-pages/\nname: Pages\n\non:\n  push:\n    tags:\n      - \"v*\"\n  workflow_dispatch:\n\npermissions:\n  contents: read\n\n# One publish at a time, and a newer run waits rather than cancels.\nconcurrency:\n  group: pages\n  cancel-in-progress: false\n\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v7\n      - uses: actions/setup-node@v7\n        with:\n          node-version: 24\n      # If a demo has its own build step, replace the npx line with your own steps, such\n      # as npm ci and then npm run site. bartleby check doesn't compare a workflow that\n      # runs your script.\n      #\n      # In that script, build the demo into a directory in site/ that git ignores. Then\n      # run bartleby build site, which copies the demo into _site/. If the script has to\n      # add files to _site/ itself, delete _site/, run bartleby build site, and then add\n      # them.\n      - run: npx --yes @codesue/bartleby@%range% build site\n      - uses: actions/upload-pages-artifact@v5\n        with:\n          path: _site\n\n  # Only this job can publish the page, so the code that builds it can't.\n  deploy:\n    needs: build\n    runs-on: ubuntu-latest\n    permissions:\n      pages: write\n      id-token: write\n    environment:\n      name: github-pages\n      url: ${{ steps.deployment.outputs.page_url }}\n    steps:\n      - id: deployment\n        uses: actions/deploy-pages@v5\n"
				},
				{
					"path": ".github/ISSUE_TEMPLATE/bug.md",
					"text": "---\nname: Bug report\nabout: Something doesn't work as documented.\nlabels: bug\n---\n\n<!-- What did you do, what did you expect, and what happened instead? Paste any error message in full, and say which version and operating system you used. -->\n"
				},
				{
					"path": ".github/ISSUE_TEMPLATE/idea.md",
					"text": "---\nname: Idea\nabout: Suggest a change or a new feature.\nlabels: enhancement\n---\n\n<!-- What would you like it to do, and what would you use it for? If you work around it today, say how. -->\n"
				},
				{
					"path": ".github/PULL_REQUEST_TEMPLATE.md",
					"text": "<!-- I'm not accepting pull requests for this project. It intentionally has no license, so I can't take in outside code. If you've found a bug or have an idea, please open an issue instead. -->\n"
				},
				{
					"path": ".github/dependabot.yml",
					"text": "# Opens pull requests that keep dependencies up to date.\nversion: 2\nupdates:\n  - package-ecosystem: github-actions\n    directory: /\n    schedule:\n      interval: weekly\n"
				},
				{
					"path": ".github/SECURITY.md",
					"text": "# Security\n\nPlease don't open a public issue for a security problem. [Report it privately on GitHub](https://github.com/codesue/demo/security/advisories/new) instead.\n\nOnly the latest version gets security fixes.\n\n<!-- What counts as a security problem in this project? Say what someone could do that they shouldn't be able to. -->\n"
				},
				{
					"path": ".gitignore",
					"text": "# The project page, built by bartleby build site.\n_site/\n"
				},
				{
					"path": "bartleby.toml",
					"text": "# Bartleby's settings for this project. Commands read their defaults from here.\n# Other files repeat some of these values, such as the README, icons, and social preview.\n# To change a setting everywhere, follow the steps in\n# https://codesue.github.io/bartleby/docs/settings/#change-a-setting\n# Then check the project:\n#   npx @codesue/bartleby check\n\nname = \"%name%\"\ntagline = \"%tagline%\"\nauthor = \"Suzen Fylke\"\nauthor_website = \"https://suzenfylke.com\"\nrepository = \"https://github.com/codesue/demo\"\nsite_url = \"https://codesue.github.io/demo/\"\ninitial = \"%initial%\"\naccent = \"%accent%\"\ndocs_directory = \"docs\"\nregistries = []\ntopics = []\nversion = \"0.1.0-dev.0\"\n"
				},
				{
					"path": ".bartleby/next-steps/setup.md",
					"text": "# Next steps for this project\n\nThese steps are from `bartleby new`. Bartleby doesn't run them, or keep track of the ones you've done.\n\nNext, start a git repository and commit the new files:\n\n```sh\ncd %path%\ngit init -b main\ngit add .\ngit commit -m \"chore: start the project\"\n```\n\nThen create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:\n\n```sh\ngh repo create codesue/demo --private --source . --push\ngh repo edit codesue/demo --description %description% --homepage https://codesue.github.io/demo/\n```\n\nIf the repository is on GitHub already, run these instead of gh repo create:\n\n```sh\ngit remote add origin https://github.com/codesue/demo.git\ngit push -u origin main\n```\n\nAfter you commit the workflows, lock each action in them to an exact version:\n\n```sh\ngh extension install github/gh-actions-lock\ngh actions-lock\ngit add .github/workflows\ngit commit -m \"chore: lock the actions\"\n```\n\nTo learn more about locking actions:\n\n<https://codesue.github.io/bartleby/docs/locking-actions/>\n\nBefore you publish the docs, write the first page in docs/index.md. Describe what %name% does, how to install it, and how to try it. Then list your other pages under Contents.\n\nTo learn more about writing docs:\n\n<https://codesue.github.io/bartleby/docs/docs-site/>\n\nTo link to the docs from the project page, add a Docs section to site/index.md, or remove the comment marks around the one that's there:\n\n```md\n## Docs\n\n- [Getting started](../docs/index.md): Install it and try it.\n```\n\nTo preview the page and docs locally, run:\n\n```sh\nbartleby build site\nbartleby preview site\n```\n\nBefore you publish the page, change these in the repository's Settings:\n\n- Under Pages, set Source to GitHub Actions.\n- Under Environments, open github-pages and add a deployment tag rule for v*, so a version tag can publish the page.\n- In github-pages, also add a branch rule for release/*, so you can republish the page from a release branch.\n\nTo change them with the gh CLI instead:\n\n<https://codesue.github.io/bartleby/docs/github-pages/>\n\nAfter the repository is public, turn on private vulnerability reporting, so people can use the form that .github/SECURITY.md links to:\n\n```sh\ngh api -X PUT repos/codesue/demo/private-vulnerability-reporting\n```\n\nTo learn what to check before you make the repository public, and what else to do after:\n\n<https://codesue.github.io/bartleby/docs/going-public/>\n"
				},
				{
					"path": ".bartleby/.gitignore",
					"text": "# Bartleby's drafts stay out of git.\n*\n"
				}
			],
			"readme": "<h1>%name%</h1>\n<p class=\"sub\">%tagline%</p>\n<p><span class=\"tag\">{{what it does, who it's for, and why you made it}}</span></p>\n<h2>Install</h2>\n<p><span class=\"tag\">{{how to install it}}</span></p>\n<h2>Usage</h2>\n<p><span class=\"tag\">{{the smallest real example}}</span></p>\n<h2>Contributing</h2>\n<p>I'm not accepting pull requests for this project. It intentionally has no license, so I can't take in outside code. If you've found a bug or have an idea, please open an issue instead.</p>\n<h2>Copyright</h2>\n<p>Copyright © %year% Suzen Fylke. All rights reserved.</p>\n<p>This project intentionally does not have a license. You can read the code, but I haven't given permission to copy, change, or redistribute it.</p>"
		},
		"licensed": {
			"files": {
				"done": [
					"Wrote %name%/README.md",
					"Wrote %name%/CHANGELOG.md",
					"Wrote %name%/RELEASING.md",
					"Wrote %name%/LICENSE",
					"Wrote %name%/docs/index.md",
					"Wrote %name%/site/index.md",
					"Wrote %name%/.github/workflows/pages.yml",
					"Wrote %name%/.github/ISSUE_TEMPLATE/bug.md",
					"Wrote %name%/.github/ISSUE_TEMPLATE/idea.md",
					"Wrote %name%/.github/PULL_REQUEST_TEMPLATE.md",
					"Wrote %name%/.github/dependabot.yml",
					"Wrote %name%/.github/SECURITY.md",
					"Wrote %name%/.gitignore",
					"Wrote %name%/bartleby.toml (saves name, tagline, author, author_website, repository, site_url, initial, accent, docs_directory, registries, topics, license, and version)",
					"Wrote %name%/.bartleby/next-steps/setup.md",
					"Wrote %name%/.bartleby/.gitignore"
				],
				"dryRun": [
					"Would write %name%/README.md (new)",
					"Would write %name%/CHANGELOG.md (new)",
					"Would write %name%/RELEASING.md (new)",
					"Would write %name%/LICENSE (new)",
					"Would write %name%/docs/index.md (new)",
					"Would write %name%/site/index.md (new)",
					"Would write %name%/.github/workflows/pages.yml (new)",
					"Would write %name%/.github/ISSUE_TEMPLATE/bug.md (new)",
					"Would write %name%/.github/ISSUE_TEMPLATE/idea.md (new)",
					"Would write %name%/.github/PULL_REQUEST_TEMPLATE.md (new)",
					"Would write %name%/.github/dependabot.yml (new)",
					"Would write %name%/.github/SECURITY.md (new)",
					"Would write %name%/.gitignore (new)",
					"Would write %name%/bartleby.toml (new; saves name, tagline, author, author_website, repository, site_url, initial, accent, docs_directory, registries, topics, license, and version)",
					"Would write %name%/.bartleby/next-steps/setup.md (new)",
					"Would write %name%/.bartleby/.gitignore (new)"
				]
			},
			"notes": {
				"done": [
					"",
					"Next, start a git repository and commit the new files:",
					"  cd %path%",
					"  git init -b main",
					"  git add .",
					"  git commit -m \"chore: start the project\"",
					"",
					"Then create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:",
					"  gh repo create codesue/demo --private --source . --push",
					"  gh repo edit codesue/demo --description %description% --homepage https://codesue.github.io/demo/",
					"",
					"If the repository is on GitHub already, run these instead of gh repo create:",
					"  git remote add origin https://github.com/codesue/demo.git",
					"  git push -u origin main",
					"",
					"After you commit the workflows, lock each action in them to an exact version:",
					"  gh extension install github/gh-actions-lock",
					"  gh actions-lock",
					"  git add .github/workflows",
					"  git commit -m \"chore: lock the actions\"",
					"",
					"To learn more about locking actions:",
					"  https://codesue.github.io/bartleby/docs/locking-actions/",
					"",
					"Before you publish the docs, write the first page in docs/index.md. Describe what %name% does, how to install it, and how to try it. Then list your other pages under Contents.",
					"",
					"To learn more about writing docs:",
					"  https://codesue.github.io/bartleby/docs/docs-site/",
					"",
					"To link to the docs from the project page, add a Docs section to site/index.md, or remove the comment marks around the one that's there:",
					"  ## Docs",
					"",
					"  - [Getting started](../docs/index.md): Install it and try it.",
					"",
					"To preview the page and docs locally, run:",
					"  bartleby build site",
					"  bartleby preview site",
					"",
					"Before you publish the page, change these in the repository's Settings:",
					"  Under Pages, set Source to GitHub Actions.",
					"  Under Environments, open github-pages and add a deployment tag rule for v*, so a version tag can publish the page.",
					"  In github-pages, also add a branch rule for release/*, so you can republish the page from a release branch.",
					"",
					"To change them with the gh CLI instead:",
					"  https://codesue.github.io/bartleby/docs/github-pages/",
					"",
					"After the repository is public, turn on private vulnerability reporting, so people can use the form that .github/SECURITY.md links to:",
					"  gh api -X PUT repos/codesue/demo/private-vulnerability-reporting",
					"",
					"To learn what to check before you make the repository public, and what else to do after:",
					"  https://codesue.github.io/bartleby/docs/going-public/",
					"",
					"These steps are also in %name%/.bartleby/next-steps/setup.md, in case you want to finish later."
				],
				"dryRun": []
			},
			"contents": [
				{
					"path": "README.md",
					"text": "# %name%\n\n%tagline%\n\n<!-- Describe the project in two or three sentences: what it does, who it's for, and why you made it. -->\n\n## Install\n\n<!-- How to install it, with the command in a sh code block. Add a sentence on requirements, if there are any. -->\n\n## Usage\n\n<!-- Start with the smallest real example in a sh code block, then say what it did. Add more as ### subheadings. -->\n\n## Contributing\n\nBug reports, ideas, and pull requests are welcome. Before a large change, please open an issue so we can talk it over first.\n\n## License\n\n%name% is released under the [MIT License](LICENSE).\n"
				},
				{
					"path": "CHANGELOG.md",
					"text": "# Changelog\n\nAll notable changes to %name% are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).\n\n## Unreleased\n"
				},
				{
					"path": "RELEASING.md",
					"text": "# Releasing\n\nHow to release a new version of %name%.\n\nWe cut releases from a release branch, one for each minor version, such as `release/0.1`. The release candidates, the release commit, and the tag live there, so main never holds a release version. We land changes on main first and cherry-pick them onto the release branch.\n\n`bartleby release` prints the git commands for each step, including the ones for the release branch. Bartleby doesn't run them for you.\n\n## List what changed\n\nOn main, list what changed since the last version under Unreleased in `CHANGELOG.md`.\n\nWrite one line for each change people will notice, and fold small fixes into the change they belong to. You can start with a sentence or two that sum up the release. The release notes keep the whole section, and drafts about the release start with that summary.\n\n## Optional: Test a release candidate\n\nOn main, set the first candidate's version and write its release notes:\n\n```sh\nbartleby release 0.1.0-rc.0\n```\n\nReplace `0.1.0-rc.0` with the candidate's version. `bartleby release` leaves what's under Unreleased where it is, and adds a line to the release notes that this is a candidate. Run the commands it prints: they start the release branch, commit, and push it.\n\nTo fix what you find, fix it on main, then cherry-pick the fix onto the release branch and set the next candidate's version:\n\n```sh\ngit switch release/0.1\ngit cherry-pick COMMIT\nbartleby release 0.1.0-rc.1\n```\n\nReplace `COMMIT` with the fix's commit on main. Then run the commands `bartleby release` prints.\n\n## Set the version\n\n```sh\nbartleby release\n```\n\nRun `bartleby release` on the release branch, or on main if you didn't test a candidate. It asks which version to release and sets it in the project's files. In `CHANGELOG.md`, it moves what's under Unreleased into a section for the release. It writes the release notes to `.bartleby/drafts/`, and saves the steps it prints in `.bartleby/next-steps/`.\n\n## Commit, tag, and publish\n\nCheck the release notes, then run the commands `bartleby release` printed: commit, tag, push, publish, and create the GitHub release. The GitHub release comes last, so people can install the version when they read its notes. If you started on main, the commands start the release branch first. If a workflow in `.github/workflows/` publishes the release, `bartleby release` prints which one. It also prints the commands to publish by hand, for when the workflow can't.\n\n## Bring the release into main\n\nMain needs the release's changelog section, but not its version. Run the last commands `bartleby release` printed. They switch to main, take the release commit without committing it, and keep main's version files. The last one sets the next dev version, such as 0.2.0-dev.0. Then run the commands `bartleby release` prints for the dev version, which commit the changelog section with it.\n\nIf git reports a conflict in a version file, such as `package.json`, keep going: the `git restore` command resolves it.\n\nBefore you commit, check `CHANGELOG.md`, even if it doesn't conflict. If main gained entries meanwhile, git can put them under the release. Keep main's new entries under Unreleased and the release's section below them, holding only what the release shipped.\n\n## Optional: Announce the release\n\nDraft a microblog post and a newsletter:\n\n```sh\nbartleby draft microblog release --release-version VERSION\nbartleby draft newsletter release --release-version VERSION\n```\n\nFor a blog post, such as a launch post:\n\n```sh\nbartleby draft post release --release-version VERSION\n```\n\nReplace `VERSION` with the version you released, such as `0.1.0`. Finish the drafts, then post and send them yourself.\n\n## Release a patch\n\nFor a fix to 0.1, such as 0.1.1, fix the bug on main, with its changelog entry under Unreleased. Then pick the fix onto the release branch:\n\n```sh\ngit switch release/0.1\ngit cherry-pick COMMIT\n```\n\nReplace `COMMIT` with the fix's commit on main. If `CHANGELOG.md` conflicts, keep only the fix's entry under Unreleased.\n\nThen release 0.1.1 from [Set the version](#set-the-version), and bring it into main. For a patch, main keeps its dev version, so `bartleby release` prints the commit instead of setting the next dev version.\n\n## Republish the page\n\nIf the Pages workflow publishes the project's page, pushing a version tag publishes it. To publish a page fix between releases, cherry-pick it onto the release branch. Then run the Pages workflow from the **Actions** tab, and choose the release branch. Don't run it from main: main's page would show the next dev version.\n\nBefore the first time, in the repository's **Settings**, under **Environments**, open **github-pages** and add a branch rule for `release/*`. To add it from the command line instead, see [Set up GitHub Pages with the gh CLI](https://codesue.github.io/bartleby/docs/github-pages/).\n\nIf the site is on another host, pushing a tag doesn't publish it. [Publish the site on another host](https://github.com/codesue/bartleby/blob/main/docs/dev/other-hosts.md) has the steps.\n"
				},
				{
					"path": "LICENSE",
					"text": "MIT License\n\nCopyright (c) %year% Suzen Fylke\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n"
				},
				{
					"path": "docs/index.md",
					"text": "# Get started with %name%\n\n<!-- Describe the project in a sentence or two, for people who come to the docs first. -->\n\n## Install %name%\n\n<!-- How to install it, with the command in a sh code block. Add a sentence on requirements, if there are any. -->\n\n## Try it\n\n<!-- Start with the smallest real example in a sh code block, then say what it did. -->\n\n<!-- When you add another page, remove the comment marks around this section and list the page here. The site has only the pages listed here, and shows them as a menu. To group them, use ### headings. -->\n\n<!--\n## Contents\n\n### Guides\n\n- [PAGE_TITLE](PAGE_FILE.md)\n-->\n"
				},
				{
					"path": "site/index.md",
					"text": "# %name%\n\n<!-- Describe the project in two or three sentences: what it does, who it's for, and why you made it. -->\n\n<!-- bartleby build site turns this file into _site/index.html. The tagline from bartleby.toml goes under the title, and each ## heading starts a section with the heading as its label. -->\n\n<!-- Add a demo where it helps most, in its own section or under Usage. It can be a command and its output in a sh code block, a screenshot, or HTML for a live demo. To make a demo span the whole page, give its HTML element the class wide-figure, as in <figure class=\"wide-figure\">. -->\n\n<!-- Keep a demo's files, such as demo.js or images, in site/ next to this page. To load a script or stylesheet in the page's <head>, put its HTML in site/head.html. -->\n\n## Install\n\n<!-- How to install it, with the command in a sh code block. Add a sentence on requirements, if there are any. -->\n\n## Usage\n\n<!-- Start with the smallest real example in a sh code block, then say what it did. -->\n\n<!-- When the project has a docs site, remove the comment marks around this section. List the guides people look up most, each with a link, a colon, and a short description. -->\n\n<!--\n## Docs\n\n- [Getting started](../docs/index.md): Install it and try it.\n- [GUIDE_TITLE](../docs/GUIDE.md): GUIDE_DESCRIPTION\n-->\n\n<!-- When the first post about %name% is live, remove the comment marks around this section. List every post, newest first. -->\n\n<!--\n## Writing\n\nI write about %name% as I build it.\n\n- [POST_TITLE](POST_URL)\n-->\n"
				},
				{
					"path": ".github/workflows/pages.yml",
					"text": "# Builds site/ with the newest Bartleby release in %range% and publishes it with GitHub Pages.\n# It runs when you push a version tag such as v0.1.0, or from the Actions tab.\n#\n# Before the first run, change these in the repository's Settings:\n# - Under Pages, set Source to GitHub Actions.\n# - Under Environments, open github-pages and add a deployment tag rule for v*.\n# - To run it from a release branch, also add a branch rule for release/* there.\n#\n# To change them with the gh CLI instead:\n# https://codesue.github.io/bartleby/docs/github-pages/\nname: Pages\n\non:\n  push:\n    tags:\n      - \"v*\"\n  workflow_dispatch:\n\npermissions:\n  contents: read\n\n# One publish at a time, and a newer run waits rather than cancels.\nconcurrency:\n  group: pages\n  cancel-in-progress: false\n\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v7\n      - uses: actions/setup-node@v7\n        with:\n          node-version: 24\n      # If a demo has its own build step, replace the npx line with your own steps, such\n      # as npm ci and then npm run site. bartleby check doesn't compare a workflow that\n      # runs your script.\n      #\n      # In that script, build the demo into a directory in site/ that git ignores. Then\n      # run bartleby build site, which copies the demo into _site/. If the script has to\n      # add files to _site/ itself, delete _site/, run bartleby build site, and then add\n      # them.\n      - run: npx --yes @codesue/bartleby@%range% build site\n      - uses: actions/upload-pages-artifact@v5\n        with:\n          path: _site\n\n  # Only this job can publish the page, so the code that builds it can't.\n  deploy:\n    needs: build\n    runs-on: ubuntu-latest\n    permissions:\n      pages: write\n      id-token: write\n    environment:\n      name: github-pages\n      url: ${{ steps.deployment.outputs.page_url }}\n    steps:\n      - id: deployment\n        uses: actions/deploy-pages@v5\n"
				},
				{
					"path": ".github/ISSUE_TEMPLATE/bug.md",
					"text": "---\nname: Bug report\nabout: Something doesn't work as documented.\nlabels: bug\n---\n\n<!-- What did you do, what did you expect, and what happened instead? Paste any error message in full, and say which version and operating system you used. -->\n"
				},
				{
					"path": ".github/ISSUE_TEMPLATE/idea.md",
					"text": "---\nname: Idea\nabout: Suggest a change or a new feature.\nlabels: enhancement\n---\n\n<!-- What would you like it to do, and what would you use it for? If you work around it today, say how. -->\n"
				},
				{
					"path": ".github/PULL_REQUEST_TEMPLATE.md",
					"text": "<!-- What does this change, and why? Link the issue it fixes, if there is one, and say how you tested it. -->\n"
				},
				{
					"path": ".github/dependabot.yml",
					"text": "# Opens pull requests that keep dependencies up to date.\nversion: 2\nupdates:\n  - package-ecosystem: github-actions\n    directory: /\n    schedule:\n      interval: weekly\n"
				},
				{
					"path": ".github/SECURITY.md",
					"text": "# Security\n\nPlease don't open a public issue for a security problem. [Report it privately on GitHub](https://github.com/codesue/demo/security/advisories/new) instead.\n\nOnly the latest version gets security fixes.\n\n<!-- What counts as a security problem in this project? Say what someone could do that they shouldn't be able to. -->\n"
				},
				{
					"path": ".gitignore",
					"text": "# The project page, built by bartleby build site.\n_site/\n"
				},
				{
					"path": "bartleby.toml",
					"text": "# Bartleby's settings for this project. Commands read their defaults from here.\n# Other files repeat some of these values, such as the README, icons, and social preview.\n# To change a setting everywhere, follow the steps in\n# https://codesue.github.io/bartleby/docs/settings/#change-a-setting\n# Then check the project:\n#   npx @codesue/bartleby check\n\nname = \"%name%\"\ntagline = \"%tagline%\"\nauthor = \"Suzen Fylke\"\nauthor_website = \"https://suzenfylke.com\"\nrepository = \"https://github.com/codesue/demo\"\nsite_url = \"https://codesue.github.io/demo/\"\ninitial = \"%initial%\"\naccent = \"%accent%\"\ndocs_directory = \"docs\"\nregistries = []\ntopics = []\nlicense = \"MIT\"\nversion = \"0.1.0-dev.0\"\n"
				},
				{
					"path": ".bartleby/next-steps/setup.md",
					"text": "# Next steps for this project\n\nThese steps are from `bartleby new`. Bartleby doesn't run them, or keep track of the ones you've done.\n\nNext, start a git repository and commit the new files:\n\n```sh\ncd %path%\ngit init -b main\ngit add .\ngit commit -m \"chore: start the project\"\n```\n\nThen create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:\n\n```sh\ngh repo create codesue/demo --private --source . --push\ngh repo edit codesue/demo --description %description% --homepage https://codesue.github.io/demo/\n```\n\nIf the repository is on GitHub already, run these instead of gh repo create:\n\n```sh\ngit remote add origin https://github.com/codesue/demo.git\ngit push -u origin main\n```\n\nAfter you commit the workflows, lock each action in them to an exact version:\n\n```sh\ngh extension install github/gh-actions-lock\ngh actions-lock\ngit add .github/workflows\ngit commit -m \"chore: lock the actions\"\n```\n\nTo learn more about locking actions:\n\n<https://codesue.github.io/bartleby/docs/locking-actions/>\n\nBefore you publish the docs, write the first page in docs/index.md. Describe what %name% does, how to install it, and how to try it. Then list your other pages under Contents.\n\nTo learn more about writing docs:\n\n<https://codesue.github.io/bartleby/docs/docs-site/>\n\nTo link to the docs from the project page, add a Docs section to site/index.md, or remove the comment marks around the one that's there:\n\n```md\n## Docs\n\n- [Getting started](../docs/index.md): Install it and try it.\n```\n\nTo preview the page and docs locally, run:\n\n```sh\nbartleby build site\nbartleby preview site\n```\n\nBefore you publish the page, change these in the repository's Settings:\n\n- Under Pages, set Source to GitHub Actions.\n- Under Environments, open github-pages and add a deployment tag rule for v*, so a version tag can publish the page.\n- In github-pages, also add a branch rule for release/*, so you can republish the page from a release branch.\n\nTo change them with the gh CLI instead:\n\n<https://codesue.github.io/bartleby/docs/github-pages/>\n\nAfter the repository is public, turn on private vulnerability reporting, so people can use the form that .github/SECURITY.md links to:\n\n```sh\ngh api -X PUT repos/codesue/demo/private-vulnerability-reporting\n```\n\nTo learn what to check before you make the repository public, and what else to do after:\n\n<https://codesue.github.io/bartleby/docs/going-public/>\n"
				},
				{
					"path": ".bartleby/.gitignore",
					"text": "# Bartleby's drafts stay out of git.\n*\n"
				}
			],
			"readme": "<h1>%name%</h1>\n<p class=\"sub\">%tagline%</p>\n<p><span class=\"tag\">{{what it does, who it's for, and why you made it}}</span></p>\n<h2>Install</h2>\n<p><span class=\"tag\">{{how to install it}}</span></p>\n<h2>Usage</h2>\n<p><span class=\"tag\">{{the smallest real example}}</span></p>\n<h2>Contributing</h2>\n<p>Bug reports, ideas, and pull requests are welcome. Before a large change, please open an issue so we can talk it over first.</p>\n<h2>License</h2>\n<p>%name% is released under the <a href=\"#\">MIT License</a>.</p>"
		}
	},
	"icon": {
		"paths": [
			"icons/favicon.svg",
			"icons/favicon.png",
			"icons/apple-touch-icon.png"
		],
		"first": {
			"done": [
				"Wrote icons/favicon.svg",
				"Wrote icons/favicon.png",
				"Wrote icons/apple-touch-icon.png"
			],
			"dryRun": [
				"Would write icons/favicon.svg (new)",
				"Would write icons/favicon.png (new)",
				"Would write icons/apple-touch-icon.png (new)"
			]
		},
		"alone": {
			"done": [
				"Wrote icons/favicon.svg",
				"Wrote icons/favicon.png",
				"Wrote icons/apple-touch-icon.png",
				"Wrote bartleby.toml (saves initial, accent, and icons_directory)"
			],
			"dryRun": [
				"Would write icons/favicon.svg (new)",
				"Would write icons/favicon.png (new)",
				"Would write icons/apple-touch-icon.png (new)",
				"Would write bartleby.toml (new; saves initial, accent, and icons_directory)"
			],
			"toml": "# Bartleby's settings for this project. Commands read their defaults from here.\n# Other files repeat some of these values, such as the README, icons, and social preview.\n# To change a setting everywhere, follow the steps in\n# https://codesue.github.io/bartleby/docs/settings/#change-a-setting\n# Then check the project:\n#   npx @codesue/bartleby check\n\ninitial = \"%initial%\"\naccent = \"%accent%\"\nicons_directory = \"icons\"\n"
		},
		"same": {
			"done": [
				"Left icons/favicon.svg as it is (no changes)",
				"Left icons/favicon.png as it is (no changes)",
				"Left icons/apple-touch-icon.png as it is (no changes)"
			],
			"dryRun": [
				"Would leave icons/favicon.svg as it is (no changes)",
				"Would leave icons/favicon.png as it is (no changes)",
				"Would leave icons/apple-touch-icon.png as it is (no changes)"
			]
		},
		"replace": {
			"initial": {
				"questions": [
					"icons/favicon.svg already exists. Replacing it adds 1 line and removes 1 line. Replace it?",
					"icons/favicon.png already exists. Replacing it changes its contents. Replace it?",
					"icons/apple-touch-icon.png already exists. Replacing it changes its contents. Replace it?"
				],
				"replaced": [
					"Replaced icons/favicon.svg (adds 1 line and removes 1 line)",
					"Replaced icons/favicon.png (changes its contents)",
					"Replaced icons/apple-touch-icon.png (changes its contents)"
				],
				"kept": [
					"No files changed. Changing the initial also changes icons/favicon.svg, which you kept.",
					"No files changed. Changing the initial also changes icons/favicon.png, which you kept.",
					"No files changed. Changing the initial also changes icons/apple-touch-icon.png, which you kept."
				],
				"dryRun": [
					"Would ask before replacing icons/favicon.svg (adds 1 line and removes 1 line)",
					"Would ask before replacing icons/favicon.png (changes its contents)",
					"Would ask before replacing icons/apple-touch-icon.png (changes its contents)"
				]
			},
			"accent": {
				"questions": [
					"icons/favicon.svg already exists. Replacing it adds 1 line and removes 1 line. Replace it?",
					"icons/favicon.png already exists. Replacing it changes its contents. Replace it?",
					"icons/apple-touch-icon.png already exists. Replacing it changes its contents. Replace it?"
				],
				"replaced": [
					"Replaced icons/favicon.svg (adds 1 line and removes 1 line)",
					"Replaced icons/favicon.png (changes its contents)",
					"Replaced icons/apple-touch-icon.png (changes its contents)"
				],
				"kept": [
					"No files changed. Changing the accent also changes icons/favicon.svg, which you kept.",
					"No files changed. Changing the accent also changes icons/favicon.png, which you kept.",
					"No files changed. Changing the accent also changes icons/apple-touch-icon.png, which you kept."
				],
				"dryRun": [
					"Would ask before replacing icons/favicon.svg (adds 1 line and removes 1 line)",
					"Would ask before replacing icons/favicon.png (changes its contents)",
					"Would ask before replacing icons/apple-touch-icon.png (changes its contents)"
				]
			},
			"both": {
				"questions": [
					"icons/favicon.svg already exists. Replacing it adds 2 lines and removes 2 lines. Replace it?",
					"icons/favicon.png already exists. Replacing it changes its contents. Replace it?",
					"icons/apple-touch-icon.png already exists. Replacing it changes its contents. Replace it?"
				],
				"replaced": [
					"Replaced icons/favicon.svg (adds 2 lines and removes 2 lines)",
					"Replaced icons/favicon.png (changes its contents)",
					"Replaced icons/apple-touch-icon.png (changes its contents)"
				],
				"kept": [
					"No files changed. Changing the initial and accent also changes icons/favicon.svg, which you kept.",
					"No files changed. Changing the initial and accent also changes icons/favicon.png, which you kept.",
					"No files changed. Changing the initial and accent also changes icons/apple-touch-icon.png, which you kept."
				],
				"dryRun": [
					"Would ask before replacing icons/favicon.svg (adds 2 lines and removes 2 lines)",
					"Would ask before replacing icons/favicon.png (changes its contents)",
					"Would ask before replacing icons/apple-touch-icon.png (changes its contents)"
				]
			}
		},
		"config": {
			"none": {
				"done": [
					"Updated bartleby.toml (saves icons_directory)"
				],
				"dryRun": [
					"Would update bartleby.toml (saves icons_directory)"
				]
			},
			"initial": {
				"done": [
					"Updated bartleby.toml (saves initial and icons_directory)"
				],
				"dryRun": [
					"Would update bartleby.toml (saves initial and icons_directory)"
				]
			},
			"accent": {
				"done": [
					"Updated bartleby.toml (saves accent and icons_directory)"
				],
				"dryRun": [
					"Would update bartleby.toml (saves accent and icons_directory)"
				]
			},
			"both": {
				"done": [
					"Updated bartleby.toml (saves initial, accent, and icons_directory)"
				],
				"dryRun": [
					"Would update bartleby.toml (saves initial, accent, and icons_directory)"
				]
			}
		},
		"laterConfig": {
			"none": {
				"done": [
					"Left bartleby.toml as it is (no changes)"
				],
				"dryRun": [
					"Would leave bartleby.toml as it is (no changes)"
				]
			},
			"initial": {
				"done": [
					"Updated bartleby.toml (saves initial)"
				],
				"dryRun": [
					"Would update bartleby.toml (saves initial)"
				]
			},
			"accent": {
				"done": [
					"Updated bartleby.toml (saves accent)"
				],
				"dryRun": [
					"Would update bartleby.toml (saves accent)"
				]
			},
			"both": {
				"done": [
					"Updated bartleby.toml (saves initial and accent)"
				],
				"dryRun": [
					"Would update bartleby.toml (saves initial and accent)"
				]
			}
		},
		"savedDirectory": "icons_directory = \"icons\"",
		"svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\">\n  <rect width=\"100\" height=\"100\" rx=\"22\" fill=\"%fill%\"/>\n  <path d=\"M…\" fill=\"#1f1e1c\"/>\n</svg>\n",
		"lowContrast": "With this accent, the letter's contrast with %fill% is %ratio%:1, below 4.5:1, so it might be hard to read. Use it anyway?"
	},
	"errors": {
		"accent": [
			"Could not use \"%value%\" as the accent: it isn't one of blue, coral, moss, teal, or plum, or a hex color.",
			"Pass an accent name, or a hex color such as 8db872. In a shell, quote a color that starts with #, as in --accent '#8db872'."
		],
		"initial": [
			"Could not use \"%value%\" as the initial: it should be exactly one letter.",
			"Pass one letter, such as B."
		],
		"notInFont": [
			"Could not draw \"%value%\" on the icon: the bundled Charter font doesn't have that letter.",
			"Pick a letter Charter has, such as one from the Latin alphabet."
		],
		"directoryNotEmpty": [
			"Could not make a new project in %name%: that directory already has files in it.",
			"Pick a directory that doesn't exist yet, or run bartleby init in %name% to add Bartleby to the project there."
		],
		"path": [
			"Could not use \"\" as the path: it has no directory name in it.",
			"Pass a directory name, as in bartleby new demo."
		],
		"tagline": [
			"Could not use the value of --tagline: it's empty.",
			"Pass --tagline with some text, or leave it out to be asked in a terminal."
		]
	}
};
