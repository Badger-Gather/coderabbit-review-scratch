// Gallery suite: every component page loads, passes an axe scan
// (WCAG 2.0/2.1/2.2 A + AA), matches its visual baseline at desktop and
// mobile widths, and its interactive behaviour works.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// The page list derives from the component registry (components/
// registry.json) — the single source of truth (refinement Pass 9).
// Adding a component to the registry adds its gallery tests; the
// registry check reports any drift.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const registry = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "components", "registry.json"), "utf8"));
const PAGES = [...registry.components.map((c) => c.name).sort(), "tokens", "index"];

for (const name of PAGES) {
  test(`gallery/${name} — axe clean`, async ({ page }) => {
    await page.goto(`/gallery/${name}.html`);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations, results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`).join("\n")).toEqual([]);
  });
  test(`gallery/${name} — visual baseline (desktop)`, async ({ page }) => {
    await page.goto(`/gallery/${name}.html`);
    await expect(page).toHaveScreenshot(`${name}-desktop.png`, { fullPage: true, maxDiffPixelRatio: 0.01 });
  });
  test(`gallery/${name} — visual baseline (mobile)`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/gallery/${name}.html`);
    await expect(page).toHaveScreenshot(`${name}-mobile.png`, { fullPage: true, maxDiffPixelRatio: 0.01 });
  });
}

test("segmented-control — arrow keys move between tabs", async ({ page }) => {
  await page.goto("/gallery/segmented-control.html");
  const first = page.getByRole("tab", { name: "First" });
  await first.click();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Second" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("Second panel content.");
});

test("segmented-control — repaint variant toggles aria-pressed and repaints the box", async ({ page }) => {
  await page.goto("/gallery/segmented-control.html");
  const group = page.getByRole("group", { name: "Example repaint switch" });
  const cards = group.getByRole("button", { name: "Cards" });
  const list = group.getByRole("button", { name: "List" });
  await expect(cards).toHaveAttribute("aria-pressed", "true");
  await expect(list).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("[data-seg-box]")).toContainText("Cards view repainted.");
  await list.click();
  await expect(list).toHaveAttribute("aria-pressed", "true");
  await expect(cards).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("[data-seg-box]")).toContainText("List view repainted.");
  await expect(page.getByRole("tablist")).toHaveCount(1);
});

test("accordion — button expands its panel", async ({ page }) => {
  await page.goto("/gallery/accordion.html");
  const btn = page.getByRole("button", { name: "First question" });
  await expect(btn).toHaveAttribute("aria-expanded", "false");
  await btn.click();
  await expect(btn).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#acc-1")).toBeVisible();
});

test("mobile-nav — toggle opens the panel, Escape closes it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/gallery/mobile-nav.html");
  const toggle = page.locator("[data-mnav-toggle]");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#k-mnav-panel")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("dialog — opens, confirms via event, focus returns to opener", async ({ page }) => {
  await page.goto("/gallery/dialog.html");
  const opener = page.getByRole("button", { name: "Remove example item" }).first();
  await opener.click();
  const dialog = page.locator("#confirm-example");
  await expect(dialog).toBeVisible();
  await page.evaluate(() => { window.__confirmed = false; document.getElementById("confirm-example").addEventListener("k-dialog-confirm", () => { window.__confirmed = true; }); });
  await page.getByRole("button", { name: "Remove item" }).click();
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => window.__confirmed)).toBe(true);
  await expect(opener).toBeFocused();
});

test("wizard-shell — steps advance and the finish button appears on the review step", async ({ page }) => {
  await page.goto("/gallery/wizard-shell.html");
  await page.getByRole("button", { name: "Start Wizard: Example Flow" }).click();
  await expect(page.locator('[data-step="1"]')).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator('[data-step="2"]')).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator('[data-step="3"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm and finish" })).toBeVisible();
});

