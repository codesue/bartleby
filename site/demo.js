// The Try it demo, The look, The voice, and Install on Bartleby's page.
// The demo is a simulation. What Bartleby prints and writes in it comes from
// demo-data.js, which scripts/demo-data.ts records from the real commands
// (npm run demo:record).

// Everything is inside a function, so no name here becomes a global.
void (async () => {
	const DATA = window.BARTLEBY_DEMO;

	const find = (selector) => document.querySelector(selector);
	const findAll = (selector) => [...document.querySelectorAll(selector)];

	const HTML_ENTITIES = {
		"&": "&amp;",
		"<": "&lt;",
		">": "&gt;",
		'"': "&quot;",
		"'": "&#39;",
	};
	function escapeHtml(text) {
		return String(text).replace(
			/[&<>"']/g,
			(character) => HTML_ENTITIES[character],
		);
	}

	function capitalize(word) {
		return word[0].toUpperCase() + word.slice(1);
	}

	/* ---------- Colors ---------- */

	// Colors and the icon's font come from bartleby.css, so the demo can't drift
	// from it.
	const pageStyle = getComputedStyle(document.documentElement);
	const token = (name) => pageStyle.getPropertyValue(name).trim();

	// WebKit can run this script before the styles load, when there are no colors
	// to read yet. So wait for them.
	if (token("--paper") === "")
		await new Promise((resolve) => addEventListener("load", resolve));

	const LETTER_COLOR = token("--accent-ink");
	const LETTER_FONT = token("--font-display");

	/** Both colors in a token such as --paper: light-dark(#ffffff, #262421). */
	function lightAndDark(name) {
		const [light, dark] = token(name).match(/#[0-9a-f]{6}/gi);
		return { light, dark };
	}

	const ACCENT_NAMES = ["blue", "coral", "moss", "teal", "plum"];

	/**
	 * An accent as the demo uses it: `setting` is what bartleby.toml saves,
	 * `soft` fills the icon, and `light` and `dark` color the links.
	 */
	function namedAccent(name) {
		const soft = token(`--${name}-soft`);
		return { setting: name, soft, ...lightAndDark(`--${name}`) };
	}

	/** Links use ink with a color of your own, so it has no `light` or `dark`. */
	function customAccent(color) {
		return { setting: color, soft: color };
	}

	/** The color for links and other accents in text. */
	function textColor(accent) {
		if (!accent.light) return "var(--ink)";
		return `light-dark(${accent.light},${accent.dark})`;
	}

	/** A color such as e0b84c or #333 as #rrggbb, or undefined if it isn't one. */
	function hexColor(value) {
		let digits = value.trim().replace(/^#/, "").toLowerCase();
		if (digits.length === 3)
			digits = [...digits].map((digit) => digit + digit).join("");
		if (!/^[0-9a-f]{6}$/.test(digits)) return undefined;
		return `#${digits}`;
	}

	/** WCAG's relative luminance of a color such as #8db872. */
	function luminance(color) {
		const channel = (start) => {
			const value = Number.parseInt(color.slice(start, start + 2), 16) / 255;
			if (value <= 0.03928) return value / 12.92;
			return ((value + 0.055) / 1.055) ** 2.4;
		};
		return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
	}

	/** WCAG's contrast ratio between two colors, from 1 to 21. */
	function contrast(first, second) {
		const lighter = Math.max(luminance(first), luminance(second));
		const darker = Math.min(luminance(first), luminance(second));
		return (lighter + 0.05) / (darker + 0.05);
	}

	/* ---------- The form ---------- */

	find("#swatches").innerHTML =
		ACCENT_NAMES.map((name) => {
			const { soft } = namedAccent(name);
			const checked = name === "teal" ? "checked" : "";
			const label = capitalize(name);
			return `<label class="sw" style="background:${soft}" title="${label}"><input type="radio" name="accent" value="${name}" ${checked} aria-label="${label}"></label>`;
		}).join("") +
		`<label class="sw c" title="Your own hex color"><input type="radio" name="accent" value="custom" aria-label="Your own hex color">#</label>`;

	function readForm() {
		const name = find("#f-name").value.trim();
		const initial = find("#f-initial").value.trim() || name.charAt(0);
		return {
			command: find("input[name=cmd]:checked").value,
			name,
			tagline: find("#f-tagline").value.trim(),
			accent: find("input[name=accent]:checked").value,
			hex: find("#f-hex").value.trim(),
			initial: initial.toUpperCase(),
			dryRun: find("#f-dry").checked,
			license: find("#f-license").checked,
		};
	}

	/** The accent picked in the form, or undefined for a hex color that isn't one. */
	function pickedAccent(form) {
		if (form.accent !== "custom") return namedAccent(form.accent);
		const color = hexColor(form.hex);
		return color && customAccent(color);
	}

	/** A value as you'd type it in a shell, in double quotes if it needs them. */
	function quote(value) {
		if (value !== "" && !/[\s"'#$`\\!&;|<>()*?]/.test(value)) return value;
		return `"${value.replace(/(["\\$`])/g, "\\$1")}"`;
	}

	/** The command the form describes, as you'd type it. */
	function commandLine(form) {
		const accent = form.accent === "custom" ? quote(form.hex) : form.accent;
		const initial = quote(form.initial);
		let command = `bartleby add icon --initial ${initial} --accent ${accent}`;
		if (form.command === "init") {
			command = `bartleby init ${quote(form.name)} --tagline ${quote(form.tagline)} --accent ${accent} --initial ${initial}`;
			if (form.license) command += " --license MIT";
		}
		if (form.dryRun) command += " --dry-run";
		return command;
	}

	/** Matches the page to the form: its fields, its accent, and the command to run. */
	function showForm() {
		const form = readForm();
		for (const field of ["#f-name", "#f-tagline", "#f-license"])
			find(field).disabled = form.command !== "init";
		find("#f-initial").placeholder = (form.name.charAt(0) || "L").toUpperCase();

		const isCustom = form.accent === "custom";
		find("#f-hex").hidden = !isCustom;
		find("#acc-name").textContent = isCustom
			? "Your own"
			: capitalize(form.accent);
		const accent = pickedAccent(form) ?? { soft: "var(--ink-muted)" };
		const frame = find("#demo .frame");
		frame.style.setProperty("--accent-s", accent.soft);
		frame.style.setProperty("--accent-t", textColor(accent));

		if (running) return;
		find("#now").textContent = `$ ${commandLine(form)}`;
		scrollToEnd();
	}

	/* ---------- The terminal ---------- */

	const terminal = find("#out");
	const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

	/** True while a command runs. */
	let running = false;
	/** True for the first run, which fills in the demo as the page loads. */
	let skipPauses = false;

	function scrollToEnd() {
		terminal.scrollTop = terminal.scrollHeight;
	}

	/** Empties the terminal, apart from the line where the next command shows. */
	function clearTerminal() {
		terminal.innerHTML = '<span class="now" id="now"></span>';
	}

	function pause(milliseconds) {
		const delay = reducedMotion.matches || skipPauses ? 0 : milliseconds;
		return new Promise((resolve) => setTimeout(resolve, delay));
	}

	async function printHtml(html, delay = 55) {
		await pause(delay);
		find("#now").insertAdjacentHTML("beforebegin", html);
		scrollToEnd();
	}

	/** Prints a line. `style` is m for muted or w for a warning, and `aside` is muted text at its end. */
	async function printLine(text, style = "", aside = "") {
		let html = escapeHtml(text);
		if (aside) html += ` <span class="m">${escapeHtml(aside)}</span>`;
		await printHtml(`<span class="l ${style}">${html}</span>`);
	}

	/** Leaves some space, in place of a blank line. */
	async function printGap() {
		await printHtml('<span class="gap"></span>', 0);
	}

	// The recorded text has markers such as %name% where the sample values were.
	function fillIn(text, values) {
		return text.replace(/%(\w+)%/g, (marker, key) =>
			key in values ? values[key] : marker,
		);
	}

	/** Prints recorded report lines, with what's in brackets at the end of each one muted. */
	async function printReport(lines, values = {}) {
		for (const line of lines) {
			const [, text, aside] = fillIn(line, values).match(
				/^(.*?)(?: (\([^()]*\)))?$/,
			);
			await printLine(text, "", aside);
		}
	}

	/** Prints a recorded error: what happened and why, then what to do next. */
	async function printError([problem, ...nextSteps], values = {}) {
		await printLine(fillIn(problem, values), "w");
		for (const step of nextSteps) await printLine(fillIn(step, values));
	}

	/** Shows a question with its two buttons, and waits for the answer. */
	function waitForAnswer(question) {
		return new Promise((resolve) => {
			const yes = find("#yes");
			const no = find("#no");
			const answer = (value) => {
				find("#ask").hidden = true;
				yes.onclick = null;
				no.onclick = null;
				resolve(value);
			};
			find("#askq").textContent = question;
			find("#ask").hidden = false;
			yes.onclick = () => answer(true);
			no.onclick = () => answer(false);
			yes.focus({ preventScroll: true });
		});
	}

	/** Prints a question, asks it, and prints the answer after it. */
	async function ask(question) {
		await printLine(question);
		const answer = await waitForAnswer(question);
		const questionLine = find("#now").previousElementSibling;
		questionLine.insertAdjacentHTML(
			"beforeend",
			` <span class="m">${answer ? "Yes" : "No"}</span>`,
		);
		return answer;
	}

	/* ---------- Running a command ---------- */

	const ICON_FILES = DATA.icon.paths;

	/**
	 * The project the demo has made, or null before it makes one:
	 *
	 * - name, tagline, and license: from bartleby init. A project that add icon
	 *   started has none of them, and `iconOnly` is true.
	 * - initial and accent: what bartleby.toml has saved.
	 * - icon: the initial and color favicon.svg was drawn with, once it has one.
	 * - files: each file's path, and whether it's "new", "changed", or "".
	 */
	let project = null;
	/** The path of the file that's open. */
	let openFile = "README.md";

	/** What bartleby init printed and wrote, with or without a license. */
	function recordedInit(license) {
		return license ? DATA.init.licensed : DATA.init.plain;
	}

	/** The recorded lines for a dry run or a real one. */
	function linesFor(form, recorded) {
		return form.dryRun ? recorded.dryRun : recorded.done;
	}

	async function run() {
		if (running) return;
		const form = readForm();
		running = true;
		find("#now").textContent = "";
		if (find("#out .l")) await printGap();
		await printHtml(
			`<span class="l"><span class="p">$</span> ${escapeHtml(commandLine(form))}</span>`,
			0,
		);
		try {
			if (form.command === "init") await runInit(form);
			else await runAddIcon(form);
		} finally {
			running = false;
			showForm();
		}
	}

	/**
	 * The accent to use, once the initial and accent pass the checks that both
	 * commands make. Undefined after an error, or when you turn an accent down.
	 */
	async function checkedAccent(form) {
		const { initial } = form;
		const isOneLetter = [...initial].length === 1 && /^\p{L}$/u.test(initial);
		if (!isOneLetter) {
			await printError(DATA.errors.initial, { value: initial });
			return undefined;
		}
		if (!/^[A-ZÀ-ÖØ-Þ]$/.test(initial)) {
			await printError(DATA.errors.notInFont, { value: initial });
			return undefined;
		}
		const accent = pickedAccent(form);
		if (!accent) {
			await printError(DATA.errors.accent, { value: form.hex });
			return undefined;
		}
		// After No, Bartleby asks for another accent. Here, you pick one in the form.
		if (!(await acceptsContrast(accent))) return undefined;
		return accent;
	}

	/** Asks about an accent that makes the letter hard to read. */
	async function acceptsContrast(accent) {
		const ratio = contrast(LETTER_COLOR, accent.soft);
		if (ratio >= 4.5) return true;
		// Rounded down, as Bartleby does, so 4.46 reads as 4.4 and never as 4.5.
		const shownRatio = (Math.floor(ratio * 10) / 10).toFixed(1);
		return ask(
			fillIn(DATA.icon.lowContrast, { fill: accent.soft, ratio: shownRatio }),
		);
	}

	/**
	 * A directory name or tagline as init prints it in a command: in single quotes
	 * if it has spaces or symbols, as src/shell.ts does.
	 */
	function shellQuote(value) {
		if (/^[\w./@%+=:,-]+$/.test(value)) return value;
		return `'${value.replace(/'/g, `'\\''`)}'`;
	}

	/** init asks before it adds to a directory with files in it. The demo picks No. */
	async function keepProject(name) {
		const { question, report } = DATA.taken;
		await printLine(fillIn(question, { name }), "", "No");
		await printReport(report);
	}

	async function runInit(form) {
		const { name, tagline, license, initial } = form;
		if (!name) return printError(DATA.errors.path);
		if (project?.name === name) return keepProject(name);
		if (!tagline) return printError(DATA.errors.tagline);
		const accent = await checkedAccent(form);
		if (!accent) return;

		const recorded = recordedInit(license);
		const values = {
			name,
			path: shellQuote(name),
			description: shellQuote(tagline),
		};
		await printReport(linesFor(form, recorded.files), values);
		for (const note of linesFor(form, recorded.notes)) {
			if (note === "") await printGap();
			else await printLine(fillIn(note, values), "m");
		}
		if (form.dryRun) return;

		const files = recorded.contents.map(({ path }) => ({ path, state: "new" }));
		project = { name, tagline, license, initial, accent, files };
		openFile = "README.md";
		showFiles();
	}

	async function runAddIcon(form) {
		const accent = await checkedAccent(form);
		if (!accent) return;
		if (!project) await startWithIcon(form, accent);
		else if (!project.icon) await addFirstIcon(form, accent);
		else await replaceIcon(form, accent);
	}

	/** Before init, add icon writes the icons and bartleby.toml in the directory it's in. */
	async function startWithIcon(form, accent) {
		await printReport(linesFor(form, DATA.icon.alone));
		if (form.dryRun) return;
		const { initial } = form;
		const paths = [...ICON_FILES, "bartleby.toml"];
		project = {
			name: "",
			tagline: "",
			iconOnly: true,
			initial,
			accent,
			icon: { initial, color: accent.soft },
			files: paths.map((path) => ({ path, state: "new" })),
		};
		openFile = ICON_FILES[0];
		showFiles();
	}

	async function addFirstIcon(form, accent) {
		await printReport(linesFor(form, DATA.icon.first));
		if (!form.dryRun) clearStates();
		await saveSettings(form, accent);
		if (form.dryRun) return;
		for (const path of ICON_FILES) project.files.push({ path, state: "new" });
		project.icon = { initial: form.initial, color: accent.soft };
		openFile = ICON_FILES[0];
		showFiles();
	}

	async function replaceIcon(form, accent) {
		const change = whatChanged(
			form.initial !== project.icon.initial,
			accent.soft !== project.icon.color,
		);
		if (change === "none") {
			await printReport(linesFor(form, DATA.icon.same));
			await saveSettings(form, accent);
			showFiles();
			return;
		}
		const recorded = DATA.icon.replace[change];
		// A dry run never asks. It prints that it would ask before replacing each file.
		if (form.dryRun) {
			await printReport(recorded.dryRun);
			await saveSettings(form, accent);
			return;
		}

		if (!(await askToReplaceIcons(recorded))) return;
		await saveSettings(form, accent);
		project.icon = { initial: form.initial, color: accent.soft };
		openFile = ICON_FILES[0];
		showFiles();
	}

	/**
	 * Asks about each icon file, then prints that it replaced them. Keeping one
	 * stops the command, and nothing changes. Returns true if it replaced them.
	 */
	async function askToReplaceIcons(recorded) {
		for (const [index, question] of recorded.questions.entries()) {
			if (await ask(question)) continue;
			await printReport([recorded.kept[index]]);
			return false;
		}
		clearStates();
		await printReport(recorded.replaced);
		for (const path of ICON_FILES) setState(path, "changed");
		return true;
	}

	/** The name demo-data.js gives this change: both, initial, accent, or none. */
	function whatChanged(initialChanged, accentChanged) {
		if (initialChanged && accentChanged) return "both";
		if (initialChanged) return "initial";
		if (accentChanged) return "accent";
		return "none";
	}

	/**
	 * Saves the initial and accent in bartleby.toml, and prints its report line.
	 * The first add icon also saves where the icons are.
	 */
	async function saveSettings(form, accent) {
		const change = whatChanged(
			form.initial !== project.initial,
			accent.setting !== project.accent.setting,
		);
		const isFirst = !project.icon;
		const recorded = isFirst ? DATA.icon.config : DATA.icon.laterConfig;
		await printReport(linesFor(form, recorded[change]));
		if (form.dryRun) return;
		if (isFirst || change !== "none") setState("bartleby.toml", "changed");
		project.initial = form.initial;
		project.accent = accent;
	}

	function setState(path, state) {
		project.files.find((file) => file.path === path).state = state;
	}

	function clearStates() {
		for (const file of project.files) file.state = "";
	}

	/* ---------- The files ---------- */

	// The version that built this page, which is the version the page is for.
	const VERSION = find('meta[name="generator"]').content.replace(
		/^Bartleby /,
		"",
	);
	// The Pages workflow runs the newest release in this version's range, such as ^0.2.0.
	const [MAJOR, MINOR] = VERSION.split(/[.-]/);
	const RANGE = `^${MAJOR}.${MINOR}.0`;

	/** The project's values as they appear in a file. */
	function fileValues(path) {
		let written = (value) => value;
		// TOML strings escape quotes and backslashes, as JSON strings do.
		if (path === "bartleby.toml")
			written = (value) => JSON.stringify(value).slice(1, -1);
		return {
			name: written(project.name),
			path: shellQuote(project.name),
			tagline: written(project.tagline),
			description: shellQuote(project.tagline),
			initial: written(project.initial),
			accent: written(project.accent.setting),
			year: new Date().getFullYear(),
			range: RANGE,
		};
	}

	function fileText(path) {
		const values = fileValues(path);
		if (project.iconOnly) return fillIn(DATA.icon.alone.toml, values);
		const { contents } = recordedInit(project.license);
		const recorded = contents.find((file) => file.path === path);
		const text = fillIn(recorded.text, values);
		// add icon saves where the icons are, after everything init saved.
		if (path === "bartleby.toml" && project.icon)
			return `${text.trimEnd()}\n${DATA.icon.savedDirectory}\n`;
		return text;
	}

	/** README.md as GitHub would show it. */
	function readmeHtml() {
		const values = fileValues("README.md");
		for (const [key, value] of Object.entries(values))
			values[key] = escapeHtml(value);
		const { accent, license } = project;
		const colors = `--accent-soft:${accent.soft};--accent:${textColor(accent)}`;
		return `<div class="readme" style="${colors}">${fillIn(recordedInit(license).readme, values)}</div>`;
	}

	/** The icon at `size` pixels. Without a label, screen readers skip it. */
	function iconSvg(size, label) {
		const { initial, color } = project.icon;
		const role = label
			? `role="img" aria-label="${escapeHtml(label)}"`
			: 'aria-hidden="true"';
		return `<svg class="svgmark" width="${size}" height="${size}" viewBox="0 0 100 100" ${role}><rect width="100" height="100" rx="22" fill="${color}"/><text x="50" y="73.5" text-anchor="middle" font-family="${escapeHtml(LETTER_FONT)}" font-size="70" fill="${LETTER_COLOR}">${escapeHtml(initial)}</text></svg>`;
	}

	function pngHtml(path) {
		const size = path.includes("apple") ? 180 : 32;
		const label = project.iconOnly ? "Icon" : `${project.name} icon`;
		return `<div class="pngs"><figure>${iconSvg(size, label)}<figcaption>${size} px, rendered from favicon.svg</figcaption></figure></div>`;
	}

	function svgHtml() {
		const figures = [96, 48, 24].map(
			(size) =>
				`<figure>${iconSvg(size)}<figcaption>${size} px</figcaption></figure>`,
		);
		const source = fillIn(DATA.icon.svg, { fill: project.icon.color });
		return [
			`<div class="pngs">${figures.join("")}</div>`,
			`<pre style="margin-top:var(--space-5)"><code>${escapeHtml(source)}</code></pre>`,
			`<p class="cap">The letter is Charter's outline, written as a path, so it looks the same everywhere without fonts. The path is shortened here.</p>`,
		].join("");
	}

	function fileHtml(path) {
		if (path === "README.md") return readmeHtml();
		if (path.endsWith(".png")) return pngHtml(path);
		if (path.endsWith(".svg")) return svgHtml();
		return `<pre><code>${escapeHtml(fileText(path))}</code></pre>`;
	}

	/** The list of files, with a row for each directory above the first file in it. */
	function treeHtml() {
		const listed = new Set();
		const rows = [];
		for (const { path, state } of project.files) {
			const directories = path.split("/");
			const name = directories.pop();
			for (const [depth, directory] of directories.entries()) {
				const directoryPath = directories.slice(0, depth + 1).join("/");
				if (listed.has(directoryPath)) continue;
				listed.add(directoryPath);
				rows.push(
					`<li><span class="d" style="padding-left:${depth * 14}px">${escapeHtml(directory)}/</span></li>`,
				);
			}
			const dot = state
				? `<i class="st ${state}" aria-label="${state}"></i>`
				: "";
			const indent = 8 + directories.length * 14;
			rows.push(
				`<li><button type="button" data-p="${escapeHtml(path)}" aria-current="${path === openFile}" style="padding-left:${indent}px"><span>${escapeHtml(name)}</span>${dot}</button></li>`,
			);
		}
		return rows.join("");
	}

	function showFiles() {
		const box = find("#files");
		if (!project) {
			box.innerHTML = `<p class="empty">No project yet. Run <code>bartleby init</code> and the files will show up here.</p>`;
			return;
		}
		box.style.setProperty("--accent-f", project.accent.soft);
		const directory = project.iconOnly ? "." : escapeHtml(project.name);
		let legend = `<span><i style="background:var(--accent-f)"></i>new</span>`;
		if (project.files.some(({ state }) => state === "changed"))
			legend += `<span><i style="background:var(--ink-muted)"></i>changed</span>`;
		box.innerHTML = `
			<div class="fh"><span class="n">${directory}/</span><span class="c">${project.files.length} files</span></div>
			<div class="ex">
				<div><ul class="tree" aria-label="Files">${treeHtml()}</ul><p class="legend">${legend}</p></div>
				<section class="view" id="view" tabindex="0" aria-label="${escapeHtml(openFile)}">${fileHtml(openFile)}</section>
			</div>`;
	}

	find("#files").addEventListener("click", (event) => {
		const clicked = event.target.closest("button[data-p]");
		if (!clicked) return;
		openFile = clicked.dataset.p;
		for (const button of findAll(".tree button"))
			button.setAttribute("aria-current", button === clicked);
		const view = find("#view");
		view.innerHTML = fileHtml(openFile);
		view.scrollTop = 0;
		view.setAttribute("aria-label", openFile);
	});

	/* ---------- The buttons ---------- */

	find("#flags").addEventListener("input", showForm);
	find("#flags").addEventListener("change", showForm);
	find("#flags").addEventListener("submit", (event) => {
		event.preventDefault();
		void run();
	});

	find("#clear").addEventListener("click", () => {
		if (running) return;
		project = null;
		showFiles();
		clearTerminal();
		find("input[name=cmd][value=init]").checked = true;
		showForm();
	});

	/** Copies `text`, and shows that on the button for a moment. */
	async function copy(text, button) {
		const label = button.textContent;
		try {
			await navigator.clipboard.writeText(text);
			button.textContent = "Copied";
		} catch {
			button.textContent = "Select it to copy";
		}
		setTimeout(() => {
			button.textContent = label;
		}, 1600);
	}
	find("#copycmd").addEventListener("click", (event) =>
		copy(commandLine(readForm()), event.currentTarget),
	);

	/** Makes a first project as the page loads, then fills in the form for another. */
	async function start() {
		clearTerminal();
		showForm();
		skipPauses = true;
		await run();
		skipPauses = false;
		find("#f-name").value = "kettle";
		find("#f-tagline").value = "A timer for tea and other small waits.";
		find("input[name=accent][value=coral]").checked = true;
		showForm();
	}
	void start();

	/* ---------- The look ---------- */

	const ACCENTS = [
		{
			name: "blue",
			feel: "cool and steady",
			use: "For things you rely on without thinking about them",
		},
		{
			name: "teal",
			feel: "bright and exact",
			use: "For things you check, measure, or learn from",
		},
		{
			name: "moss",
			feel: "grounded and unhurried",
			use: "For things you come back to and tend over time",
		},
		{
			name: "coral",
			feel: "warm and friendly",
			use: "For things you use every day and might show a friend",
		},
		{
			name: "plum",
			feel: "quiet and literary",
			use: "For things you read, write, or make",
		},
	];
	find("#look-acc").innerHTML = ACCENTS.map(({ name, feel, use }) => {
		const color = namedAccent(name).soft.toUpperCase();
		return `<div class="it"><span class="sw2" style="background:${color}"></span><span class="n">${capitalize(name)}</span><span class="feel">${feel}</span><span class="u">${use}</span><span class="x">${color}</span></div>`;
	}).join("");

	const BASE_COLORS = [
		{ name: "Paper", token: "--paper", use: "The page itself" },
		{
			name: "Surface",
			token: "--surface",
			use: "A step up from paper: code, cards, quiet panels",
		},
		{
			name: "Rule",
			token: "--rule",
			use: "Thin lines between things, in place of shadows",
		},
		{
			name: "Muted ink",
			token: "--ink-muted",
			use: "Captions, dates, and anything secondary",
		},
		{ name: "Ink", token: "--ink", use: "Everything meant to be read" },
	];

	/** Shows the panel, its switch, and the base colors in `theme`, day or night. */
	function showTheme(theme) {
		const isNight = theme === "night";
		const panel = find("#look-panel");
		panel.classList.toggle("day", !isNight);
		panel.classList.toggle("night", isNight);
		for (const button of findAll("#look-mode button"))
			button.setAttribute("aria-pressed", button.dataset.m === theme);
		find("#look-base").innerHTML = BASE_COLORS.map(({ name, token, use }) => {
			const { light, dark } = lightAndDark(token);
			const color = (isNight ? dark : light).toUpperCase();
			return `<div class="it"><span class="sw2" style="background:${color}"></span><span class="n">${name}</span><span class="u">${use}</span><span class="x">${color}</span></div>`;
		}).join("");
	}

	// The switch starts on the system's theme, and follows it until someone picks one.
	const systemDark = matchMedia("(prefers-color-scheme: dark)");
	let pickedTheme = false;
	function showSystemTheme() {
		if (pickedTheme) return;
		showTheme(systemDark.matches ? "night" : "day");
	}
	find("#look-mode").addEventListener("click", (event) => {
		const clicked = event.target.closest("[data-m]");
		if (!clicked) return;
		pickedTheme = true;
		showTheme(clicked.dataset.m);
	});
	systemDark.addEventListener("change", showSystemTheme);
	showSystemTheme();

	/* ---------- The voice ---------- */

	const REWRITES = [
		{
			surface: "A tagline",
			before:
				"🚀 Bartleby is a blazingly fast, powerful toolkit that supercharges your workflow!",
			after: "A copy clerk for your projects.",
		},
		{
			surface: "An error",
			before: "Error: invalid config",
			after:
				"Could not read bartleby.toml: line 4 isn't valid TOML (unfinished string). Fix line 4 of bartleby.toml, then run `bartleby build site` again.",
		},
		{
			surface: "Release notes",
			before: "Various bug fixes and improvements.",
			after:
				"Templates now include a `CHANGELOG.md`. `--dry-run` prints each path once. Before, it printed each one twice.",
		},
		{
			surface: "A blog intro",
			before: "In today's fast-paced world, developers need better tools.",
			after:
				"Every new project needed the same five files, so I wrote a command that makes them.",
		},
	];
	/** Escaped HTML for `text`, with anything in backticks as inline code. */
	const inlineCode = (text) =>
		escapeHtml(text).replace(/`([^`]+)`/g, "<code>$1</code>");
	find("#pairs").innerHTML = REWRITES.map(
		({ surface, before, after }) =>
			`<div class="pair"><span class="k">${surface}</span><p class="b">${escapeHtml(before)}</p><p>${inlineCode(after)}</p></div>`,
	).join("");

	const WORDS_TO_AVOID =
		/\b(blazingly|seamless(?:ly)?|powerful(?:ly)?|supercharg(?:e|es|ed|ing)|revolutionary|simply|just|easy|easily|leverag(?:e|es|ed|ing)|robust(?:ly|ness)?)\b/gi;
	const EMOJI = /\p{Extended_Pictographic}\uFE0F?/gu;
	const LONGEST_SENTENCE = 25;

	/** Feedback on the words to avoid in `text`. Empty if it has none. */
	function wordProblems(text) {
		const words = (text.match(WORDS_TO_AVOID) ?? []).map((word) =>
			word.toLowerCase(),
		);
		if (words.length === 0) return [];
		const count = words.length === 1 ? "One word" : `${words.length} words`;
		const list = [...new Set(words)].join(", ");
		return [
			`${count} I'd avoid: ${list}. Show what it does instead, with a command or a number.`,
		];
	}

	/** Feedback on the emoji in `text`. Empty if it has none. */
	function emojiProblems(text) {
		const emoji = text.match(EMOJI) ?? [];
		if (emoji.length === 0) return [];
		const count = emoji.length === 1 ? "An emoji" : `${emoji.length} emoji`;
		return [`${count} in prose. The words can carry the meaning on their own.`];
	}

	/** Feedback on each sentence in `text` that's too long. */
	function sentenceProblems(text) {
		const problems = [];
		const sentences = text
			.split(/(?<=[.!?])\s+/)
			.filter((sentence) => sentence.trim());
		for (const [index, sentence] of sentences.entries()) {
			const length = sentence.trim().split(/\s+/).length;
			if (length > LONGEST_SENTENCE)
				problems.push(
					`Sentence ${index + 1} runs ${length} words. Try splitting it in two.`,
				);
		}
		return problems;
	}

	/** What to change in `text`, a sentence or more for each kind of problem. */
	function voiceProblems(text) {
		return [
			...wordProblems(text),
			...emojiProblems(text),
			...sentenceProblems(text),
		];
	}

	function checkVoice() {
		const text = find("#vc-in").value;
		const highlighted = escapeHtml(text)
			.replace(WORDS_TO_AVOID, "<mark>$&</mark>")
			.replace(EMOJI, "<mark>$&</mark>");
		find("#vc-hl").innerHTML =
			highlighted || '<span class="muted">Nothing to check yet.</span>';

		const result = find("#vc-out");
		if (!text.trim()) {
			result.innerHTML = "";
			return;
		}
		const problems = voiceProblems(text);
		if (problems.length === 0) {
			result.innerHTML = `<p class="ok">This reads well: no words to avoid, no emoji, and no sentence over 25 words.</p>`;
			return;
		}
		const items = problems.map((problem) => `<li>${escapeHtml(problem)}</li>`);
		result.innerHTML = `<ul>${items.join("")}</ul>`;
	}

	// The texts that the buttons load, by the number in each one's data-ex.
	const VOICE_EXAMPLES = [
		"🚀 Bartleby is a blazingly fast, powerful toolkit that supercharges your workflow! Simply run the following command to get started.",
		"All my projects need the same few files. Bartleby gives each one the same README, styles, and favicon as the others, so it looks like mine from the first commit.",
	];
	function loadExample(number) {
		find("#vc-in").value = VOICE_EXAMPLES[number];
		checkVoice();
	}
	for (const button of findAll("[data-ex]"))
		button.addEventListener("click", () => loadExample(button.dataset.ex));
	find("#vc-in").addEventListener("input", checkVoice);
	loadExample(0);

	/* ---------- Install ---------- */

	const COMMANDS = [
		{
			command: "bartleby init",
			does: "Starts a project, or adds Bartleby to an existing project. You pick what to add, and Bartleby asks before replacing a file.",
		},
		{
			command: "bartleby add",
			does: "Adds one part at a time to an existing project: styles, readme, icon, social-preview, changelog, github, site, or docs.",
		},
		{
			command: "bartleby build site",
			does: "Builds the project page and docs, ready to publish.",
		},
		{
			command: "bartleby preview site",
			does: "Shows the project page and docs locally, so you can review them before they go live.",
		},
		{
			command: "bartleby draft",
			does: "Writes a draft for you to finish: a blog post, microblog post, or newsletter.",
		},
		{
			command: "bartleby release",
			does: "Sets a new version, updates the changelog, and writes release notes. Then it prints the git commands, so you tag and publish when you're ready.",
		},
		{
			command: "bartleby retire",
			does: "Adds a retirement notice to the README, changelog, and project page. Then it prints the steps to archive the repository, for when you're ready.",
		},
		{
			command: "bartleby check",
			does: "Finds what's broken or unfinished before you release, such as a broken link or an empty section, and shows how to fix it. It also shows where your files differ from what Bartleby would write, such as a section you added to RELEASING.md.",
		},
		{
			command: "bartleby update",
			does: "Updates the project to the version of Bartleby you have. It brings shared files, such as the issue templates, up to date, and asks before replacing one you've edited.",
		},
	];
	find("#cmds").innerHTML = COMMANDS.map(
		({ command, does }) =>
			`<li><code>${command}</code><span>${does}</span></li>`,
	).join("");
})();
