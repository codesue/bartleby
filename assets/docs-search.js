// Search for docs pages. It gets the pages' text from search.json the first time
// someone opens search, and looks through it here, so nothing goes to another
// service. Without JavaScript, there's no Search button, and everything else
// works.
//
// The Astro version of the docs has a copy of this file, so keep the two the same.

// Everything is inside a function, so no name here becomes a global.
(() => {
	/** The most results to show. */
	const LIMIT = 8;

	const dialog = document.querySelector(".docs-search");
	const opener = document.querySelector("[data-search]");
	if (!dialog || !opener) return;

	const input = dialog.querySelector("input");
	const list = dialog.querySelector("ul");
	const message = dialog.querySelector("[role=status]");

	/** Where the text to search is. */
	const index = new URL(dialog.dataset.index, location.href);

	/**
	 * The directory the index is in, which its addresses start from. They can't
	 * start from the index itself: an address that's only "#heading" would open
	 * search.json.
	 */
	const directory = new URL(".", index);

	/** The text under each heading, once it's loaded: its page, heading, url, and text. */
	let sections;

	/** All the text in the docs, in lowercase, and each word in it. */
	let allText = "";
	let allWords = [];

	/** Gets the text to search. */
	async function load() {
		const response = await fetch(index);
		if (!response.ok) throw new Error(response.statusText);
		sections = await response.json();
		allText = sections
			.map(({ page, heading, text }) => `${page} ${heading} ${text}`)
			.join(" ")
			.toLowerCase();
		allWords = [...new Set(allText.match(/[\p{L}\p{M}\p{N}_]+/gu))];
	}

	/** How many letters to add, remove, change, or swap to turn one word into the other. */
	function difference(from, to) {
		let twoBack = [];
		let last = Array.from({ length: to.length + 1 }, (_, i) => i);
		for (let i = 1; i <= from.length; i++) {
			const row = [i];
			for (let j = 1; j <= to.length; j++) {
				const change = from[i - 1] === to[j - 1] ? 0 : 1;
				row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + change);
				const swapped = from[i - 1] === to[j - 2] && from[i - 2] === to[j - 1];
				if (swapped) row[j] = Math.min(row[j], twoBack[j - 2] + 1);
			}
			twoBack = last;
			last = row;
		}
		return last[to.length];
	}

	/**
	 * The word itself if it's in the docs, even inside a longer word. Otherwise,
	 * the most similar word that is, to help with a typo or a plural. A similar
	 * word starts with the same letter, and differs by one letter, or by two if
	 * the word is long. With none, it's the word itself, which finds nothing.
	 */
	function wordToFind(word) {
		if (word.length < 4 || allText.includes(word)) return word;
		let best = word;
		let most = word.length < 8 ? 1 : 2;
		for (const other of allWords) {
			if (other[0] !== word[0]) continue;
			if (Math.abs(other.length - word.length) > most) continue;
			const letters = difference(word, other);
			if (letters > most) continue;
			best = other;
			// From here on, only a closer word will do.
			most = letters - 1;
		}
		return best;
	}

	/** How well a section matches, or 0 if a word is missing. Titles count most, then headings. */
	function score(section, words) {
		const title = section.page.toLowerCase();
		const heading = section.heading.toLowerCase();
		const text = section.text.toLowerCase();
		let total = 0;
		for (const word of words) {
			let points = 0;
			if (text.includes(word)) points = 1;
			if (title.includes(word)) points = section.heading ? 2 : 6;
			if (heading.includes(word)) points = 4;
			if (points === 0) return 0;
			total += points;
		}
		return total;
	}

	/** The text around the first word that's in it, cut only between words. */
	function excerpt(text, words) {
		const lower = text.toLowerCase();
		const found = words
			.map((word) => lower.indexOf(word))
			.filter((at) => at >= 0);
		const at = found.length > 0 ? Math.min(...found) : 0;
		const start = at < 40 ? 0 : text.indexOf(" ", at - 40) + 1;
		const space = text.indexOf(" ", start + 110);
		const end = space === -1 ? text.length : space;
		return `${start > 0 ? "… " : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
	}

	/** A section as an item in the list of results. */
	function result(section, words) {
		const link = document.createElement("a");
		link.href = new URL(section.url, directory).href;
		link.textContent = section.heading
			? `${section.page}: ${section.heading}`
			: section.page;
		const about = document.createElement("p");
		about.textContent = excerpt(section.text, words);
		const item = document.createElement("li");
		item.append(link, about);
		return item;
	}

	/** Shows the results for what's in the field. */
	function search() {
		if (!sections) return;
		const typed = input.value.toLowerCase().split(/\s+/).filter(Boolean);
		list.replaceChildren();
		message.textContent = "";
		if (typed.length === 0) return;
		const words = typed.map(wordToFind);
		const found = sections
			.map((section) => ({ section, points: score(section, words) }))
			.filter(({ points }) => points > 0)
			.sort((a, b) => b.points - a.points)
			.slice(0, LIMIT);
		list.append(...found.map(({ section }) => result(section, words)));
		if (found.length > 0) return;
		message.textContent = `No results for "${input.value.trim()}".`;
		// A result has every word, so with more than one, fewer can find more.
		if (typed.length > 1) message.textContent += " Try fewer words.";
	}

	async function open() {
		if (dialog.open) return;
		dialog.showModal();
		input.select();
		if (sections) return;
		try {
			await load();
			search();
		} catch {
			message.textContent =
				"Could not load search. Check your connection, then open it again.";
		}
	}

	const onApple = /Mac|iPhone|iPad/.test(navigator.platform);
	opener.querySelector("kbd").textContent = onApple ? "⌘K" : "Ctrl+K";
	opener.hidden = false;
	opener.addEventListener("click", open);
	input.addEventListener("input", search);
	addEventListener("keydown", (event) => {
		if (event.key !== "k" || !(event.metaKey || event.ctrlKey)) return;
		event.preventDefault();
		void open();
	});
	dialog.addEventListener("click", (event) => {
		// A click on the dialog itself is a click outside its contents.
		if (event.target === dialog) dialog.close();
		// A result on this page only moves the page, so get out of its way.
		if (event.target.closest("li a")) dialog.close();
	});
	// While an iPhone's keyboard is up, a swipe moves the page behind search, so a
	// swipe puts the keyboard away. https://bugs.webkit.org/show_bug.cgi?id=240860
	// It's on the window because the dimmed page is outside the dialog.
	addEventListener(
		"touchmove",
		(event) => {
			// Let people pinch to zoom, and swipe to move around while zoomed in.
			const zoomed = visualViewport && visualViewport.scale > 1;
			if (!dialog.open || event.touches.length > 1 || zoomed) return;
			input.blur();
			const scrolls = dialog.scrollHeight > dialog.clientHeight;
			if (event.target === dialog || !scrolls) event.preventDefault();
		},
		{ passive: false },
	);
	dialog
		.querySelector("button")
		.addEventListener("click", () => dialog.close());
	dialog.querySelector("form").addEventListener("submit", (event) => {
		// Enter opens the first result.
		const first = list.querySelector("a");
		if (!first) return;
		event.preventDefault();
		first.click();
	});
})();