test("toast-status — kitToast renders a dismissible message", async ({ page }) => {
  await page.goto("/gallery/toast-status.html");
  await page.getByRole("button", { name: "Show success toast" }).click();
  const toast = page.locator(".k-toast--success");
  await expect(toast).toContainText("Saved. Your change is live.");
  await toast.getByRole("button", { name: "Dismiss" }).click();
  await expect(toast).toHaveCount(0);
});

test("safety-exit — a press opens the destination in a new tab and replaces this page", async ({ page, context }) => {
  await context.route("https://www.google.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>elsewhere</title><p>elsewhere</p>" }));
  await page.goto("/gallery/safety-exit.html");
  // The destination rule: only a complete https address, exactly as written, counts.
  expect(await page.evaluate(() => window.KitSafetyExit.destinationFor("https://example.org/leave"))).toBe("https://example.org/leave");
  expect(await page.evaluate(() => window.KitSafetyExit.destinationFor("http://example.org/"))).toBe("https://www.google.com/");
  expect(await page.evaluate(() => window.KitSafetyExit.destinationFor("javascript:alert(1)"))).toBe("https://www.google.com/");
  expect(await page.evaluate(() => window.KitSafetyExit.destinationFor(""))).toBe("https://www.google.com/");
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Safety Exit" }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState();
  expect(popup.url()).toContain("https://www.google.com/");
  await page.waitForURL("https://www.google.com/**");
});

test("safety-exit — Shift three times leaves; Escape three times does not", async ({ page, context }) => {
  await context.route("https://www.google.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>elsewhere</title><p>elsewhere</p>" }));
  await page.goto("/gallery/safety-exit.html");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  expect(page.url()).toContain("/gallery/safety-exit.html");
  await page.keyboard.press("Shift");
  await page.keyboard.press("Shift");
  await page.keyboard.press("Shift");
  await page.waitForURL("https://www.google.com/**");
});

test("safety-exit — the pill stays reachable inside a modal dialog", async ({ page }) => {
  await page.goto("/gallery/safety-exit.html");
  await page.getByRole("button", { name: "Open example dialog" }).click();
  const dialog = page.locator("#safety-exit-demo-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("[data-safety-exit]")).toHaveCount(1);
  await expect(dialog.getByRole("link", { name: "Safety Exit" })).toBeVisible();
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(dialog).toBeHidden();
  await expect(dialog.locator("[data-safety-exit]")).toHaveCount(0);
  await expect(page.locator(".g-stage > [data-safety-exit]")).toHaveCount(1);
});

test("read-state — KitReadState draws the loading, failed and loaded states, and the failed state's retry runs", async ({ page }) => {
  await page.goto("/gallery/read-state.html");
  const region = page.locator("[data-read-state]").first();
  await region.evaluate((el) => {
    window.__retried = false;
    window.KitReadState.setState(el, "failed", { onRetry: () => { window.__retried = true; } });
  });
  await expect(region).toHaveAttribute("data-read-state", "failed");
  await expect(region).toContainText("This could not be loaded.");
  await region.getByRole("button", { name: "Try again" }).click();
  expect(await page.evaluate(() => window.__retried)).toBe(true);
  await region.evaluate((el) => window.KitReadState.setState(el, "loading"));
  await expect(region).toHaveAttribute("aria-busy", "true");
  await expect(region).toContainText("Loading…");
  await region.evaluate((el) => window.KitReadState.setState(el, "loaded", { content: "Loaded content." }));
  await expect(region).toHaveAttribute("data-read-state", "loaded");
  await expect(region).toContainText("Loaded content.");
  await expect(region).not.toHaveAttribute("aria-busy", "true");
});

test("schema-form — error state is tied to its field", async ({ page }) => {
  await page.goto("/gallery/schema-form.html");
  const email = page.locator("#f-email");
  await expect(email).toHaveAttribute("aria-invalid", "true");
  const describedby = await email.getAttribute("aria-describedby");
  expect(describedby).toContain("f-email-error");
  await expect(page.locator("#f-email-error")).toContainText("name@example.org");
});

test("showcase-tabs — arrow keys move between feature tabs", async ({ page }) => {
  await page.goto("/gallery/showcase-tabs.html");
  const first = page.getByRole("tab", { name: "First feature" });
  await first.click();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Second feature" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#show-panel-2")).toBeVisible();
  await expect(page.locator("#show-panel-1")).toBeHidden();
});

