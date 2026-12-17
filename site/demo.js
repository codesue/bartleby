// The Try it demo, The look, The voice and Install on Bartleby's own page,
// ported from the design export. The demo is a simulation of Bartleby's output.
{
	const $ = (s) => document.querySelector(s);
	const $$ = (s) => [...document.querySelectorAll(s)];
	const esc = (s) =>
		String(s).replace(
			/[&<>"']/g,
			(c) =>
				({
					"&": "&amp;",
					"<": "&lt;",
					">": "&gt;",
					'"': "&quot;",
					"'": "&#39;",
				})[c],
		);
	const calm = matchMedia("(prefers-reduced-motion: reduce)");
	const YEAR = new Date().getFullYear();

	// Colors and the icon's font come from bartleby.css, so the demo can't drift from it.
	const css = getComputedStyle(document.documentElement);
	const token = (name) => css.getPropertyValue(name).trim();
	const INK = token("--accent-ink");
	const SERIF = token("--font-display");
	const NAMES = ["blue", "coral", "moss", "teal", "plum"];
	const ACC = Object.fromEntries(
		NAMES.map((n) => {
			const [light, dark] = token(`--${n}`).match(/#[0-9a-f]{6}/gi);
			return [n, { soft: token(`--${n}-soft`), light, dark }];
		}),
	);
	const cap = (s) => s[0].toUpperCase() + s.slice(1);
	const lum = (h) => {
		const n = parseInt(h.slice(1), 16);
		return [n >> 16, (n >> 8) & 255, n & 255]
			.map((v) => {
				v /= 255;
				return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
			})
			.reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
	};
	const ratio = (a, b) => {
		const x = lum(a),
			y = lum(b);
		return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
	};
	const normHex = (v) => {
		v = v.trim();
		if (!v.startsWith("#")) v = `#${v}`;
		if (/^#[0-9a-f]{3}$/i.test(v))
			v = `#${[...v.slice(1)].map((c) => c + c).join("")}`;
		return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null;
	};
	const mark = (ch, fill, size, label) =>
		`<svg class="svgmark" width="${size}" height="${size}" viewBox="0 0 100 100" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}><rect width="100" height="100" rx="22" fill="${fill}"/><text x="50" y="73.5" text-anchor="middle" font-family="${esc(SERIF)}" font-size="70" fill="${INK}">${esc(ch)}</text></svg>`;

	/* ---------- Demo ---------- */
	$("#swatches").innerHTML =
		NAMES.map(
			(n) =>
				`<label class="sw" style="background:${ACC[n].soft}" title="${cap(n)}"><input type="radio" name="accent" value="${n}" ${n === "teal" ? "checked" : ""} aria-label="${cap(n)}"></label>`,
		).join("") +
		`<label class="sw c" title="Your own hex color"><input type="radio" name="accent" value="custom" aria-label="Your own hex color">#</label>`;

	const flags = () => {
		const name = $("#f-name").value.trim();
		return {
			cmd: $("input[name=cmd]:checked").value,
			name,
			tagline: $("#f-tagline").value.trim(),
			acc: $("input[name=accent]:checked").value,
			hex: $("#f-hex").value.trim(),
			initial: ($("#f-initial").value.trim() || name.charAt(0)).toUpperCase(),
			dry: $("#f-dry").checked,
			license: $("#f-license").checked,
		};
	};
	const q = (s) =>
		s === "" || /[\s"'#$`\\!&;|<>()*?]/.test(s)
			? `"${s.replace(/(["\\$`])/g, "\\$1")}"`
			: s;
	const cmdline = (f) => {
		const acc = f.acc === "custom" ? q(f.hex) : f.acc;
		const p =
			f.cmd === "new"
				? [
						"bartleby new",
						q(f.name),
						"--tagline",
						q(f.tagline),
						"--accent",
						acc,
						"--initial",
						q(f.initial),
					]
				: ["bartleby add icon", q(f.initial), "--accent", acc];
		if (f.cmd === "new" && f.license) p.push("--license MIT");
		if (f.dry) p.push("--prefer-not");
		return p.join(" ");
	};
	const resolveAcc = (f) => {
		if (f.acc !== "custom") return { key: f.acc, ...ACC[f.acc] };
		const h = normHex(f.hex);
		return h ? { key: h, soft: h, light: null, dark: null } : null;
	};

	const demo = $("#demo .frame"),
		out = $("#out");
	const paint = () => {
		const f = flags();
		const isNew = f.cmd === "new";
		for (const s of ["#f-name", "#f-tagline", "#f-license"])
			$(s).disabled = !isNew;
		$("#f-hex").hidden = f.acc !== "custom";
		$("#acc-name").textContent = f.acc === "custom" ? "Your own" : cap(f.acc);
		$("#f-initial").placeholder = (f.name.charAt(0) || "L").toUpperCase();
		const a = resolveAcc(f) || { soft: "#A8A196" };
		demo.style.setProperty("--accent-s", a.soft);
		demo.style.setProperty(
			"--accent-t",
			a.light ? `light-dark(${a.light},${a.dark})` : "var(--ink)",
		);
		if (!busy) {
			$("#now").textContent = `$ ${cmdline(f)}`;
			out.scrollTop = out.scrollHeight;
		}
	};
	let busy = false,
		instant = false;
	const wait = (ms) =>
		new Promise((r) => setTimeout(r, calm.matches || instant ? 0 : ms));
	const line = async (html, ms = 55) => {
		await wait(ms);
		$("#now").insertAdjacentHTML("beforebegin", html);
		out.scrollTop = out.scrollHeight;
	};
	const L = (txt, cls = "", tail = "") =>
		line(
			`<span class="l ${cls}">${esc(txt)}${tail ? ` <span class="m">${esc(tail)}</span>` : ""}</span>`,
		);
	const err = async (what, next) => {
		await L(what, "w");
		await L(next);
	};
	out.innerHTML = '<span class="now" id="now"></span>';
	$("#flags").addEventListener("input", paint);
	$("#flags").addEventListener("change", paint);

	const ask = (text) =>
		new Promise((res) => {
			$("#askq").textContent = text;
			$("#ask").hidden = false;
			$("#yes").focus({ preventScroll: true });
			const done = (v) => {
				$("#ask").hidden = true;
				$("#yes").onclick = $("#no").onclick = null;
				res(v);
			};
			$("#yes").onclick = () => done(true);
			$("#no").onclick = () => done(false);
		});

	let F = null,
		sel = "README.md";
	// The files bartleby new writes, in the order it writes them. The icons come from add icon.
	const fileList = (lic) => [
		"README.md",
		"CHANGELOG.md",
		"RELEASING.md",
		...(lic ? ["LICENSE"] : []),
		"site/index.md",
		".github/workflows/pages.yml",
		".github/ISSUE_TEMPLATE/bug.md",
		".github/ISSUE_TEMPLATE/idea.md",
		".github/PULL_REQUEST_TEMPLATE.md",
		".github/dependabot.yml",
		".gitignore",
		".bartleby.toml",
	];
	const ICONS = [
		"icons/favicon.svg",
		"icons/favicon.png",
		"icons/apple-touch-icon.png",
	];

	async function run() {
		if (busy) return;
		const f = flags();
		busy = true;
		$("#run").disabled = true;
		$("#now").textContent = "";
		if ($("#out .l")) await line('<span class="gap"></span>', 0);
		await line(
			`<span class="l"><span class="p">$</span> ${esc(cmdline(f))}</span>`,
			0,
		);
		try {
			await (f.cmd === "new" ? doNew(f) : doIcon(f));
		} finally {
			busy = false;
			$("#run").disabled = false;
			paint();
		}
	}
	const checkCommon = async (f) => {
		const a = resolveAcc(f);
		if (!a) {
			await err(
				`Could not use "${f.hex}" as the accent: it isn't one of blue, coral, moss, teal or plum, or a hex color.`,
				"Pass an accent name, or a hex color such as 8db872. In a shell, quote a color that starts with #, as in --accent '#8db872'.",
			);
			return null;
		}
		if (!f.initial) {
			await err(
				"Could not draw an icon: no initial given.",
				"Pass one letter to --initial, such as L.",
			);
			return null;
		}
		if ([...f.initial].length !== 1 || !/^\p{L}$/u.test(f.initial)) {
			await err(
				`Could not use "${f.initial}" as the initial: it should be exactly one letter.`,
				"Pass one letter, such as B.",
			);
			return null;
		}
		if (!/^[A-ZÀ-ÖØ-Þ]$/.test(f.initial)) {
			await err(
				`Could not draw "${f.initial}" on the icon: the bundled Charter font doesn't have that letter.`,
				"Pick a letter Charter has, such as one from the Latin alphabet.",
			);
			return null;
		}
		return a;
	};
	const contrastWarn = async (a) => {
		const r = ratio(INK, a.soft);
		// Rounded down, as Bartleby does, so 4.46 reads as 4.4 and never as 4.5.
		if (r < 4.5)
			await L(
				`Warning: the letter's contrast with ${a.soft} is ${(Math.floor(r * 10) / 10).toFixed(1)}:1, below 4.5:1, so it may be hard to read. Pick a lighter --accent for a clearer icon.`,
				"w",
			);
	};
	async function doNew(f) {
		if (!f.name)
			return err(
				"Could not make a project: no name given.",
				"Pass a path, such as bartleby new lantern.",
			);
		if (!/^[a-z0-9][a-z0-9._-]*$/i.test(f.name))
			return err(
				`Could not use "${f.name}" as a folder name: it has spaces or symbols in it.`,
				"Use letters, digits, dots, dashes or underscores, such as lantern.",
			);
		if (!f.tagline)
			return err(
				"Could not write README.md: no tagline given.",
				"Pass one line that says what it does to --tagline.",
			);
		const a = await checkCommon(f);
		if (!a) return;
		if (F && F.name === f.name)
			return err(
				`Could not make a new project in ${f.name}: that folder already has files in it.`,
				`Pick a folder that doesn't exist yet, or run bartleby add in ${f.name} to add parts to the project there.`,
			);
		const files = fileList(f.license);
		// The settings new saves, after asking for the ones the command leaves out.
		const saves = `saves name, tagline, summary, author, author_website, initial, accent, registries${f.license ? ", license" : ""} and version`;
		for (const p of files) {
			const note = p === ".bartleby.toml" ? saves : "";
			if (f.dry)
				await L(
					`Would write ${f.name}/${p}`,
					"",
					`(${["new", note].filter(Boolean).join("; ")})`,
				);
			else await L(`Wrote ${f.name}/${p}`, "", note && `(${note})`);
		}
		await contrastWarn(a);
		if (f.dry) return;
		F = {
			name: f.name,
			tagline: f.tagline,
			license: f.license,
			acc: a,
			initial: f.initial,
			icon: null,
			files: files.map((p) => ({ p, st: "new" })),
		};
		sel = "README.md";
		renderFiles();
		for (const next of [
			"Next, start a git repository:",
			`  cd ${f.name}`,
			"  git init",
			"Next, before the page is first published, set Source to GitHub Actions in the repo's Settings, under Pages.",
			"To preview the page, run bartleby build site and open _site/index.html.",
		])
			await L(next, "m");
	}
	// The report line for .bartleby.toml after add icon: it saves the initial
	// and accent when they differ from what's saved.
	const savedLine = async (f, a) => {
		const saves = [];
		if (f.initial !== F.initial) saves.push("initial");
		if (a.key !== F.acc.key) saves.push("accent");
		if (!saves.length)
			return L(
				`${f.dry ? "Would leave" : "Left"} .bartleby.toml as it is`,
				"",
				"(no changes)",
			);
		await L(
			`${f.dry ? "Would update" : "Updated"} .bartleby.toml`,
			"",
			`(saves ${saves.join(" and ")})`,
		);
		if (!f.dry) F.files.find((x) => x.p === ".bartleby.toml").st = "changed";
	};
	async function doIcon(f) {
		if (!F)
			return err(
				"Could not find .bartleby.toml here: this folder isn't a Bartleby project yet.",
				"Run bartleby new first, or pass --out to name the folder for the icons.",
			);
		const a = await checkCommon(f);
		if (!a) return;
		if (!F.icon) {
			for (const p of ICONS)
				await L(
					`${f.dry ? "Would write" : "Wrote"} ${p}`,
					"",
					f.dry ? "(new)" : "",
				);
			if (!f.dry) for (const x of F.files) x.st = "";
			await savedLine(f, a);
			await contrastWarn(a);
			if (f.dry) return;
			F.files.push(...ICONS.map((p) => ({ p, st: "new" })));
			F.icon = { soft: a.soft, initial: f.initial };
			F.acc = a;
			F.initial = f.initial;
			sel = "icons/favicon.svg";
			renderFiles();
			return;
		}
		if (a.soft === F.icon.soft && f.initial === F.icon.initial) {
			for (const p of ICONS)
				await L(
					`${f.dry ? "Would leave" : "Left"} ${p} as it is`,
					"",
					"(no changes)",
				);
			return L(
				`${f.dry ? "Would leave" : "Left"} .bartleby.toml as it is`,
				"",
				"(no changes)",
			);
		}
		// A dry run never asks: it skips files that exist, as it would without --force.
		if (f.dry) {
			for (const p of ICONS)
				await L(`Would skip ${p}`, "", "(exists; use --force to replace it)");
			await savedLine(f, a);
			return contrastWarn(a);
		}
		const n = (a.soft !== F.icon.soft) + (f.initial !== F.icon.initial);
		const lines = `${n} line${n > 1 ? "s" : ""}`;
		const change = (p) =>
			p.endsWith(".svg")
				? `adds ${lines} and removes ${lines}`
				: "changes its contents";
		const yes = [];
		for (const p of ICONS) {
			const qn = `${p} already exists. Replacing it ${change(p)}. Replace it?`;
			await L(qn);
			const ans = await ask(qn);
			$("#now").previousElementSibling.insertAdjacentHTML(
				"beforeend",
				` <span class="m">${ans ? "Yes" : "No"}</span>`,
			);
			yes.push(ans);
		}
		for (let i = 0; i < ICONS.length; i++)
			await L(
				yes[i] ? `Replaced ${ICONS[i]}` : `Skipped ${ICONS[i]}`,
				"",
				yes[i] ? `(${change(ICONS[i])})` : "(you chose to keep it)",
			);
		for (const x of F.files) x.st = "";
		await savedLine(f, a);
		await contrastWarn(a);
		ICONS.forEach((p, i) => {
			if (yes[i]) F.files.find((x) => x.p === p).st = "changed";
		});
		if (yes[0]) F.icon = { soft: a.soft, initial: f.initial };
		F.acc = a;
		F.initial = f.initial;
		sel = "icons/favicon.svg";
		renderFiles();
	}

	const accVars = (a) =>
		`--accent-soft:${a.soft};--accent:${a.light ? `light-dark(${a.light},${a.dark})` : "var(--ink)"}`;
	const tag = (s) => `<span class="tag">{{${s}}}</span>`;
	const PR_NONE =
		"I'm not accepting pull requests for this project. It intentionally has no license, so I can't take in outside code. If you've found a bug or have an idea, please open an issue instead.";
	const readme = () => `<div class="readme" style="${accVars(F.acc)}">
  <h1>${esc(F.name)}</h1><p class="sub">${esc(F.tagline)}</p><p>${tag("summary")}</p>
  <h2>Install</h2><p>${tag("how to install it")}</p>
  <h2>Usage</h2><p>${tag("the smallest real example")}</p>
  <h2>Contributing</h2><p>${F.license ? "Bug reports, ideas and pull requests are welcome. Before a large change, please open an issue so we can talk it over first." : esc(PR_NONE)}</p>
  ${
		F.license
			? `<h2>License</h2><p>${esc(F.name)} is released under the <a href="#">MIT License</a>.</p>`
			: `<h2>Copyright</h2><p>Copyright © ${YEAR} Suzen Fylke. All rights reserved.</p><p>This project intentionally does not have a license. The code is public so you can read it, but I haven't given permission to copy, change or redistribute it.</p>`
	}
