# Kin Shopping Mall - Codex complete private handoff

**Baseline: 1.6 / 4099.** A player-confirmed estimate can credit missed timed points using elapsed real UTC dates, and smart restocking fills available capacity subject to money and supplier constraints; see `RELEASE_1.6.md`. Start with `AGENTS.md` and `00_READ_ME_FIRST.md`. The complete private backup contains the files needed to reproduce the release and tests, except standard runtimes/dependencies.

## GitHub distribution

The owner authorized a public GitHub repository for project source and documentation, and a GitHub Release asset for each verified formal APK version. The repository is **not** the complete offline preservation backup: signing material, personal saves, the original commercial APK, the immutable baseline and other archived binaries remain local. Rebuilding or running the complete regression suite therefore requires the separately retained complete private development backup. Never upload the signing key, password, personal saves, sensitive logs or complete backup.

## Quick start (local Codex)

Open this extracted directory as your Codex workspace. Use Linux or WSL2 on Windows for the verified build path; put the project on the Linux filesystem if possible. The archived assembly scripts rely on exact UTF-8/LF source bytes and exact binary baselines. Native Windows Python line-ending/encoding behavior has not been validated.

Prerequisites: Python 3.11+ (verified 3.13.5), Node.js 22 (verified 22.16.0), JDK 21 with `jarsigner` (verified OpenJDK 21.0.12.1), `cryptography==46.0.4`. No Gradle project or npm install is required for the current archived builder. Install the dependencies into a local environment if needed:

```sh
python -m venv ../kin-venv
. ../kin-venv/bin/activate
python -m pip install -r requirements.txt
python tools/check_handoff.py --history
python tools/test_release16.py
python tools/rebuild16.py --tests --output ../KinShoppingMall_1.6_rebuilt.apk
```

Choose a new output path; the rebuild rejects overwriting an existing file. It compares all non-signature APK entries to the released APK, checks the signing identity and V1/V2, and reproduces the 1.6 assembly and native DEX. The APK container hash can differ because of signature time metadata. Earlier release builders remain available separately.

To recover older exact APKs:

```sh
python tools/apk_history.py --all --output ../restored_apks
python tools/restore_maintenance.py beta3 ../restored_beta3_maintenance
```

## Main index

- `AGENTS.md`: instructions for Codex, owner requirements, constraints and release criteria.
- `PROJECT_STATE.json`: machine-readable release baseline and known limits.
- `RELEASE_1.1.md` through `RELEASE_1.6.md`, `RESUME_DEVELOPMENT.md`, `SAVE_FORMAT.md`: Traditional Chinese release notes and procedures.
- `handoff/`: architecture, source map, prioritized backlog, release workflow, verification report, reference metadata from the supplied 1.1 archive.
- `current/`: active source, original compiled engine and full game config, build scripts, native bridge generator, tests.
- `apks/`, `history/`: exact current/original APKs, reversible historical APKs, historical maintenance code and source analyses.
- `personal_history/`: original HyperOS backup and historical Day90 JSON fixtures. NOT latest phone save.
- `signing/`: current private key and password. PRIVATE. Never upload, print or commit.

## First Codex instruction

See `handoff/CODEX_START_PROMPT.md`. Begin future work by verifying and reproducing the 1.6 baseline before applying the owner's requested changes.

## Important

This ZIP is unencrypted and contains private signing material, original game assets and personal game data. Extract and use locally, keep offline backups, do not publish. Old signing keys from Alpha6/7/9.1 and original uncompiled commercial source are unavailable. Android 16 actual-device verification is still pending. Only use the archived data and software lawfully for private preservation/maintenance.