test("admin-shell — search filters tool cards and shows the no-results line", async ({ page }) => {
  await page.goto("/gallery/admin-shell.html");
  await page.getByLabel("Find in Admin").fill("dues");
  await expect(page.locator("[data-admin-card]:visible")).toHaveCount(1);
  await page.getByLabel("Find in Admin").fill("zzzz");
  await expect(page.locator("[data-admin-noresults]")).toBeVisible();
});

test("faq-section — accordion behaviour works inside the section wrapper", async ({ page }) => {
  await page.goto("/gallery/faq-section.html");
  const btn = page.getByRole("button", { name: /First question/ });
  await btn.click();
  await expect(btn).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#faq-1")).toBeVisible();
});

test("aria snapshot — segmented control tablist", async ({ page }) => {
  await page.goto("/gallery/segmented-control.html");
  await expect(page.getByRole("tablist")).toMatchAriaSnapshot(`
    - tablist "Example tabs":
      - tab "First" [selected]
      - tab "Second"
      - tab "Third"
  `);
});

test("motion-overlay — menu and popover open from their triggers and close; dialog opens and closes", async ({ page }) => {
  await page.goto("/gallery/motion-overlay.html");
  const menuBtn = page.getByRole("button", { name: "Open menu" });
  await menuBtn.click();
  await expect(menuBtn).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#motion-menu-example")).toBeVisible();
  // Origin is set from the trigger (Connect's setOrigin behaviour).
  expect(await page.locator("#motion-menu-example").evaluate((el) => el.style.transformOrigin)).toMatch(/px/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#motion-menu-example")).toBeHidden();
  await expect(menuBtn).toHaveAttribute("aria-expanded", "false");

  await page.getByRole("button", { name: "Open popover" }).click();
  await expect(page.locator("#motion-popover-example")).toBeVisible();
  await page.getByRole("button", { name: "Close popover" }).click();
  await expect(page.locator("#motion-popover-example")).toBeHidden();

  await page.getByRole("button", { name: "Open dialog" }).click();
  await expect(page.locator("#motion-dialog-example")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#motion-dialog-example")).toBeHidden();
});

test("motion-overlay — reduced motion opens instantly with no scale", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/gallery/motion-overlay.html");
  await page.getByRole("button", { name: "Open popover" }).click();
  const pop = page.locator("#motion-popover-example");
  await expect(pop).toBeVisible();
  expect(await pop.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  await page.getByRole("button", { name: "Close popover" }).click();
  await expect(pop).toBeHidden();
});

test("motion-feedback — pulse, shake, stagger replay, and badge trail run on demand", async ({ page }) => {
  await page.goto("/gallery/motion-feedback.html");
  await page.getByRole("button", { name: "Pulse success" }).click();
  await expect(page.locator("#motion-success-example")).toHaveClass(/k-motion-pulse/);
  await page.getByRole("button", { name: "Shake error" }).click();
  const err = page.locator("#motion-error-example");
  await expect(err).toHaveClass(/k-motion-shake/);
  // The remedy text and reference stay put beside the shake.
  await expect(err).toContainText("Check your connection and try again");
  await expect(err).toContainText("Reference:");
  await page.getByRole("button", { name: "Replay stagger" }).click();
  await expect(page.locator("#motion-stagger-example li")).toHaveCount(4);
  await page.getByRole("button", { name: "Replay badge trail" }).click();
  await expect(page.locator("#motion-badge-example")).toBeVisible();
});

test("motion-overlay — rapid toggle reopening mid-exit stays open", async ({ page }) => {
  await page.goto("/gallery/motion-overlay.html");
  const menuBtn = page.getByRole("button", { name: "Open menu" });
  const menu = page.locator("#motion-menu-example");
  // Open, close, reopen 30ms into the 144ms exit — the pending close
  // must be cancelled, not fire ~240ms after the close began.
  await page.evaluate(async () => {
    const btn = document.querySelector('[data-motion-toggle="motion-menu-example"]');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    btn.click();
    await sleep(300); // entrance settled
    btn.click(); // close begins
    await sleep(30); // mid-exit
    btn.click(); // reopen
  });
  await page.waitForTimeout(600); // well past the old backstop
  await expect(menu).toBeVisible();
  await expect(menuBtn).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
});

test("motion-overlay — replacement overlaps the exiting surface, no blank beat", async ({ page }) => {
  await page.goto("/gallery/motion-overlay.html");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.waitForTimeout(300);
  const overlap = await page.evaluate(() => {
    const menu = document.getElementById("motion-menu-example");
    const pop = document.getElementById("motion-popover-example");
    window.KitMotion.close(menu);
    window.KitMotion.open(pop, document.querySelector('[data-motion-toggle="motion-popover-example"]'));
    return {
      menuVisible: !menu.hidden,
      menuState: menu.getAttribute("data-motion-state"),
      popVisible: !pop.hidden,
    };
  });
  expect(overlap).toEqual({ menuVisible: true, menuState: "exiting", popVisible: true });
  await expect(page.locator("#motion-menu-example")).toBeHidden();
  await expect(page.locator("#motion-popover-example")).toBeVisible();
});

test("motion-overlay — switchTheme restores transitions, even when apply throws", async ({ page }) => {
  await page.goto("/gallery/motion-overlay.html");
  const result = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const root = document.documentElement;
    window.KitMotion.switchTheme(() => { root.dataset.theme = "dark"; });
    const duringSwitch = root.classList.contains("k-theme-switching");
    await sleep(150);
    const afterSwitch = root.classList.contains("k-theme-switching");
    const theme = root.dataset.theme;
    let threw = false;
    try {
      window.KitMotion.switchTheme(() => { throw new Error("apply failed"); });
    } catch { threw = true; }
    await sleep(150);
    const afterThrow = root.classList.contains("k-theme-switching");
    delete root.dataset.theme;
    return { duringSwitch, afterSwitch, theme, threw, afterThrow };
  });
  expect(result).toEqual({
    duringSwitch: true, afterSwitch: false, theme: "dark", threw: true, afterThrow: false,
  });
});

