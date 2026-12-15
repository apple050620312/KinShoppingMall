# Future release workflow

The current release is 1.4. `tools/rebuild14.py` rebuilds that exact release from the preserved 1.3 APK and verifies its signature and non-signature entries; `tools/test_release14.py` runs the 1.4 regression suites. The 1.3 examples below remain historical reference only. Base the next release on the exact 1.4 APK and source, not on 1.3.

## 1. Establish a clean baseline

Keep the handoff ZIP offline and unchanged. Verify and reproduce 1.4 using the root README commands. `tools/rebuild14.py` reproduces 1.4 only: it verifies assembled 1.4 JS and reconstructed native DEX, signs with the existing key, and compares all non-signature entries against 1.4. The archived `tools/rebuild.py` is a separate 1.3-only reference.

## 2. Implement a new version

Obtain the owner's requested scope, record the baseline hash and migration expectations. Use a new assembly script and patch module against `apks/KinShoppingMall_1.4.apk` for its successor. Do not apply historical patch chains to an already patched APK. Preserve old scripts and original bases so history stays reproducible. Confirm the next versionCode, version name and manifest constraints before building.

The existing binary manifest patch functions assume the exact preceding version, UTF-16 string lengths, and a fixed integer offset (1272 in 1.3's builder). A future builder must validate the actual manifest layout, old and new version values, package and signing identity, or use a properly verified Android resource tool. Do not blindly replace bytes or reuse hard-coded offsets for arbitrary APKs. A larger version string may require actual AXML rebuilding.

Keep the original engine/config/assets intact unless the request requires a specific documented change. For native changes, reproduce DEX and validate on actual Android; current bridge is generated, not a Gradle source project. Do not add real billing or network permissions. For a JS-only update verify that only intended APK entries (plus signatures) change. Keep exact prior APKs or rebase historical binary deltas from their exact stored base using `apk_history.create` and verify every reconstructed hash. Do not delete the exact current base while deltas still depend on it.

## 3. Test and package

Run relevant existing and new tests against copied fixtures. Use `tools/test_release14.py` for 1.4 and adapt a new test entry point for a successor. Add tests for recovery, old saves, partial failure, duplicates, time rollback, and original-engine equivalence where relevant. Compare actual APK non-signature entries, V1/V2, certificate fingerprint, package, versionCode, CRC, alignment and absence of personal save data. Run official Android tools if installed. Record actual handset results separately; never call interpreter tests ART/device tests.

Export a current phone JSON before update. Keep versioned releases and the signature identity; no uninstall/clear data as a routine upgrade. APK alone does not contain the current player save. A historical Day90 fixture must never be represented as a fresh mobile backup.

## 4. Update the handoff

Create release notes, update `PROJECT_STATE.json` (hash, version, build entry point, tests and known limits), `SAVE_FORMAT.md`, `RESUME_DEVELOPMENT.md`, `AGENTS.md` current baseline references, and history catalog. Preserve original APK and current private signing key. Include source and generated artifacts, tests/logs, actual dependency versions, new input fixtures only with owner consent, plus explicit missing resources. Refresh `MANIFEST.sha256` last (all files other than itself, sorted paths with two spaces between hash and path). Avoid `__pycache__`, temp outputs and unnecessary duplicated APKs. Run exact archive verification, reconstruct history and perform an independent fresh-extraction build. Record release APK and archive hashes, but remember new signature timestamps can alter rebuilt container hashes.

For every formal release, publish the verified APK as an asset of the corresponding GitHub Release in the owner's public repository. Verify the uploaded asset's SHA-256 and record the release URL and testing limits. Commit and push authorized project changes. The repository is not the complete development backup: keep signing material, personal saves, original commercial APK, complete private archives and sensitive logs offline. No future game development is claimed complete by the transfer itself.
