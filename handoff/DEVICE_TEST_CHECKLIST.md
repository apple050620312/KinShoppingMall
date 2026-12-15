# Actual device validation - NOT YET RUN

Target: POCO F7, HyperOS / Android 16 (owner environment). Confirm actual OS/build/Android WebView versions. Save the owner's newest JSON to a separate location first. Run with a safe test save or secondary test environment; do not delete the owner's active save to create a fresh-install test. Document screenshots, adb/SDK logs and reproducible steps locally, with secrets redacted.

| Area | Checks | Baseline status |
|---|---|---|
| Install/update | Same package/cert, 1.5 -> 1.6, cold launch, existing app data intact | Pending handset |
| Startup and UI | Original icon/name, orientation, audio, native shop, assistant, frame rate controls only | Pending handset |
| First gift | Threshold, native card, mail, both claim orders, old qualifying save, correct items, no duplicate | Pending handset |
| Resource-store points | Available card is touchable, both original time windows, once per window, full/partial cap, failed write, refresh and reload | Pending handset |
| One-time point correction | Copied save, entered offline-day count, negative balance, pre-correction SAF export, repeat refusal, restart, export/import and natural recovery | Pending handset |
| Missed-point makeup | Real-date estimate and UTC boundary, edited slot count, full over-cap credit, repeat refusal, pre-credit SAF export and existing 1.5 receipt | Pending handset |
| Smart restock | Warehouse/truck fill, cash and seasonal supplier limits, original order confirmation and fast-forward behavior | Pending handset |
| Save/SAF | Import/export plain and packed JSON, cancel, invalid file, large file, unknown fields, choose folder, revoke folder, backup rotation and reload | Pending handset |
| Fast-forward | Closed day and active day, exact target (inclusive), same manual order, points charge once, stop/background/force-stop, failure recovery, export pre-run snapshot, resume normal play | Pending handset |
| Performance | Different floors/store sizes, long consecutive days, responsiveness, memory/temperature, quota and battery; do not treat Node measurements as phone speed | Pending handset |
| Offline economy | No real payment or server connection, monthly reward clock, expiry, vouchers, cumulative rewards, original native balances | Pending handset |
| Other game flows | Mainline, supplier, headhunter, welfare, friends, PVP replay, return to scene and exit | Pending handset |
| Recovery | Process termination during settlement, insufficient storage, prior backup restore, malformed/old JSON, no automatic reset | Pending handset |

Use `adb` and Android SDK tools only with the owner's authorized connected device. Do not run destructive reset commands on the player's real app. Do not claim pass unless the corresponding actual test is executed.
