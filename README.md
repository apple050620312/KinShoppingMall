# Kin Shopping Mall - Codex complete private handoff

**Baseline: 1.8 / 4101.** The save is no longer re-parsed on every rendered frame, and adjacent quads with identical colour filters are drawn together, with unchanged pixels and rules; see `RELEASE_1.8.md`. Start with `AGENTS.md` and `00_READ_ME_FIRST.md`. The complete private backup contains the files needed to reproduce the release and tests, except standard runtimes/dependencies.

## GitHub distribution

The owner authorized a public GitHub repository for project source and documentation, and a GitHub Release asset for each verified formal APK version. The repository is **not** the complete offline preservation backup: signing material, personal saves, the original commercial APK, the immutable baseline and other archived binaries remain local. Rebuilding or running the complete regression suite therefore requires the separately retained complete private development backup. Never upload the signing key, password, personal saves, sensitive logs or complete backup.

## Quick start (local Codex)

Open this extracted directory as your Codex workspace. Windows Python was used to build and test 1.8. The archived assembly scripts rely on exact UTF-8/LF source bytes and exact binary baselines; do not change line endings.

Prerequisites: Python 3.11+, Node.js, JDK 21 with `jarsigner`, and Python `cryptography`. Version 1.8 was built and tested with Python 3.14.6, Node.js 24.18.0, OpenJDK 21.0.12.1 and cryptography 50.0.2; the preserved requirements file pins the previously tested 46.0.4. No Gradle project or npm install is required for the current archived builder. Install the dependencies into a local environment if needed:

```sh
python -m venv ../kin-venv
. ../kin-venv/bin/activate
python -m pip install -r requirements.txt
python tools/check_handoff.py --history
python tools/test_release18.py
python tools/rebuild18.py --tests --output ../KinShoppingMall_1.8_rebuilt.apk
```

Choose a new output path; the rebuild rejects overwriting an existing file. It compares all non-signature APK entries to the released APK, checks the signing identity and V1/V2, and reproduces the 1.8 assembly and native DEX. The APK container hash can differ because of signature time metadata. Earlier release builders remain available separately.

To recover older exact APKs:

```sh
python tools/apk_history.py --all --output ../restored_apks
python tools/restore_maintenance.py beta3 ../restored_beta3_maintenance
```

## Main index

- `AGENTS.md`: instructions for Codex, owner requirements, constraints and release criteria.
- `PROJECT_STATE.json`: machine-readable release baseline and known limits.
- `RELEASE_1.1.md` through `RELEASE_1.8.md`, `RESUME_DEVELOPMENT.md`, `SAVE_FORMAT.md`: Traditional Chinese release notes and procedures.
- `handoff/`: architecture, source map, prioritized backlog, release workflow, verification report, reference metadata from the supplied 1.1 archive.
- `current/`: active source, original compiled engine and full game config, build scripts, native bridge generator, tests.
- `apks/`, `history/`: exact current/original APKs, reversible historical APKs, historical maintenance code and source analyses.
- `personal_history/`: original HyperOS backup and historical Day90 JSON fixtures. NOT latest phone save.
- `signing/`: current private key and password. PRIVATE. Never upload, print or commit.

## First Codex instruction

See `handoff/CODEX_START_PROMPT.md`. Begin future work by verifying and reproducing the 1.8 baseline before applying the owner's requested changes.

## Important

This ZIP is unencrypted and contains private signing material, original game assets and personal game data. Extract and use locally, keep offline backups, do not publish. Old signing keys from Alpha6/7/9.1 and original uncompiled commercial source are unavailable. Android 16 actual-device verification is still pending. Only use the archived data and software lawfully for private preservation/maintenance.
