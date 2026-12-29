// Starts a long list of contents at the page you're on, and closes the card when
// the window gets wide enough for the list. Without JavaScript, the list starts
// at the top, and everything else works.

const contents = document.querySelector(".docs-contents");

/** In a list that's longer than its box, start at the page you're on. */
function startAtCurrent() {
	const current = contents?.querySelector("[aria-current]");
	if (contents && current)
		contents.scrollTop = current.offsetTop - contents.clientHeight / 2;
}

// Beside the page, the list is always there. In a card, it's there once it opens.
startAtCurrent();
contents?.addEventListener("toggle", startAtCurrent);

// WebKit can run this script before the styles load, when the list can't scroll
// yet. So once they're there, try again, unless you've scrolled the list already.
addEventListener("load", () => {
	if (contents?.scrollTop === 0) startAtCurrent();
});

// A wider window has room for the list beside the page, so close the card. The
// width is the one under Narrow windows in docs.css.
matchMedia("(width >= 74rem)").addEventListener("change", () => {
	contents?.hidePopover();
});
