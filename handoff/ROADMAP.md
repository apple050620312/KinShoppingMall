# Follow-up roadmap (not new changes in this bundle)

The current 1.8 release removes the per-frame save parse and batches identical colour-filtered quads. Actual Android UI/SAF/upgrade validation remains pending. Use 1.8 as the next baseline, preserving prior releases for regression.

The owner asked to transfer future development to Codex. Preserve existing behavior unless the owner requests an implementation. `RESUME_DEVELOPMENT.md` is the detailed backlog.

## P0 - establish reliable baseline and actual device verification

- Run the manifest, historical APK and fresh rebuild/regression checks. Test the existing 1.3 APK on POCO F7 / HyperOS / Android 16 with a copied save. Check update-in-place signing, first launch, fresh save, import/export, external folder SAF permissions, revoked permission recovery, large JSON/IndexedDB quota and long-running daily settlement.
- Audit the live staff planner against the owner's role limits before changing it. A synthetic team of four eligible employees produces four carrier recommendations, exceeding the requested maximum of three. Verify native confirmation and existing fixed/security roles separately; do not assume the planner enforces the remaining limits.
- Test exact fast-forward on device: closed or active day, target inclusive, points insufficient, existing order, manual cancel, background/foreground, forced process death, pre-run snapshot export, reload to settled day, next day charges exactly once. Preserve original normal speed.
- Measure 1.7 versus 1.8 frame rate on the owner's device with the built-in five-second sampler during busy hours. Remaining candidates: tween updates on hidden objects (about 5% CPU, relation side effects need care) and mask framebuffers. Off-screen image culling was measured and gave no gain.
- Test staff auto-promotion, the 85% salary threshold, low-mood stop and recovery of the pre-run backup on the owner's device, including long-run performance with repeated previews and replays.
- Verify native first-charge card and mail on both new and legacy qualifying saves; ensure all three gifts appear once, no extra voucher cost and cumulative diamond milestones remain separate.
- Verify native competition replay UI, return to normal screen, and failure fallback; preserve deterministic settlement. Use official SDK `apksigner`/`zipalign` checks and actual Android ART where available.

## P1 - user-facing economic and management improvements (proposal)

- Add safety-stock constraints for nine mandatory items; incorporate stockout-related feedback and lost sales into replenishment decisions. Audit existing sales history, shelf stock and supplier constraints.
- Add combo-aware shelf placement/replenishment using actual `goodsCombo` and original pricing logic; prefer expected realized contribution over margin rate alone.
- Audit all employee positive/negative traits, skill restrictions, localized mismatches, role limits and efficiency. Consider salary/mood/efficiency diagnostics, retaining original game behavior.
- Expand robust large-save storage only after actual device measurements; avoid simply increasing a cap. Maintain reversible JSON, atomic migration, unknown fields, import validation and backup recovery.
- Finish native friend store visits, improve plausible offline AI evolution, and verify all mainline/map/supplier/headhunter/welfare/activity paths. Keep missing pack 6002 disabled until complete original rules/rewards are available.

## P2 - optional improvements

- Analyze security opportunity cost, richer inventory statistics, voucher economy and simulation summaries, with original rates preserved unless the owner requests rebalance.
- Improve test tooling, repeatable device test scripts and documentation. Avoid unnecessary rewrite of the original engine.

Never equate an available config entry, route audit or mock test with completed user-facing functionality.
