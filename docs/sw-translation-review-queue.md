# Swahili translation review queue

> Tracking entry for the 79 remaining `TODO: Machine-translated -` strings in `messages/sw.json` that need native Kiswahili review per `SWAHILI_IMPLEMENTATION.md` items 122 and 143.

**Status:** Tracking-only PR. No code change ships with this PR; it is a placeholder for the native-speaker fix-up that will close this PR and unblock shipping the `sw` locale fully to all users.

## What's still flagged

Per `SWAHILI_IMPLEMENTATION.md` (checklist items 122 + 143):
> 122. [x] Machine-translated strings marked with TODO comments for review
> 143. Update strings marked with TODO comments with human translations (sub-list for native speaker review)

PR #1 (`feat: scout flow hardening + i18n`) cleared the `scout_profile` and `activity_feed` namespaces (29 keys). The remaining **79 entries** are spread across 12 namespaces:

| Namespace        | Count | Keys |
| ---------------- | ----: | ---- |
| `nav`            |     2 | `sponsorship`, `soon` |
| `scout_dashboard`|     6 | `welcome`, `description`, `recent_activity`, `search_player`, `player_not_found`, `no_players` |
| `validator_dashboard` | 7 | `title`, `loading`, `empty_title`, `empty_description`, `section_find_player`, `selected_player_id`, `selected_player_meta` |
| `contact_modal`  |    11 | `title`, `subtitle`, `loading`, `error_title`, `error_description`, `field_email`, `field_phone`, `field_unavailable`, `action_copy`, `action_copied`, `action_try_again` |
| `player_dashboard`|    2 | `welcome`, `description` |
| `wallet`         |     8 | `noWalletInstalledBanner`, `notInstalled`, `installLink`, `invalid_address`, `connection_failed`, `balanceError`, `ledgerConnect`, `ledgerInstructions` |
| `errors`         |     5 | `unauthorized`, `internal_error`, `network_error`, `contract_error`, `wallet_error` |
| `actions`        |     6 | `export`, `import`, `download`, `upload`, `view_details`, `view_more` |
| `sponsorship`    |     6 | `badge`, `title`, `description`, `howItWorksTitle`, `howItWorksDescription`, `notice` |
| `footer`         |     2 | `changelog`, `status` |
| `changelog`      |    10 | `back_to_home`, `page_title`, `page_description`, `eyebrow`, `english_notice`, `added`, `improved`, `fixed`, `empty_title`, `empty_description` |
| `status`         |    14 | `back_to_home`, `page_title`, `page_description`, `eyebrow`, `dependencies_title`, `dependency_frontend`, `dependency_backend`, `dependency_rpc`, `live_status_title`, `live_status_description`, `live_status_cta`, `incident_history_note`, `empty_title`, `empty_description` |

**Total: 79 entries.**

## Acceptance criteria for closing this PR
- [ ] All 79 `TODO: Machine-translated -` prefixes removed from `messages/sw.json`.
- [ ] Translations are contextually correct for native Kiswahili speakers (not just literal machine-translated outputs).
- [ ] `en.json` / `fr.json` unchanged.
- [ ] Placeholder variables (`{id}`, `{position}`, `{region}`, `{nationality}`, `{amount}`, etc.) preserved verbatim.
- [ ] A CI / pre-commit guard added so `TODO:` in any `messages/*.json` value fails the build (so this queue can't silently regress).

## How a native reviewer can pick this up
1. Branch off `main` (the user's working branch on dorisadams/scout-off-frontend is `chore/scout-interaction-flows`; either is fine).
2. Open `messages/sw.json`, jump to the namespaces in the table above.
3. Replace each value starting with `TODO: Machine-translated - ` with the natural Kiswahili translation. Strip the prefix.
4. Open a PR referencing this tracking entry, and merge once CI passes.

## Notes for the reviewer
- The product is a football-scout platform on Stellar/Soroban: scouts pay XLM to unlock contact details, validators approve milestones, admins manage subscriptions.
- `errors.contract_error` shows when a smart-contract call rejects.
- `contact_modal.error_description` must preserve the nuance that the unlock failed but the fee was NOT charged ("Hukutozwa.").
- `changelog.english_notice` disclaims that the actual log entries are written in English; keep the Swahili dashboard chrome consistent.
- `status` page is placeholder until the external status tracker is wired up — translate as "future / not yet connected".

## Related
- PR #1: feat: scout flow hardening + i18n (Issues #1-#3 + Swahili scout_profile/activity_feed)
- `SWAHILI_IMPLEMENTATION.md`
- `messages/{en,fr,sw}.json`
