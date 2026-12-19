/* dependencies — expand a component set with the registry's declared
   dependencies, transitively. The registry is the single source of
   truth for what a component needs (components/registry.json); the
   builder, the sync, and the gallery all expand through here, so a
   component's dependencies are present wherever the component is.
   (Found 2026-12-04: hero-field's gallery page rendered its shot-frame
   exhibits unstyled — ink captions straight on the red field, an axe
   contrast failure — because nothing loaded the dependency's CSS. A
   site naming hero-field without shot-frame would have shipped the
   same fault.) */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const kitRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const registry = JSON.parse(readFileSync(join(kitRoot, "components", "registry.json"), "utf8"));
const deps = new Map(registry.components.map((c) => [c.name, c.dependencies || []]));

export function expandComponents(names) {
  const out = new Set();
  const visit = (n) => {
    if (out.has(n)) return;
    out.add(n);
    (deps.get(n) || []).forEach(visit);
  };
  names.forEach(visit);
  return out;
}

/* A component's dependencies in load order (dependencies first, the
   component itself last) — for stylesheet/script assembly. */
export function loadOrder(name) {
  const out = [];
  const visit = (n) => {
    if (out.includes(n)) return;
    (deps.get(n) || []).forEach(visit);
    out.push(n);
  };
  visit(name);
  return out;
}
