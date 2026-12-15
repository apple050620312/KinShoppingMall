# Kin Shopping Mall - Codex complete private handoff

**Baseline: 1.3 / 4096.** This is an expanded development handoff, not a new game version. Start with `AGENTS.md` and the original Traditional Chinese `00_READ_ME_FIRST.md`. All files needed to reproduce the archived release and its tests are here, except standard language runtimes/dependencies. No prior chat or network game service is required.

## Private GitHub distribution

The owner authorized a private GitHub repository for project documentation and a GitHub Release asset for each verified formal APK version. The repository is a documentation mirror, **not** the complete offline preservation backup: game source, signing material, personal saves, the original commercial APK, the immutable baseline, game engine/config and other archived binaries remain local. Rebuilding or running tests therefore requires the separately retained complete private development backup. Never upload game source, the signing key, password, personal saves, sensitive logs or complete backup without explicit authorization.

## Quick start (local Codex)

Open this extracted directory as your Codex workspace. Use Linux or WSL2 on Windows for the verified build path; put the project on the Linux filesystem if possible. The archived assembly scripts rely on exact UTF-8/LF source bytes and exact binary baselines. Native Windows Python line-ending/encoding behavior has not been validated.

Prerequisites: Python 3.11+ (verified 3.13.5), Node.js 22 (verified 22.16.0), JDK 21 with `jarsigner` (verified OpenJDK 21.0.12.1), `cryptography==46.0.4`. No Gradle project or npm install is required for the current archived builder. Install the dependencies into a local environment if needed:

```sh
python -m venv ../kin-venv
. ../kin-venv/bin/activate
python -m pip install -r requirements.txt
python tools/check_handoff.py --history
python tools/test_current.py
python tools/rebuild.py --tests --output ../KinShoppingMall_1.3_rebuilt.apk
```

Choose a new output path; the rebuild will reject overwriting an existing file. It compares all non-signature APK entries to the released APK, checks the signing identity and V1/V2, and verifies historical assembly and DEX reproduction. The APK container hash can differ because of signature time metadata. No current baseline artifact is overwritten.

To recover older exact APKs:

```sh
python tools/apk_history.py --all --output ../restored_apks
python tools/restore_maintenance.py beta3 ../restored_beta3_maintenance
```

## Main index

- `AGENTS.md`: instructions for Codex, owner requirements, constraints and release criteria.
- `PROJECT_STATE.json`: machine-readable release baseline and known limits.
- `RELEASE_1.1.md`, `RELEASE_1.2.md`, `RELEASE_1.3.md`, `RESUME_DEVELOPMENT.md`, `SAVE_FORMAT.md`: existing Traditional Chinese notes and procedures.
- `handoff/`: architecture, source map, prioritized backlog, release workflow, verification report, reference metadata from the supplied 1.1 archive.
- `current/`: active source, original compiled engine and full game config, build scripts, native bridge generator, tests.
- `apks/`, `history/`: exact current/original APKs, reversible historical APKs, historical maintenance code and source analyses.
- `personal_history/`: original HyperOS backup and historical Day90 JSON fixtures. NOT latest phone save.
- `signing/`: current private key and password. PRIVATE. Never upload, print or commit.

## First Codex instruction

See `handoff/CODEX_START_PROMPT.md`. The first task is baseline verification and familiarization, not changing the game. The handoff leaves the existing 1.3 game code and APK unchanged.

## Important

This ZIP is unencrypted and contains private signing material, original game assets and personal game data. Extract and use locally, keep offline backups, do not publish. Old signing keys from Alpha6/7/9.1 and original uncompiled commercial source are unavailable. Android 16 actual-device verification is still pending. Only use the archived data and software lawfully for private preservation/maintenance.
