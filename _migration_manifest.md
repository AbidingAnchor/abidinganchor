# Production migration candidates — exact ordered list + checksums

Generated 2026-12-22. 13 files, applied in this exact order (filename timestamp order = dependency order, verified).

| # | File | SHA-256 | Status |
|---|---|---|---|
| 1 | 20261217120000_ai_companion_privacy.sql | 85840fba26fb3b30c857bf3f983d5bc4be6f86b0a41bf5a62af0fd53a5aa15b6 | unchanged from staging |
| 2 | 20261217140000_security_stability.sql | 1f6a6033294ae8bdc7942dfa64d2150ab12d527966c80b1b8d0861bfd59ada5c | unchanged from staging |
| 3 | 20261217150000_fellowship_lock_and_bound_checkout.sql | 03435fa020dc23cc8e9e9264a42583dc5773823201b42f90c97dc312fa7e73a6 | unchanged from staging |
| 4 | 20261217160000_ai_request_metrics.sql | e82611fc2c5d6bef5c23e1c3c6f7b97e1468f8115b2f26046013594d917c53cd | unchanged from staging |
| 5 | 20261217170000_profile_column_privacy.sql | 1f5b5400c688a7f402c9addcd854e124bdd6a02edefb1ac52cc83d9b1740d9fa | **EDITED** — column-lockdown block removed (would've broken Home.jsx's `select('*')`); kept push_token revoke + monthly_checkout_claims table |
| 6 | 20261218010000_account_center.sql | d5476b089854780de482abd2ec248356a796da8a5f1f4230e0078d2df809f1b5 | unchanged from staging |
| 7 | 20261218040000_anchored_together.sql | a2867efcb3974da839d6371b1479be09e6d0a354c280b09ce7fcba7601c2b67b | unchanged from staging |
| 8 | 20261218050000_separate_recognition.sql | 7823a4a1508b55f75b5775cc052c929634c1292d6f7ec9b7ae1d79a4a45b1db7 | unchanged from staging |
| 9 | 20261218060000_community_fellowship.sql | 397085225ad3619fa5a9e275e1c0c2d8de246bb5e71b9b86e0a018b00fcb7fce | unchanged from staging |
| 10 | 20261218230000_membership_allowances.sql | 54ba9409b9fab0291ddfeabce2bad4b7c1c11d11e3514c17466ba52906b0be61 | unchanged from staging |
| 11 | 20261219010000_study_notebooks.sql | 13c7d99404439e8b123d86a9d736e4b4c65def5cc07dd86556ab7bfdeb547b74 | **REWRITTEN** — removed bulk scan-and-delete of journal_entries; app already migrates these safely per-user |
| 12 | 20261219011000_anchored_together_names.sql | fcbc41685abe0af6a0a7734f251848b66567c60720d310c93635e7cf47bf4e88 | unchanged from staging |
| 13 | 20261219040000_release_blockers.sql | a3ee19378411c1db0f58a62df227957ea731b44f9bd8058cea7986496282816c | unchanged from staging |
| 14 | 20261219050000_restrict_moderation_fields.sql | daafb4470367d02dae8b871eac1df0345a0321b54198bc7d187229c78dc45ac1 | **NEW** — moves role/is_banned/muted_until/banned_at off profiles into a separately-RLS'd table, closing the cross-user moderation-data exposure flagged during review |

11 of 14 are byte-identical to the original staging files (copied verbatim). 2 were changed, 1 is newly added — all documented above and in the files' own header comments. Now 14 files total, still applied in filename order.

Re-verify any file's checksum before applying: `certutil -hashfile <file> SHA256` (Windows) or `sha256sum <file>` (if you have WSL/git-bash).
