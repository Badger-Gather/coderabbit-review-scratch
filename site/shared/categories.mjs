/* Resource categories (the catalog's ids, as Badger Supports Connect names them) and the words the Resources
 * page's filter shows for each. The words are editable (panel.resources.cat.<id>); an id not listed here is
 * shown in Title Case from the id itself. */

export const RESOURCE_CATEGORIES = [
  { id: "mental_emotional_health", label: "Mental & Emotional Health", icon: "heart" },
  { id: "identity_belonging", label: "Identity & Belonging", icon: "users" },
  { id: "academic_learning", label: "Academic & Learning", icon: "book" },
  { id: "food_essential_needs", label: "Food & Essential Needs", icon: "hand" },
  { id: "physical_health", label: "Physical Health", icon: "pulse" },
  { id: "navigation_general", label: "Navigation & General", icon: "compass" },
  { id: "financial_support", label: "Financial Support", icon: "sparkle" },
  { id: "safety_survivor_support", label: "Safety & Survivor Support", icon: "shield" },
  { id: "career_employment", label: "Career & Employment", icon: "star" },
  { id: "legal_rights", label: "Legal Rights", icon: "flag" },
  // The rest of Connect's sixteen, in Connect's own words (repo/modules/resources.json › needs). Without them the page
  // showed a name made from the id that no one could edit (ops/editable.mjs, 19 October 2026).
  { id: "housing", label: "Housing", icon: "key" },
  { id: "parenting_child_care", label: "Child & Family Care", icon: "sun" },
  { id: "disability_access", label: "Disability & Accessibility", icon: "user" },
  { id: "technology_access", label: "Technology", icon: "gear" },
  { id: "transportation", label: "Transportation", icon: "arrow" },
  { id: "research_creation", label: "Research & Creative Work", icon: "flask" },
];
export const CATEGORY_IDS = new Set(RESOURCE_CATEGORIES.map((c) => c.id));
/* The icon on the Resources page's filter for a category: its own, or a plain one for a category not listed. */
export const categoryIcon = (id) => (RESOURCE_CATEGORIES.find((c) => c.id === id) || { icon: "info" }).icon;

/* "substance_use" → "Substance Use". */
export const categoryFallback = (id) => String(id || "").split("_").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
