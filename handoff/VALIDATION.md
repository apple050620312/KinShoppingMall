# Handoff verification (2026-12-15)

## 1.8 update

Version 1.8 was assembled from the exact 1.7 APK and built with the existing certificate; the builder checked V1/V2, package, version, CRC, alignment and that only the manifest and offline JS changed. `tools/test_release18.py` passed the prior suites plus 23 frame-performance checks, which fail against the 1.7 source as intended.

The game extracted from the APKs was run in desktop Chrome 159 (Radeon RX Vega, 4x CPU throttling) on disposable save copies. Single 10-second samples: 20.9 to 43.5 fps on a large (about 414 KB) save at opening, 39.3 to 50.4 fps on the Day90 fixture at a busy hour. Sixteen frozen frames rendered with stock and merged batching had zero differing bytes. These are not Android results: SDK tools, emulator, WebView, upgrade and handset frame rate remain unverified.

## 1.7 update

The exact 1.6 APK and source were independently rebuilt and the complete 1.6 regression runner passed before this change. Version 1.7 was assembled from that exact APK and built with the existing certificate. The builder checked V1/V2 signatures, package and version, CRC, alignment and only the intended manifest and offline JS differences. `tools/test_release17.py` passed the prior suites plus 33 original-engine staff assertions, including an actual low-mood departure, native automatic operations, integer salary thresholds, multiple employees, pending player actions, restricted states, exception cleanup, rollback and a deliberately mismatched replay. Test inputs are disposable copies of a historical fixture, not the owner's current phone save.

The 1.7 work used Windows Python 3.14.6, Node.js 24.18.0, Temurin JDK 21.0.12.1 and cryptography 50.0.2. SDK `apksigner`/`zipalign`, Android emulator/ART and the actual handset were unavailable, so upgrade, UI, SAF, long-run behavior and device performance remain unverified. No current phone save was available; the missing employees cannot be reconstructed or confirmed from these tests.

## Historical 1.3 handoff report

This handoff was assembled from the owner's two uploaded archives. It is a documentation/maintenance packaging update, not a new game build or a game feature change. The released APK and all current baseline source files remain unchanged.

## Fresh checks performed

- Both uploaded ZIPs passed CRC and exact SHA-256 verification of every file listed in their manifests (1.3: 411 files; 1.1: 376 files). The manifests cover all members except themselves. See `INPUT_COMPARISON.json`.
- All 12 original/historical APKs restored and matched their catalog SHA-256. The exact 1.1 APK directly present in the supplied 1.1 ZIP matches its 1.3 delta-restored hash. Superseded 1.1 metadata has been preserved in `reference_1.1/`; redundant delta encodings and original old ZIP container are not duplicated.
- Reassembled 1.0, 1.1, 1.2 and 1.3 offline JS and native DEX from archived sources; byte-for-byte equal to the archived artifacts. Rebuilt the 1.3 APK with the same key. Builder verified V1/V2, CRC, alignment and only the intended base-to-release changes. Independent comparison confirmed all 1,056 non-signature APK entries identical to the released APK, and exact certificate fingerprint. The rebuilt container hash differs due to signing metadata; the original signed release is the one delivered here.
- Re-ran 233 JavaScript/engine tests (163 integration + 31 exact fast-forward + 27 codec + 12 core) and 28 native DEX interpreter tests: 261 total PASS assertions. The combined rebuild/test invocation reached the native test stage but was cut off by the tool execution time limit. The rebuilt APK, native DEX and JS assembly output were checked independently; all 28 native tests were then executed separately to completion against the same DEX and generated packed fixture. Thus the individual stages passed; do not misrepresent this as one uninterrupted CLI invocation completing successfully. Raw fresh logs are in `validation/`; prior logs remain in `tests/`.
- The current archive includes added strict coverage check (`tools/check_handoff.py`), test-only runner (`tools/test_current.py`), and Codex instructions. The new helper uses the same archived regression entry points; the fresh tests were run via the archived rebuild plus the separate native invocation, not a separate complete invocation of the new test-only wrapper.

## Still unverified

No physical Android/POCO F7, Android emulator or ART device execution was performed for this handoff. Actual Android 16 install/update, native UI, SAF provider behavior, WebView quota, replay rendering and sustained fast-forward throughput remain pending. A simulated DEX interpreter is not Android ART. The 73 static route records are not end-to-end passes. The user's latest phone JSON is not available in the supplied inputs. The original commercial game editable source and some old signing keys are unavailable. Standard language runtimes and external Python dependency are not included, but versions and installation instructions are recorded.

Exact versions, hashes and counts are recorded in `HANDOFF_STATE.json`. The root `PROJECT_STATE.json` remains the original 1.3 state; this report adds transfer-specific verification rather than changing the release version.