test("motion-overlay — one Escape closes only the topmost surface (dialog over menu)", async ({ page }) => {
  const openMenuAndDialog = async () => {
    await page.goto("/gallery/motion-overlay.html");
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.locator("#motion-menu-example")).toBeVisible();
    await page.evaluate(() => document.querySelector('[data-motion-open="motion-dialog-example"]').click());
    await expect(page.locator("#motion-dialog-example")).toBeVisible();
  };
  await openMenuAndDialog();
  await page.keyboard.press("Escape");
  await expect(page.locator("#motion-dialog-example")).toBeHidden();
  // The menu underneath survives the dialog's Escape…
  await expect(page.locator("#motion-menu-example")).toBeVisible();
  // …and closes on its own Escape.
  await page.keyboard.press("Escape");
  await expect(page.locator("#motion-menu-example")).toBeHidden();

  // Same under reduced motion, where the dialog closes instantly.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openMenuAndDialog();
  await page.keyboard.press("Escape");
  await expect(page.locator("#motion-dialog-example")).toBeHidden();
  await expect(page.locator("#motion-menu-example")).toBeVisible();
});

test("motion-overlay — per-surface exit override is honored; origin measured unscaled on mid-exit reopen", async ({ page }) => {
  await page.goto("/gallery/motion-overlay.html");
  const pop = page.locator("#motion-popover-example");
  await page.evaluate(() => {
    document.getElementById("motion-popover-example").style.setProperty("--_motion-out", "700ms");
  });
  await page.getByRole("button", { name: "Open popover" }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Close popover" }).click();
  await page.waitForTimeout(350); // past the 160ms token + 80ms backstop
  await expect(pop).toBeVisible();
  await expect(pop).toHaveAttribute("data-motion-state", "exiting");
  await expect(pop).toBeHidden(); // …but the 700ms exit does finish

  // Origin: shrink the start scale and stretch the exit so the surface
  // is visibly scaled when reopened mid-exit; the origin must still be
  // the trigger centre in unscaled surface coordinates.
  const origin = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const menu = document.getElementById("motion-menu-example");
    const btn = document.querySelector('[data-motion-toggle="motion-menu-example"]');
    menu.style.setProperty("--motion-popover-scale", "0.5");
    menu.style.setProperty("--_motion-out", "800ms");
    btn.click();
    await sleep(300);
    btn.click(); // close: exits toward scale(0.5) over 800ms
    await sleep(400); // mid-exit, surface scaled well below 1
    btn.click(); // reopen mid-exit
    const set = menu.style.transformOrigin.split(/\s+/).map(parseFloat);
    await sleep(400); // entrance settled, scale back to 1
    const t = btn.getBoundingClientRect();
    const r = menu.getBoundingClientRect();
    return {
      set,
      expected: [t.left + t.width / 2 - r.left, t.top + t.height / 2 - r.top],
    };
  });
  expect(Math.abs(origin.set[0] - origin.expected[0])).toBeLessThan(2);
  expect(Math.abs(origin.set[1] - origin.expected[1])).toBeLessThan(2);
});

