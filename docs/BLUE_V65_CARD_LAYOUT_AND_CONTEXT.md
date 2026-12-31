# V65 — Search card usability and bounded context recovery

Previous API and web deployment run 52973357673 succeeded. This does not establish production data completeness. The fast and union search paths can return minimal rows without the research chart extras. Existing batch mini-chart reads are reused to fill display-only context, without new browser requests.

- Price strip directly under the name: latest stored observation and date, discovery price and date, comparison only after discovery date. Not a live quote.
- Keep compact supplemental facts only; unavailable context is summarized, detailed evidence remains expandable.
- Read up to 141 prior audited EOD bars plus a bounded exact-date research archive lookup. Keep existing chart display history at 106. Prefer archive only if exact code/date/close and anchor OHLC agree; independently fall back to audited EOD. Reject provisional/action review or mismatched price-basis context. No future bars in discovery context.
- Reuse existing estimated daily volume profile and contact observation logic. Actual traded volume at price and actual absorption are not measured. Missing industry or flow history remains missing; later snapshots are not used to fill earlier dates.
- No changes to search eligibility, rank, signal definitions, storage, or investment authority.

Local targeted Node tests: 28 passed (including five new hydration/batch cases and isolated existing G151 fixture). Full repository CI, live API and deployed mobile visual verification remain pending. Recheck a historical discovery and a new search post-merge, especially exact quote day, cloud and contact evidence; inspect details for honest missing-source flags.