</div>`;
	const TEXT = {
		"CHANGELOG.md": () =>
			`# Changelog\n\nAll notable changes to ${F.name} are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).\n\n## Unreleased\n`,
		"RELEASING.md": () =>
			`# Releasing\n\nHow to release a new version of ${F.name}.\n\n1. List what changed under Unreleased in \`CHANGELOG.md\`.\n2. Run \`bartleby release\`. It asks for the version, sets it in the version files, moves what's under Unreleased under the new version, and writes the release notes to \`dead-letter-office/\`.\n3. Check the release notes, then run the commands it prints: commit, tag, push, create the GitHub release and publish. Bartleby doesn't run them for you.\n4. If the release is worth announcing, run \`bartleby draft microblog release --release-version <version>\` and \`bartleby draft newsletter release --release-version <version>\`. Finish the drafts, then post and send them yourself.\n\n…\n`,
		"site/index.md": () =>
			`# ${F.name}\n\n{{summary}}\n\n<!-- bartleby build site turns this file into _site/index.html. The tagline from .bartleby.toml goes under the title, and each ## heading starts a section with the heading as its label. -->\n\n<!-- Add a demo where it helps most … -->\n\n## Install\n\n<!-- How to install it, with the command in a sh code block. Add a sentence on requirements, if there are any. -->\n\n## Usage\n\n<!-- Start with the smallest real example in a sh code block, then say what it did. -->\n`,
		".github/workflows/pages.yml": () =>
			`# Builds site/ with Bartleby 0.1.0 and publishes it with GitHub Pages,\n# when you push a version tag such as v0.1.0, or when you run it from the Actions tab.\n# Before the first run, set Source to GitHub Actions under Settings, Pages.\nname: Pages\n\non:\n  push:\n    tags:\n      - "v*"\n  workflow_dispatch:\n\npermissions:\n  contents: read\n  pages: write\n  id-token: write\n\n# One publish at a time, and a newer run waits rather than cancels.\nconcurrency:\n  group: pages\n  cancel-in-progress: false\n\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v7\n      - uses: actions/setup-node@v7\n        with:\n          node-version: 24\n      - run: npx --yes @codesue/bartleby@0.1.0 build site\n      …\n`,
		LICENSE: () =>
			`MIT License\n\nCopyright (c) ${YEAR} Suzen Fylke\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction …\n\n(The rest of the standard MIT text.)`,
		".bartleby.toml": () =>
			`# Bartleby's settings for this project. Bartleby commands read their defaults from here.\n\nname = "${F.name}"\ntagline = "${F.tagline.replace(/"/g, '\\"')}"\nsummary = "{{summary}}"\nauthor = "Suzen Fylke"\nauthor_website = "https://suzenfylke.com"\ninitial = "${F.initial}"\naccent = "${F.acc.key}"\nregistries = []` +
			(F.license ? `\nlicense = "MIT"` : "") +
			`\nversion = "0.1.0-dev.0"\n`,
		".gitignore": () =>
			`# The project page, built by bartleby build site.\n_site/\n\n# Drafts from Bartleby, such as release notes and announcements, to paste somewhere else.\ndead-letter-office/\n`,
		"icons/favicon.svg": () =>
			`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n  <rect width="100" height="100" rx="22" fill="${F.icon.soft}"/>\n  <path fill="#1F1E1C" d="M…"/>\n</svg>`,
		".github/ISSUE_TEMPLATE/bug.md": () =>
			`---\nname: Bug report\nabout: Something doesn't work the way the README says it should.\nlabels: bug\n---\n\n<!-- What did you do, what did you expect, and what happened instead? Paste any error message in full, and say which version and operating system you used. -->\n`,
		".github/ISSUE_TEMPLATE/idea.md": () =>
			`---\nname: Idea\nabout: Suggest a change or a new feature.\nlabels: enhancement\n---\n\n<!-- What would you like it to do, and what would you use it for? If you work around it today, say how. -->\n`,
		".github/PULL_REQUEST_TEMPLATE.md": () =>
			F.license
				? `<!-- What does this change, and why? Link the issue it fixes, if there is one, and say how you tested it. -->\n`
				: `<!-- ${PR_NONE} -->\n`,
		".github/dependabot.yml": () =>
			`# Opens pull requests that keep dependencies up to date.\nversion: 2\nupdates:\n  - package-ecosystem: github-actions\n    directory: /\n    schedule:\n      interval: weekly\n`,
	};
	const viewFor = (p) => {
		if (p === "README.md") return readme();
		if (p.endsWith(".png")) {
			const big = p.includes("apple");
			return `<div class="pngs"><figure>${mark(F.icon.initial, F.icon.soft, big ? 180 : 32, `${F.name} icon`)}<figcaption>${big ? "180" : "32"} px, rendered from favicon.svg</figcaption></figure></div>`;
		}
		if (p === "icons/favicon.svg")
			return `<div class="pngs">${[96, 48, 24].map((s) => `<figure>${mark(F.icon.initial, F.icon.soft, s)}<figcaption>${s} px</figcaption></figure>`).join("")}</div><pre style="margin-top:var(--space-5)"><code>${esc(TEXT[p]())}</code></pre><p class="cap">The letter is Charter's outline, written as a path, so it looks the same everywhere without fonts. The path is shortened here.</p>`;
		return `<pre><code>${esc(TEXT[p]())}</code></pre>`;
	};
	const renderFiles = () => {
		const box = $("#files");
		if (F) box.style.setProperty("--accent-f", F.acc.soft);
		if (!F) {
			box.innerHTML = `<p class="empty">No project yet. Run <code>bartleby new</code> and the files will show up here.</p>`;
			return;
		}
		const seen = new Set();
		const rows = F.files
			.map(({ p, st }) => {
				const parts = p.split("/");
				let pre = "";
				for (let i = 0; i < parts.length - 1; i++) {
					const d = parts.slice(0, i + 1).join("/");
					if (!seen.has(d)) {
						seen.add(d);
						pre += `<li><span class="d" style="padding-left:${i * 14}px">${esc(parts[i])}/</span></li>`;
					}
				}
				return (
					pre +
					`<li><button type="button" data-p="${esc(p)}" aria-current="${p === sel}" style="padding-left:${8 + (parts.length - 1) * 14}px"><span>${esc(parts.at(-1))}</span>${st ? `<i class="st ${st}" aria-label="${st}"></i>` : ""}</button></li>`
				);
			})
			.join("");
		const any = F.files.some((x) => x.st === "changed");
		box.innerHTML = `<div class="fh"><span class="n">${esc(F.name)}/</span><span class="c">${F.files.length} files</span></div>
    <div class="ex"><div><ul class="tree" aria-label="Files">${rows}</ul><p class="legend"><span><i style="background:var(--accent-f)"></i>new</span>${any ? '<span><i style="background:#F08A6C"></i>changed</span>' : ""}</p></div>
    <section class="view" id="view" tabindex="0" aria-label="${esc(sel)}">${viewFor(sel)}</section></div>`;
	};
	$("#files").addEventListener("click", (e) => {
		const b = e.target.closest("button[data-p]");
		if (!b) return;
		sel = b.dataset.p;
		for (const x of $$(".tree button")) x.setAttribute("aria-current", x === b);
		const v = $("#view");
		v.innerHTML = viewFor(sel);
		v.scrollTop = 0;
		v.setAttribute("aria-label", sel);
	});
	$("#flags").addEventListener("submit", (e) => {
		e.preventDefault();
		void run();
	});
	$("#clear").addEventListener("click", () => {
		if (busy) return;
		F = null;
		renderFiles();
		out.innerHTML = '<span class="now" id="now"></span>';
		$$("input[name=cmd]")[0].checked = true;
		paint();
	});
	const copy = async (text, btn) => {
		const was = btn.textContent;
		try {
			await navigator.clipboard.writeText(text);
			btn.textContent = "Copied";
		} catch {
			btn.textContent = "Select it to copy";
		}
		setTimeout(() => (btn.textContent = was), 1600);
	};
	$("#copycmd").addEventListener("click", (e) =>
		copy(cmdline(flags()), e.currentTarget),
	);
	$("#copynpm").addEventListener("click", (e) =>
		copy($("#npmline").textContent, e.currentTarget),
	);

	paint();
	instant = true;
	run().then(() => {
		instant = false;
		$("#f-name").value = "kettle";
		$("#f-tagline").value = "A timer for tea and other small waits.";
		$$("input[name=accent]").find((x) => x.value === "coral").checked = true;
		paint();
	});

	/* ---------- The look ---------- */
	const LOOK_ACC = [
		[
			"Blue",
			"#6FA0D8",
			"Cool and steady",
			"For things you rely on without thinking about them",
		],
		[
			"Teal",
			"#5FB8A8",
			"Bright and exact",
			"For things you check, measure or learn from",
		],
		[
			"Moss",
			"#8DB872",
			"Grounded and unhurried",
			"For things you come back to and tend over time",
		],
		[
			"Coral",
			"#F08A6C",
			"Warm and friendly",
			"For things you use every day and might show a friend",
		],
		[
			"Plum",
			"#B88BC9",
			"Quiet and literary",
			"For things you read, write or make",
		],
	];
	const LOOK_BASE = [
		["Paper", "#FFFFFF", "#262421", "The page itself"],
		[
			"Surface",
			"#F7F6F3",
			"#302D29",
			"A step up from paper: code, cards, quiet panels",
		],
		[
			"Rule",
			"#E8E6E1",
			"#423E39",
			"Thin lines between things, in place of shadows",
		],
		[
			"Muted ink",
			"#66625C",
			"#A8A196",
			"Captions, dates and anything secondary",
		],
		["Ink", "#1F1E1C", "#EEEAE3", "Everything meant to be read"],
	];
	$("#look-acc").innerHTML = LOOK_ACC.map(
		([n, c, feel, use]) =>
			`<div class="it"><span class="sw2" style="background:${c}"></span><span class="n">${n}</span><span class="feel">${feel.toLowerCase()}</span><span class="u">${use}</span><span class="x">${c}</span></div>`,
	).join("");
	let lookNight = false;
	const paintLook = () => {
		$("#look-panel").classList.toggle("night", lookNight);
		$("#look-base").innerHTML = LOOK_BASE.map(([n, l, d, u]) => {
			const c = lookNight ? d : l;
			return `<div class="it"><span class="sw2" style="background:${c}"></span><span class="n">${n}</span><span class="u">${u}</span><span class="x">${c}</span></div>`;
		}).join("");
	};
	$("#look-mode").addEventListener("click", (e) => {
		const b = e.target.closest("[data-m]");
		if (!b) return;
		lookNight = b.dataset.m === "night";
		for (const x of $$("#look-mode button"))
			x.setAttribute("aria-pressed", x === b);
		paintLook();
	});
	paintLook();

	/* ---------- The voice ---------- */
	const PAIRS = [
		[
			"A tagline",
			"🚀 Bartleby is a blazingly fast, powerful toolkit that supercharges your workflow!",
			"A copy clerk for your projects.",
		],
		[
			"An error",
			"Error: invalid config",
			"Could not read .bartleby.toml: line 4 isn't valid TOML (unfinished string). Fix line 4 of .bartleby.toml, then run the command again.",
		],
		[
			"Release notes",
			"Various bug fixes and improvements.",
			"Templates now include a CHANGELOG.md. Fixed: --prefer-not printed each path twice.",
		],
		[
			"A blog intro",
			"In today's fast-paced world, developers need better tools.",
			"I start a lot of projects, and I got tired of copying the same five files into each one.",
		],
	];
	$("#pairs").innerHTML = PAIRS.map(
		([k, b, a]) =>
			`<div class="pair"><span class="k">${k}</span><p class="b">${esc(b)}</p><p>${esc(a)}</p></div>`,
	).join("");

	const WORDS =
		/\b(blazingly|seamless(?:ly)?|powerful(?:ly)?|supercharg(?:e|es|ed|ing)|revolutionary|simply|just|easy|easily|leverag(?:e|es|ed|ing)|robust(?:ly|ness)?)\b/gi;
	const EMOJI = /\p{Extended_Pictographic}\uFE0F?/gu;
	const EX = [
		"🚀 Bartleby is a blazingly fast, powerful toolkit that supercharges your workflow! Simply run the following command to get started.",
		"I start a lot of projects, and every one begins the same way. Bartleby gives a new project the same README, styles and favicon as the others, so it looks like mine from the first commit.",
	];
	const check = () => {
		const t = $("#vc-in").value;
		const words = [...t.matchAll(WORDS)].map((m) => m[0].toLowerCase());
		const emoji = [...t.matchAll(EMOJI)].length;
		const long = t
			.split(/(?<=[.!?])\s+/)
			.filter((s) => s.trim())
			.map((s, i) => [i + 1, s.trim().split(/\s+/).length])
			.filter(([, n]) => n > 25);
		$("#vc-hl").innerHTML =
			esc(t)
				.replace(WORDS, "<mark>$&</mark>")
				.replace(EMOJI, "<mark>$&</mark>") ||
			'<span class="muted">Nothing to check yet.</span>';
		const items = [];
		if (words.length)
			items.push(
				`${words.length === 1 ? "One word" : `${words.length} words`} I'd avoid: ${[...new Set(words)].join(", ")}. Show what it does instead, with a command or a number.`,
			);
		if (emoji)
			items.push(
				`${emoji === 1 ? "An emoji" : `${emoji} emoji`} in prose. The words can carry the meaning on their own.`,
			);
		for (const [i, n] of long)
			items.push(`Sentence ${i} runs ${n} words. Try splitting it in two.`);
		$("#vc-out").innerHTML = !t.trim()
			? ""
			: items.length
				? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
				: `<p class="ok">This reads well: no words to avoid, no emoji, and no sentence over 25 words.</p>`;
	};
	$("#vc-in").value = EX[0];
	$("#vc-in").addEventListener("input", check);
	for (const b of $$("[data-ex]"))
		b.addEventListener("click", () => {
			$("#vc-in").value = EX[b.dataset.ex];
			check();
		});
	check();

	/* ---------- Install ---------- */
	const CMDS = [
		["bartleby new", "Makes a new folder with every part in it."],
		[
			"bartleby add",
			"Adds one part to a project you already have, or updates it: styles, readme, icon, changelog, github or site.",
		],
		[
			"bartleby build",
			"Builds the project page from site/index.md, ready to publish.",
		],
		[
			"bartleby draft",
			"Writes a draft when you ask for one: a blog post for your site, or a microblog or newsletter post to send yourself.",
		],
		[
			"bartleby release",
			"Bumps the version, updates the changelog and writes release notes. It prints the git commands and leaves tagging and publishing to you.",
		],
	];
	$("#cmds").innerHTML = CMDS.map(
		([c, d]) => `<li><code>${c}</code><span>${d}</span></li>`,
	).join("");
}