test("motion-feedback — retrigger ignores child animationend; replay without an entrance class is a no-op", async ({ page }) => {
  await page.goto("/gallery/motion-feedback.html");
  const result = await page.evaluate(() => {
    const el = document.getElementById("motion-success-example");
    const child = el.querySelector("p");
    window.KitMotion.pulse(el);
    const afterPulse = el.classList.contains("k-motion-pulse");
    child.dispatchEvent(new AnimationEvent("animationend",
      { animationName: "k-motion-pulse", bubbles: true }));
    const afterChildEnd = el.classList.contains("k-motion-pulse");
    el.dispatchEvent(new AnimationEvent("animationend",
      { animationName: "k-motion-shake", bubbles: true }));
    const afterWrongName = el.classList.contains("k-motion-pulse");
    el.dispatchEvent(new AnimationEvent("animationend",
      { animationName: "k-motion-pulse", bubbles: true }));
    const afterOwnEnd = el.classList.contains("k-motion-pulse");
    const bare = document.createElement("div");
    window.KitMotion.replay(bare);
    return { afterPulse, afterChildEnd, afterWrongName, afterOwnEnd,
      bareClasses: bare.className };
  });
  expect(result).toEqual({
    afterPulse: true, afterChildEnd: true, afterWrongName: true,
    afterOwnEnd: false, bareClasses: "",
  });

  // Reduced motion: no class (and so no listener) is left behind.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/gallery/motion-feedback.html");
  await page.getByRole("button", { name: "Pulse success" }).click();
  await expect(page.locator("#motion-success-example")).not.toHaveClass(/k-motion-pulse/);
  await page.getByRole("button", { name: "Shake error" }).click();
  await expect(page.locator("#motion-error-example")).not.toHaveClass(/k-motion-shake/);
});

