# Architecture and source ownership

**Current release: 1.8 / 4101.** The exact APK is `apks/KinShoppingMall_1.8.apk`, the assembled active source is `current/offline_release18.js`, and `current/frame_perf18.js` is assembled against the exact 1.7 APK by `current/assemble_release18.py`. Use `tools/rebuild18.py` for the independent 1.8 rebuild. The 1.3 layer table below is retained as historical architecture context.

## Layers

| Layer | Actual location | Role |
|---|---|---|
| Released APK | `apks/KinShoppingMall_1.3.apk` | Exact signed baseline; do not overwrite |
| Original commercial APK | `apks/Kin+shopping+Mall_208.4077_APKPure.apk` | Original game assets and compiled logic reference |
| Game entry | `current/offline.html` | Local Egret WebView startup; loads native game JS and offline.js |
| Original engine | `current/engine/*.js` | Compiled Egret/runtime/game logic, not editable upstream project |
| Original data | `current/engine/total_config.json` | Complete original rules/config/localized names; also stored in APK |
| Active offline service | `current/offline_release13.js` | Assembled offline handler, service emulation, UI, persistence and integration |
| Exact simulation | `current/auto_release13.js` | `auto13Plan`, `auto13Step`, `auto13Run`, stop, progress, pre-run save and reload |
| First gift | `current/first_gift_release11.js` | `firstGiftDefinition11`, eligibility, durable claim/mail dedup |
| Native bridge | `current/build_dex_beta2.py`, `current/classes.dex` | SAF, document/folder backup bridge; reconstructed from Beta1 |
| Shared pure logic | `core10.js`, `core11.js`, `core_beta1.js`, `core_beta2.js`, `core_release1.js` under `current/` | Save envelope, restock/staff planning, phase and point recovery, statistics/backup, packed codec |
| Replay | `current/replay_release1.js` | Native contest replay integration; UI not device-verified |
| Archive tools | `tools/apk_history.py`, `tools/restore_maintenance.py`, `tools/verify_bundle.py` | Exact restoration and verification |
| Rebuild | `tools/rebuild.py`, `current/assemble_release*.py`, `current/build_release*.py` | Reproducible release assembly and signing |

The runtime APK loads `assets/game/offline.js` (assembled source) and the original compiled game. A normal or simulated day's committed state flows through `dayLifecycleB1` and original `YHLogicContext.runStore`, validated by save deserialization and a storage transaction. The fast-forward is headless, not an accelerated render/timer loop. Real-time expiry/recovery is deliberately not fast-forwarded. `kinAssist.auto13.holdDay` prevents automatic next-day charge on reload. A native document picker receives verified JSON, and the external backup queue is bounded; intermediate daily external snapshots may coalesce.

For 1.8, `frame_perf18.js` replaces the per-frame save parse behind `getOnlineLeftTime` with a cache invalidated by the `egret.localStorage` wrappers (plus a one-second recheck), and wraps `WebGLDrawCmdManager.pushDrawTexture` so adjacent quads with the same texture and equal `colorTransform` uniforms share a draw call.

For 1.7 fast-forward only, `auto17PlanSettlement` previews the unchanged engine while scheduling native staff promotion and salary operations. It respects original eligibility and existing player operations. When operations are generated, `auto17GuardedSettlement` replays the entire day with those operations and compares serialized game results excluding engine class metadata. A low-mood departure, mismatched replay or failure rejects the detached daily transaction; normal manual settlement is unchanged.

## Modification ownership

For future 1.x versions create a new release-specific assembly starting from the exact previous signed APK and its assembled source; keep the old files frozen. If editing shared modules, ensure the intended new assembler includes the revised module without changing historical regeneration. Update the new tests to load the new source. A new build must not embed `kinMigrationSeed` or personal data. Preserve source+asset inventory and document what is generated versus directly maintained. The historical 1.2 speed code remains only for reconstruction and regression of 1.2.

## Source navigation

- `current/route_audit.json` is an inventory of 73 static service routes, not an end-to-end test list. Inspect actual handlers for guarded/unsupported branches.
- `history/work_notes/kinbeta2/` and `kinbeta3/` contain useful original class excerpts (visitors, store, security, battle, friends, PVP, mail). They are historical snapshots, not new source of truth.
- `history/maintenance_archives/` stores older modular implementation files and scripts; the restoration tool restores deduplicated APK/key substitutions. Old scripts can have absolute temporary paths; do not use them as current entry points.
- `current/extract_engine.py APK OUTPUT_DIR` extracts the JS and data from an archived APK for comparison. If full resources are needed, unzip the exact archived APK into a separate scratch directory, not into `current/`.
- `handoff/reference_1.1/` preserves superseded metadata from the supplied 1.1 archive. Its manifest is archival evidence and is not runnable against that directory; historical APKs are restored from the current catalog. The 1.1 APK hash matches the earlier supplied ZIP exactly.
