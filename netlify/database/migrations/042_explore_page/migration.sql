-- The Explore page switch (owner, 12 November 2026; site/shared/explore.mjs holds the rule): three
-- states — on, hidden, off — starting at "hidden", so the page can go live for anyone with the link
-- while Resources stays the default and keeps its place in the top bar. Seeded once; the owner's
-- later changes are theirs and are never overwritten by re-running migrations.
INSERT INTO settings (key, value) VALUES ('site.explore_page', '"hidden"') ON CONFLICT (key) DO NOTHING;