test("motion tokens — reduced-motion collapse covers tooltip delays and press; formula tokens override at :root", async ({ page }) => {
  await page.goto("/gallery/motion-overlay.html");
  const read = () => page.evaluate(() => {
    const cs = getComputedStyle(document.body);
    return {
      press: cs.getPropertyValue("--motion-press-transform").trim(),
      tooltipFirst: cs.getPropertyValue("--tooltip-delay-first").trim(),
      tooltipSkip: cs.getPropertyValue("--tooltip-delay-skip").trim(),
      radiusInner: cs.getPropertyValue("--radius-inner").trim(),
      gradient: cs.getPropertyValue("--gradient-oklch").trim(),
      borderAlpha: cs.getPropertyValue("--color-border-alpha").trim(),
    };
  });
  // A site filling the press hook at :root, and overriding the formula
  // tokens site-wide through their *-override inputs.
  await page.addStyleTag({ content:
    ":root { --motion-press-transform: scale(0.9); --radius-inner-override: 3px; " +
    "--gradient-oklch-override: linear-gradient(red, blue); }" });
  const normal = await read();
  expect(normal.press).toBe("scale(0.9)"); // the site's fill is honored…
  expect(normal.radiusInner).toBe("3px");
  expect(normal.gradient).toContain("linear-gradient(red, blue)");
  expect(normal.borderAlpha).toContain("color-mix"); // derived, not hardcoded rgb

  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await read();
  expect(reduced.press).toBe("none"); // …but never against reduced motion
  expect(reduced.tooltipFirst).toBe("0ms");
  expect(reduced.tooltipSkip).toBe("0ms");
});

test("type-foundations — reserved bold width holds the row; middle truncation keeps the extension and the full name", async ({ page }) => {
  await page.goto("/gallery/type-foundations.html");
  const row = page.locator("#type-reserve-example");
  const widths = () => row.evaluate((el) => [...el.querySelectorAll("button")].map((b) => Math.round(b.getBoundingClientRect().width)));
  const before = await widths();
  // Selecting another label (turning it bold) must not move the row.
  await row.evaluate((el) => {
    el.querySelectorAll(".k-reserve-bold").forEach((s) => s.classList.remove("k-reserve-bold--selected"));
    el.querySelector(".k-reserve-bold").classList.add("k-reserve-bold--selected");
  });
  expect(await widths()).toEqual(before);
  const file = page.locator("#type-truncate-example");
  await expect(file.locator(".k-visually-hidden")).toHaveText("spring-2026-programming-budget-final-revised.xlsx");
  await expect(file).toHaveAttribute("title", "spring-2026-programming-budget-final-revised.xlsx");
  await expect(file.locator(".k-truncate-middle__tail")).toHaveText(".xlsx");
  // The tail stays fully visible inside its container.
  const tailBox = await file.locator(".k-truncate-middle__tail").boundingBox();
  const fileBox = await file.boundingBox();
  expect(tailBox.x + tailBox.width).toBeLessThanOrEqual(fileBox.x + fileBox.width + 1);
});

test("colour-foundations — measured contrast pairs re-measure true from the rendered colours", async ({ page }) => {
  await page.goto("/gallery/colour-foundations.html");
  const pairs = await page.locator("[data-contrast]").evaluateAll((els) => els.map((el) => {
    const cs = getComputedStyle(el);
    return { fg: cs.color, bg: cs.backgroundColor, documented: Number(el.dataset.ratio) };
  }));
  expect(pairs.length).toBeGreaterThanOrEqual(6);
  const parse = (s) => {
    const nums = s.match(/[\d.]+/g).map(Number);
    if (s.startsWith("oklch")) {
      // OKLCH -> linear sRGB (Björn Ottosson matrices), clamped to gamut.
      const [l, c, h] = nums;
      const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
      const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
      const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
      const s_ = l - 0.0894841775 * a - 1.2914855480 * b;
      const [lc, mc, sc] = [l_ ** 3, m_ ** 3, s_ ** 3];
      return [
        4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
        -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
        -0.0041960863 * lc - 0.7034186147 * mc + 1.7076147010 * sc,
      ].map((v) => Math.min(1, Math.max(0, v)));
    }
    const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
    return nums.slice(0, 3).map(lin);
  };
  const luminance = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  for (const { fg, bg, documented } of pairs) {
    const [hi, lo] = [luminance(parse(fg)), luminance(parse(bg))].sort((x, y) => y - x);
    const measured = (hi + 0.05) / (lo + 0.05);
    expect(measured).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(measured - documented)).toBeLessThan(0.15);
  }
});
