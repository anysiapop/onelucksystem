# The 1% Luck System: standing rules

Single-file app: everything lives in `index.html` (HTML, CSS and one inline script). Data is saved to Supabase in `user_data`: one `core` row (lists, settings, templates) plus one row per calendar year (date-based records, see `ROW_DATED`). Images live in the Storage bucket `app-images`, one folder per user.

## Rules for every task

1. **Phones (up to 700px wide): images stack under text.** Any section with an image next to text uses the shared class `stack-m` on the container and `stack-img` on the image. On phones the text comes first at full width and the image sits below it, centered (max about 260px wide). New sections get this by using the same two classes. Always check at 375px.
2. **Phones: buttons go under the text.** Rows with text plus buttons use the shared class `row-m`. On phones the text takes the full line and the buttons sit on their own line below it. (Tiny icon-only buttons such as ✎ and ✕ may stay inline when they don't squeeze the text.)
3. **Bills and subscriptions are always separate lists** (`x.bills` / `x.bm` and `x.subs` / `x.sm`). Never merge them, and never add a "type" field to bills.
4. **Every change bumps the version.** Update `APP_VERSION` in `index.html` and `version` in `version.json` to the same new value (format `YYYY.MM.DD.N`).
5. **Commit per part, summarize briefly.** Never put a secret or `service_role` key in the repo. Only the public anon (publishable) key belongs in `index.html`.
