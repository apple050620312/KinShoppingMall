# Handoff verification (2026-12-15)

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
