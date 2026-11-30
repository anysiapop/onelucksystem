# The 1% Luck System: standing rules

Single-file app: everything lives in `index.html` (HTML, CSS and one inline script). Data is saved to Supabase in `user_data`: one `core` row (lists, settings, templates) plus one row per calendar year (date-based records, see `ROW_DATED`). Images live in the Storage bucket `app-images`, one folder per user.

Several devices or tabs can be open at once, so a save never just overwrites a row: `Sync.pull` first fetches rows another device saved since (compared by `updated_at`, kept in the meta as `rt`) and merges them with `merge3` (the base is the last synced copy, stored in localStorage under `<KEY>-base`). Keep it that way when touching saving or loading.

A small, quiet date chip at the top left of every page (`dayBar()`, `#daybar`; a thin pink line along the top while an earlier day is chosen) picks the day the daily things show and change: `tday()` (`TDAY`, in memory only; today unless an earlier day is chosen). Anything logged per day (routines, steps, pilates, work hours, the work note, the Today card) reads and writes `tday()`, not `today()`, and its controls carry `data-d`.

Work goals (Expansion, where Recaps and "Businesses & learning" used to be) live in `x.wg`: per column (`b`: `ss` Spark & Spice, royal purple `--ss`; `vs` Vinstreet, mint green `--vs`; `ed` Education, see `WGB`), a deadline `by`, progress from a target (`tgt`, `cur`, `unit`) or steps (`st`), `done` when reached. The business with the earliest open deadline comes first (`wgOrder`). One Add button at the bottom right of the section opens a dialog (`wgNew`) that asks which business, the goal, a deadline, a target and a unit. Steps open from the checklist icon beside ✎. Estimates in days: `g.est` on a goal, `est` on a step (once any step has one, the open steps' estimates count instead, see `wgEst`); the days of work left on all open goals show under them (`wgTot`), and a goal needing more days than are left shows its estimate in red. The old lists `biz_ss`, `biz_vs` and `edu` were turned into goals once (`x.wgmig`). Hours per business show in Work today only when toggled on (`x.wbh`).

Anything due today goes to the top of its list (reminders, care, appointments, checkups, work goals). Overview › Reminders (`reminders()`) are grouped Today (with anything overdue), This week, and Later (folded); they include posts planned for today (with "Posted") and tomorrow's not yet drafted or scheduled, work goal deadlines within a week, and the period two days ahead. Quotes show in tabs (All, Pinned, Other, Archived), pinned first, then the newest, 6 per page.

The content calendar (Expansion › Content calendar) keeps Instagram ideas for Spark & Spice and Vinstreet in `x.cms` (one-time by default, or regular with `rp`; status per day in `st`; no `d` = ideas bank). Its ✕ follows rule 6: a regular idea asks "only this day" (`sk`) or forever.

Images never pile up: whenever an image is replaced or removed, call `IMG.drop([oldPath])` (it only deletes files nothing references). Once a day `sweepImages` also deletes stored files that nothing references and that are older than a day. Pictures beside sections use `vwrap(body, slot)` / `vibeHtml(slot)` (`x.vib.<slot>`, listed in `VIBS`, changed in Settings › Appearance, under Pictures).

## Rules for every task

1. **Phones (up to 700px wide): images stack under text.** Any section with an image next to text uses the shared class `stack-m` on the container and `stack-img` on the image. On phones the text comes first at full width and the image sits below it, centered (max about 260px wide). New sections get this by using the same two classes. Always check at 375px.
2. **Phones: buttons go under the text.** Rows with text plus buttons use the shared class `row-m`. On phones the text takes the full line and the buttons sit on their own line below it. (Tiny icon-only buttons such as ✎ and ✕ may stay inline when they don't squeeze the text.)
3. **Bills, monthly expenses and subscriptions are always separate lists** (`x.bills` / `x.bm`, `x.mexs` / `x.xm` and `x.subs` / `x.sm`). Never merge them, and never add a "type" field to bills. Each bill and monthly expense has Jimmy's share in `b.j` (`half` / `none` / `full`; bills default to half, expenses to none; subscriptions are always mine). `js` on a month record = settled date, settlements in `x.jlog`. A bill or expense can carry a payment link `b.url` (https only; the name opens it in a new tab). An item is either regular or a one-off for a single month (`b.once = 'YYYY-MM'`); new items are one-offs by default, and ✎ switches between the two.
4. **Every change bumps the version.** Update `APP_VERSION` in `index.html` and `version` in `version.json` to the same new value (format `YYYY.MM.DD.N`). See "Automatic updates" below.
5. **Commit per part, summarize briefly.** Never put a secret or `service_role` key in the repo. Only the public anon (publishable) key belongs in `index.html`.
6. **Every ✕ deletes, after one "are you sure"** (`askDel`). Regular bills, expenses and subscriptions ask "only this month" (adds the month to `b.skip`) or "delete forever" (the item and all its months); a one-off just asks to delete. Routine items ask "only today" (`D(k).rth`, not counted that day) or forever; weekly care and appointment items ask "only this month" (`x.rec[id].skip`) or forever (`x.rec[id].off`; "Bring back" undoes either). Appointments (haircut, nails: `RECAP`, plus any added with `ap:1`) also carry a booked date in `x.rec[id].appt`. Care items added by hand live in `x.recx` (use `recAll()`, never the built-in `REC0` alone); "delete forever" on one of those removes it for good. Each checkup keeps the results of the last one in `c.note`. Skipping a habit uses "–", not ✕.

## Automatic updates (home-screen app)

- `index.html` has `const APP_VERSION='…'`, and `version.json` holds `{"version":"…"}`. Both must always match in a commit.
- On load, and whenever the app comes back to the foreground (at most once every 5 minutes), the page fetches `version.json` with `cache: 'no-store'`.
- If the version there differs from `APP_VERSION`, a new version has been deployed:
  - If nothing is being typed, no dialog is open, the work timer isn't running and everything is saved, the page shows "Updating to the new version…" and reloads by itself after a few seconds.
  - Otherwise it shows a quiet banner, "A new version is ready. Tap to refresh". Tapping it saves first, then reloads.
- The reload goes to `?v=<new version>` so that no cached copy of the old page is used. The `?v=` is removed from the address bar after loading. If the page still comes back old (a slow cache), it won't reload again by itself: only the banner shows.
- There is no service worker.
