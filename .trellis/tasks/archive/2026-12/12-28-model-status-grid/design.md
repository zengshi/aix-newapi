# Design

- The site requests `/api/state-monitor/history?hours=<range>&buckets=72`. Enable the fixed grid for the four supported ranges; other callers retain configured bucket behavior.
- Extend existing timeline aggregation to build a dense chronological slice using a single request timestamp. Fixed grids use half-open intervals over exactly the requested duration.
- Add interval ends and known check/failure/slow counts to the history response. Fixed grid colors use these counts; current status continues to use the latest check independently.
- Extend `site/src/components/StatusMonitor.tsx` in place. The independent Astro site has no shared button/tooltip primitives; console components depend on separate aliases, theme and i18next runtime, so reuse the site's existing controls and `pickText` language system.
- Keep 72 columns at mobile and desktop widths with zero minimum track width. Interval descriptions and selectable details support pointer, touch and keyboard use.
- Retain request ordering protection and the 60-second refresh. Render history only when its range matches the selected range.

No database behavior changes or schema migrations are required. No independent Go module or billing contract is affected.
