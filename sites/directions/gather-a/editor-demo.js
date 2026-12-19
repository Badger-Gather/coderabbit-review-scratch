/* editor-demo.js — Gather Direction A (refined).
   Shows that the direction's composition stays editable through the kit's
   existing model: hero variants are registry variants
   (data-k-variant-block, the same mechanism the builder's sections use);
   the hero exhibit is replaceable media (image, alt text, and caption
   replaced together); sections can be hidden and reordered. Text itself
   is edited through the Tier 1 content source / Tier 2 edit layer —
   every text on this page carries a data-edit-key.
   This toolbar is a review surface, not a shipped editor. */
const shots = [
  ["../../../assets/media/products/connect-admin.png",
   "Connect's admin home: a sidebar of areas beside tool cards for the roster, adding people, the org chart, hiring, and website forms",
   "Connect", "The admin home, run by your officers."],
  ["../../../assets/media/products/spill-write.png",
   "A SPILL supporter's assignment screen: a five-step path with the response being written at step three",
   "SPILL", "A supporter writing a reply — step three of five."],
  ["../../../assets/media/products/public-home-hero.png",
   "A Public website homepage: the organization's name in poster type and photographs of its programmes in circular crops",
   "Public websites", "A homepage, with the week's sessions on the page."],
];
let shot = 0;
document.getElementById("ed-hero").addEventListener("change", (e) => {
  document.querySelectorAll("[data-k-variant-block]").forEach((s) => { s.hidden = s.dataset.kVariantBlock !== e.target.value; });
});
document.getElementById("ed-img").addEventListener("click", () => {
  shot = (shot + 1) % shots.length;
  const [src, alt, who, what] = shots[shot];
  const img = document.getElementById("ga-hero-img");
  const capWho = document.querySelector('[data-edit-key="ga-hero-cap-who"]');
  const capWhat = document.querySelector('[data-edit-key="ga-hero-cap-what"]');
  const fig = img.closest(".k-shot");
  if (img) { img.src = src; img.alt = alt; }
  if (capWho) capWho.textContent = who;
  if (capWhat) capWhat.textContent = what;
  if (fig) fig.style.setProperty("--shot-accent", `var(--accent-${shot + 1})`);
});
document.getElementById("ed-plans").addEventListener("click", (e) => {
  const s = document.querySelector('[data-demo-section="plans"]');
  s.hidden = !s.hidden;
  e.target.textContent = s.hidden ? "Show plans section" : "Hide plans section";
  e.target.setAttribute("aria-pressed", String(s.hidden));
});
document.getElementById("ed-move").addEventListener("click", (e) => {
  const s = document.querySelector('[data-demo-section="demo"]');
  const next = s.nextElementSibling;
  if (next && e.target.dataset.moved !== "1") {
    s.parentNode.insertBefore(next, s);
    e.target.dataset.moved = "1";
    e.target.textContent = "Move first product section up";
  } else {
    const prev = s.previousElementSibling;
    if (prev) s.parentNode.insertBefore(s, prev);
    e.target.dataset.moved = "";
    e.target.textContent = "Move first product section down";
  }
});
