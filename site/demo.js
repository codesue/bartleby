// The Try it demo, The look, The voice, and Install on Bartleby's own page,
// ported from the design export. The demo is a simulation of Bartleby's output.
// What Bartleby prints and writes comes from demo-data.js, which
// scripts/demo-data.ts records from the real commands (npm run demo).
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
	// The light and dark colors in a token such as --paper: light-dark(#ffffff, #262421).
	const lightDark = (name) => token(name).match(/#[0-9a-f]{6}/gi);
	const NAMES = ["blue", "coral", "moss", "teal", "plum"];
	const ACC = Object.fromEntries(
		NAMES.map((n) => {
			const [light, dark] = lightDark(`--${n}`);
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
	// The recorded output has markers such as %name% where the sample values
	// were. fillIn() puts in the values from the form.
	const DATA = window.BARTLEBY_DEMO;
	// The version that built this page, which is the version the page is for.
	const VERSION = $('meta[name="generator"]').content.replace(/^Bartleby /, "");
	// The Pages workflow runs the newest release in this version's range, such as ^0.2.0.
	const RANGE = `^${VERSION.split(/[.-]/).slice(0, 2).join(".")}.0`;
	const fillIn = (text, values) =>
		text.replace(/%(\w+)%/g, (all, key) => (key in values ? values[key] : all));
	// new quotes a folder name with spaces or symbols in it after cd, in
	// single quotes, as src/shell.ts does.
	const shellPath = (s) =>
		/^[\w./@%+=:,-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
	// The project's values as they appear in a file: TOML strings escape
	// quotes and backslashes, as JSON strings do.
	const fileValues = (path) => {
		const toml = path === "bartleby.toml";
		const v = (s) => (toml ? JSON.stringify(s).slice(1, -1) : s);
		return {
			name: v(F.name),
			tagline: v(F.tagline),
			initial: v(F.initial),
			accent: v(F.acc.key),
			year: YEAR,
			range: RANGE,
		};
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
				: ["bartleby add icon --initial", q(f.initial), "--accent", acc];
		if (f.cmd === "new" && f.license) p.push("--license MIT");
		if (f.dry) p.push("--dry-run");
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
		const a = resolveAcc(f) || { soft: "var(--ink-muted)" };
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
	// What new writes, with or without a license, and the icon files add icon writes.
	const NEW = (license) => DATA.new[license ? "licensed" : "plain"];
	const ICONS = DATA.icon.paths;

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
	// A report line, with what's in brackets at its end muted.
	const R = (text, cls = "") => {
		const [, main, tail] = text.match(/^(.*?)(?: (\([^()]*\)))?$/);
		return L(main, cls, tail);
	};
	// Bartleby's error: what happened and why, then what to do next.
	const fail = async ([what, ...next], values) => {
		await L(fillIn(what, values), "w");
		for (const l of next) await L(fillIn(l, values));
	};
	// add icon checks the initial before the accent.
	const checkCommon = async (f) => {
		if ([...f.initial].length !== 1 || !/^\p{L}$/u.test(f.initial)) {
			await fail(DATA.errors.initial, { value: f.initial });
			return null;
		}
		if (!/^[A-ZÀ-ÖØ-Þ]$/.test(f.initial)) {
			await fail(DATA.errors.notInFont, { value: f.initial });
			return null;
		}
		const a = resolveAcc(f);
		if (!a) await fail(DATA.errors.accent, { value: f.hex });
		// After No, Bartleby asks for another accent. Here, you pick one in the form.
		if (a && !(await contrastOk(a))) return null;
		return a;
	};
	// Prints a question, asks it, and prints the answer after it.
	const askInOutput = async (question) => {
		await L(question);
		const answer = await ask(question);
		$("#now").previousElementSibling.insertAdjacentHTML(
			"beforeend",
			` <span class="m">${answer ? "Yes" : "No"}</span>`,
		);
		return answer;
	};
	// Asks about an accent that makes the letter hard to read, before anything is written.
	const contrastOk = async (a) => {
		const r = ratio(INK, a.soft);
		if (r >= 4.5) return true;
		return askInOutput(
			fillIn(DATA.icon.lowContrast, {
				fill: a.soft,
				// Rounded down, as Bartleby does, so 4.46 reads as 4.4 and never as 4.5.
				ratio: (Math.floor(r * 10) / 10).toFixed(1),
			}),
		);
	};
	async function doNew(f) {
		if (!f.name) return fail(DATA.errors.path, {});
		if (F && F.name === f.name)
			return fail(DATA.errors.folderNotEmpty, { name: f.name });
		if (!f.tagline) return fail(DATA.errors.tagline, {});
		const a = await checkCommon(f);
		if (!a) return;
		const made = NEW(f.license);
		const values = { name: f.name, path: shellPath(f.name) };
		const lines = f.dry ? made.files.dryRun : made.files.done;
		for (const l of lines) await R(fillIn(l, values));
		const notes = f.dry ? made.notes.dryRun : made.notes.done;
		for (const l of notes) await L(fillIn(l, values), "m");
		if (f.dry) return;
		F = {
			name: f.name,
			tagline: f.tagline,
			license: f.license,
			acc: a,
			initial: f.initial,
			icon: null,
			files: made.contents.map(({ path }) => ({ p: path, st: "new" })),
		};
		sel = "README.md";
		renderFiles();
	}
	// Which of the initial and accent changed.
	const changes = (initial, accent) =>
		initial ? (accent ? "both" : "initial") : accent ? "accent" : "none";
	// The report line for bartleby.toml after add icon. The first run also saves
	// where the icons are.
	const savedLine = async (f, a) => {
		const which = changes(f.initial !== F.initial, a.key !== F.acc.key);
		const saved = (F.icon ? DATA.icon.laterConfig : DATA.icon.config)[which];
		await R((f.dry ? saved.dryRun : saved.done)[0]);
		if (!f.dry && (which !== "none" || !F.icon))
			F.files.find((x) => x.p === "bartleby.toml").st = "changed";
	};
	async function doIcon(f) {
		const a = await checkCommon(f);
		if (!a) return;
		// Before new, add icon writes the icons and bartleby.toml in the folder it's in.
		if (!F) {
			const alone = DATA.icon.alone;
			for (const l of f.dry ? alone.dryRun : alone.done) await R(l);
			if (f.dry) return;
			F = {
				name: "",
				tagline: "",
				alone: true,
				acc: a,
				initial: f.initial,
				icon: { soft: a.soft, initial: f.initial },
				files: [...ICONS, "bartleby.toml"].map((p) => ({ p, st: "new" })),
			};
			sel = ICONS[0];
			renderFiles();
			return;
		}
		if (!F.icon) {
			const first = DATA.icon.first;
			for (const l of f.dry ? first.dryRun : first.done) await R(l);
			if (!f.dry) for (const x of F.files) x.st = "";
			await savedLine(f, a);
			if (f.dry) return;
			F.files.push(...ICONS.map((p) => ({ p, st: "new" })));
			F.icon = { soft: a.soft, initial: f.initial };
			F.acc = a;
			F.initial = f.initial;
			sel = ICONS[0];
			renderFiles();
			return;
		}
		const which = changes(f.initial !== F.icon.initial, a.soft !== F.icon.soft);
		if (which === "none") {
			const same = DATA.icon.same;
			for (const l of f.dry ? same.dryRun : same.done) await R(l);
			return savedLine(f, a);
		}
		const replace = DATA.icon.replace[which];
		// A dry run never asks: it says it would ask before replacing each file.
		if (f.dry) {
			for (const l of replace.dryRun) await R(l);
			return savedLine(f, a);
		}
		const yes = [];
		for (const qn of replace.questions) yes.push(await askInOutput(qn));
		for (let i = 0; i < ICONS.length; i++)
			await R(yes[i] ? replace.replaced[i] : replace.kept[i]);
		for (const x of F.files) x.st = "";
		await savedLine(f, a);
		ICONS.forEach((p, i) => {
			if (yes[i]) F.files.find((x) => x.p === p).st = "changed";
		});
		if (yes[0]) F.icon = { soft: a.soft, initial: f.initial };
		F.acc = a;
		F.initial = f.initial;
		sel = ICONS[0];
		renderFiles();
	}

	const accVars = (a) =>
		`--accent-soft:${a.soft};--accent:${a.light ? `light-dark(${a.light},${a.dark})` : "var(--ink)"}`;
	// README.md rendered, with HTML-escaped values put in.
	const readme = () => {
		const values = Object.fromEntries(
			Object.entries(fileValues("README.md")).map(([k, v]) => [k, esc(v)]),
		);
		return `<div class="readme" style="${accVars(F.acc)}">${fillIn(NEW(F.license).readme, values)}</div>`;
	};
	const text = (p) => {
		if (F.alone) return fillIn(DATA.icon.alone.toml, fileValues(p));
		const { text } = NEW(F.license).contents.find((x) => x.path === p);
		const filled = fillIn(text, fileValues(p));
		// add icon saves where the icons are after everything new saved.
		if (p === "bartleby.toml" && F.icon)
			return `${filled.trimEnd()}\n${DATA.icon.savedDirectory}\n`;
		return filled;
	};
	const viewFor = (p) => {
		if (p === "README.md") return readme();
		if (p.endsWith(".png")) {
			const big = p.includes("apple");
			return `<div class="pngs"><figure>${mark(F.icon.initial, F.icon.soft, big ? 180 : 32, F.alone ? "Icon" : `${F.name} icon`)}<figcaption>${big ? "180" : "32"} px, rendered from favicon.svg</figcaption></figure></div>`;
		}
		if (p.endsWith(".svg"))
			return `<div class="pngs">${[96, 48, 24].map((s) => `<figure>${mark(F.icon.initial, F.icon.soft, s)}<figcaption>${s} px</figcaption></figure>`).join("")}</div><pre style="margin-top:var(--space-5)"><code>${esc(fillIn(DATA.icon.svg, { fill: F.icon.soft }))}</code></pre><p class="cap">The letter is Charter's outline, written as a path, so it looks the same everywhere without fonts. The path is shortened here.</p>`;
		return `<pre><code>${esc(text(p))}</code></pre>`;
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
		box.innerHTML = `<div class="fh"><span class="n">${F.alone ? "." : esc(F.name)}/</span><span class="c">${F.files.length} files</span></div>
    <div class="ex"><div><ul class="tree" aria-label="Files">${rows}</ul><p class="legend"><span><i style="background:var(--accent-f)"></i>new</span>${any ? '<span><i style="background:var(--ink-muted)"></i>changed</span>' : ""}</p></div>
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
			"blue",
			"Cool and steady",
			"For things you rely on without thinking about them",
		],
		[
			"teal",
			"Bright and exact",
			"For things you check, measure, or learn from",
		],
		[
			"moss",
			"Grounded and unhurried",
			"For things you come back to and tend over time",
		],
		[
			"coral",
			"Warm and friendly",
			"For things you use every day and might show a friend",
		],
		["plum", "Quiet and literary", "For things you read, write, or make"],
	];
	const LOOK_BASE = [
		["Paper", "--paper", "The page itself"],
		["Surface", "--surface", "A step up from paper: code, cards, quiet panels"],
		["Rule", "--rule", "Thin lines between things, in place of shadows"],
		["Muted ink", "--ink-muted", "Captions, dates, and anything secondary"],
		["Ink", "--ink", "Everything meant to be read"],
	];
	$("#look-acc").innerHTML = LOOK_ACC.map(([n, feel, use]) => {
		const c = ACC[n].soft.toUpperCase();
		return `<div class="it"><span class="sw2" style="background:${c}"></span><span class="n">${cap(n)}</span><span class="feel">${feel.toLowerCase()}</span><span class="u">${use}</span><span class="x">${c}</span></div>`;
	}).join("");
	let lookNight = false;
	const paintLook = () => {
		$("#look-panel").classList.toggle("night", lookNight);
		$("#look-base").innerHTML = LOOK_BASE.map(([n, name, u]) => {
			const [light, dark] = lightDark(name);
			const c = (lookNight ? dark : light).toUpperCase();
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
			"Could not read bartleby.toml: line 4 isn't valid TOML (unfinished string). Fix line 4 of bartleby.toml, then run the command again.",
		],
		[
			"Release notes",
			"Various bug fixes and improvements.",
			"Templates now include a CHANGELOG.md. Fixed: --dry-run printed each path twice.",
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
		"I start a lot of projects, and every one begins the same way. Bartleby gives a new project the same README, styles, and favicon as the others, so it looks like mine from the first commit.",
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
		[
			"bartleby new",
			"Makes a new folder with a README, changelog, GitHub templates, and project page.",
		],
		[
			"bartleby init",
			"Adds Bartleby to a project you already have. You pick what to add, and it asks before replacing a file.",
		],
		[
			"bartleby add",
			"Adds one thing at a time to a project you already have: styles, readme, icon, changelog, github, or site.",
		],
		[
			"bartleby build",
			"Builds the project page from site/index.md, ready to publish.",
		],
		[
			"bartleby draft",
			"Writes a draft when you ask for one: a blog post for your site, or a microblog post or newsletter for you to post or send.",
		],
		[
			"bartleby release",
			"Bumps the version, updates the changelog, and writes release notes. It prints the git commands and leaves tagging and publishing to you.",
		],
		[
			"bartleby retire",
			"Adds a retirement notice to the README, changelog, and project page. It prints the steps to archive the repository and leaves them to you.",
		],
		[
			"bartleby check",
			"Lists problems that would stop a release or the project page, and says how to fix them. It also lists differences from Bartleby.",
		],
		[
			"bartleby update",
			"Updates the project to the Bartleby you have. It asks before replacing a file, and never changes your README or changelog.",
		],
	];
	$("#cmds").innerHTML = CMDS.map(
		([c, d]) => `<li><code>${c}</code><span>${d}</span></li>`,
	).join("");
}
