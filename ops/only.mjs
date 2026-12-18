/* ONLY= on a sweep (npm run a11y, editable, click-through): `ONLY=home,case-screen npm run a11y` checks only the pages or
 * screens with one of the comma-separated words (any case) at the start of a word in their name, so "home" takes
 * home-break and "case: review", but "mail" takes the mail screen and not email; the sweep skips the setup only the
 * others need. For fixing one screen: the full sweep runs once, before the commit. */

/* Whether `word` starts at a word in `name`: at its start, or after anything not a letter or digit. */
export function startsWord(name, word) {
  const n = name.toLowerCase();
  for (let i = n.indexOf(word); i !== -1; i = n.indexOf(word, i + 1)) if (i === 0 || !/[a-z0-9]/.test(n[i - 1])) return true;
  return false;
}

export function only(raw = process.env.ONLY) {
  const words = String(raw || "").split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);
  const matches = (name) => words.some((w) => startsWord(name, w));
  const seen = new Set();   // a screen loaded and then checked is asked about twice
  return {
    partial: words.length > 0,
    /* One page or screen: checked unless ONLY leaves it out. */
    wanted(name) {
      if (words.length && !matches(name)) return false;
      seen.add(name);
      return true;
    },
    /* A block of setup (a fictional SPILL, an application) that only these names need. */
    any: (names) => !words.length || names.some(matches),
    /* The closing line of a partial run: the words that matched nothing (a typo, or a screen renamed), and the reminder. */
    summary() {
      if (!words.length) return "";
      const none = words.filter((w) => ![...seen].some((n) => startsWord(n, w)));
      return `ONLY=${words.join(",")}: ${seen.size} checked, a partial sweep${none.length ? `; nothing matched ${none.map((w) => `"${w}"`).join(", ")}` : ""}. Run the full sweep once before the commit.`;
    },
  };
}
