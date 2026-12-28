// Adds a Copy button to each block of code on the page. The buttons' styles are
// in bartleby.css. Without JavaScript, there are no buttons, and everything else
// works.

// Everything is inside a function, so no name here becomes a global.
(() => {
	/** How long the button shows a check after copying, in milliseconds. */
	const COPIED_FOR = 2000;

	/** An icon for the button, from the paths in `path`. */
	const icon = (path, color = "currentColor") =>
		`<svg viewBox="0 0 16 16" fill="none" stroke="${color}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

	const SHEETS = icon(
		"M7.25 5.5h5A1.75 1.75 0 0 1 14 7.25v5A1.75 1.75 0 0 1 12.25 14h-5a1.75 1.75 0 0 1-1.75-1.75v-5A1.75 1.75 0 0 1 7.25 5.5ZM3.5 10.5h-.25A1.25 1.25 0 0 1 2 9.25v-6A1.25 1.25 0 0 1 3.25 2h6a1.25 1.25 0 0 1 1.25 1.25v.25",
	);
	const CHECK = icon("m3 8.5 3.25 3.25L13 4.75", "var(--accent)");

	/**
	 * True for code in a custom element, such as Callie's <callie-py>. That code
	 * belongs to the element, which may have a Copy button of its own.
	 */
	function isInCustomElement(element) {
		for (let at = element.parentElement; at; at = at.parentElement)
			if (at.localName.includes("-")) return true;
		return false;
	}

	/** Copies the code in `pre`, and shows a check on `button` for a moment. */
	async function copy(pre, button) {
		try {
			await navigator.clipboard.writeText(pre.textContent.trimEnd());
			button.title = "Copied";
			button.innerHTML = CHECK;
		} catch {
			// The browser said no, so select the code for the reader to copy.
			getSelection().selectAllChildren(pre);
			button.title = "Selected";
		}
	}

	/** Puts `pre` in a box with a Copy button. */
	function addButton(pre) {
		const button = document.createElement("button");
		button.type = "button";
		button.title = "Copy";
		button.innerHTML = SHEETS;

		let timer;
		button.addEventListener("click", async () => {
			clearTimeout(timer);
			await copy(pre, button);
			timer = setTimeout(() => {
				button.title = "Copy";
				button.innerHTML = SHEETS;
			}, COPIED_FOR);
		});

		// The first line leaves room for the button, so a long one scrolls clear of it.
		const [firstLine] = pre.textContent.split("\n", 1);
		pre.style.setProperty("--first-line", `${firstLine.length}ch`);

		const box = document.createElement("div");
		box.className = "copyable";
		pre.replaceWith(box);
		box.append(pre, button);
	}

	// A wide part is a figure or a demo, so its code is part of the picture.
	for (const code of document.querySelectorAll("pre > code")) {
		const pre = code.parentElement;
		if (pre.closest(".wide, .copyable") || isInCustomElement(pre)) continue;
		addButton(pre);
	}
})();
