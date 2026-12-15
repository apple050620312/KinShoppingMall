# 全家百貨物語 1.4｜完整私人開發封存

目前基線為 **1.4／4097**：修復資源商店限時免費經營點無法領取，詳見 `RELEASE_1.4.md`。正式 APK 為 `apks/KinShoppingMall_1.4.apk`；以 `python tools/check_handoff.py --history` 及 `python tools/rebuild14.py --tests --output ../KinShoppingMall_1.4_rebuilt.apk` 驗證。下方 1.3 說明保留作歷史紀錄。

這是 **單一可攜式開發封存**，非只有 APK 或程式差異。日後將此 ZIP 重新上傳即可取得目前保存的遊戲基底、補丁、原生 Android 橋接建置器、金鑰、測試、開發決策及待辦；不需要取得先前 ChatGPT 對話中的臨時下載連結。

## 1. 使用遊戲
- 1.4 修復資源商店限時經營點領取；保留 1.3 精確模擬快進與 1.1 首充大禮。先讀 `RELEASE_1.4.md`。歷史 APK 可精確還原。
- `apks/KinShoppingMall_1.4.apk` 是已簽名的正式版，版本碼 4097、套件 `local.kin.shoppingmall.a11v1`，沿用 Alpha11／Beta1–3 的金鑰。請先匯出手機最新 JSON，再覆蓋更新。
- `personal_history/KinShoppingMall_1.3_Import_Day90.json` 是歷史第90天進度，不是最新手機進度。不要把它匯入覆蓋較新的存檔。
- 遊戲進度不嵌入 APK。原始 HyperOS 備份、歷史 JSON 均獨立存於 `personal_history/`。
- 外部備份資料夾沿用 Beta2 SAF 設定與檔名規則；新安裝或系統撤銷授權時須重新選擇資料夾。

## 2. 若要接續開發，請先讀
1. `PROJECT_STATE.json`：目前版本、套件、金鑰、檔案入口、限制與測試數量。
2. `RESUME_DEVELOPMENT.md`：開發工作流程、交付原則、下一版待辦。
3. `SAVE_FORMAT.md`：舊版／新版存檔相容性、容量及校驗規格。
4. `current/`：正式版完整補丁、組裝器、建置器、原生 DEX、原始引擎與設定，以及可執行回歸測試。
5. `history/`：原 APK 歷史及各代完整維護資料。不要在舊補丁上錯誤地重複套用新補丁。

可直接對新的 ChatGPT 對話說：

> 請先解開這份完整開發備份，讀取 00_READ_ME_FIRST.md、PROJECT_STATE.json、RESUME_DEVELOPMENT.md，驗證 MANIFEST.sha256。以封存中 1.4 為基底繼續開發，維持原套件與簽名、獨立 JSON 存檔，交付新版 APK 及更新後完整私人開發封存。不要將待實機驗證的功能描述為已實機通過。

## 3. 自行驗證及重建
解壓縮至本機資料夾，於該資料夾開啟終端機。需要 Python 3.11+（原測試 3.13.5）、Node.js 22（原測試 v22.16.0）、JDK 21（原測試 OpenJDK 21.1.12.1，含 jarsigner），及 Python cryptography（原測試 46.0.4）。版本為已測環境，不代表所有版本均保證相容。標準語言執行環境與第三方套件不另打包，避免跨平台不相容；如已安裝，重建及測試不需連線遊戲伺服器。

```sh
python -m pip install -r requirements.txt
python tools/verify_bundle.py --history
python tools/rebuild14.py --tests --output ../KinShoppingMall_1.4_rebuilt.apk
```

1.4 從確切 1.3 APK 組裝，驗證 DEX 與 JS 位元組完全一致、重新簽名、核對所有非簽章 APK 檔案與正式版相同；`tools/rebuild.py` 仍可重建 1.3。JAR 簽名的時間戳等可能造成整體 APK SHA-256 不同；這不表示內容不同。歷代原始 APK 另有完全相同的位元組及 SHA-256 驗證。

```sh
python tools/apk_history.py --all --output ../restored_apks
python tools/restore_maintenance.py beta3 ../restored_beta3_maintenance
```

歷代 APK 為了節省空間，部分使用以封存內正式版 APK 為基底的精確二進位差分；工具可無損還原並校驗，不是缺少遊戲素材的補丁。舊維護 ZIP 的各檔內容保留；重複 APK／金鑰集中存放並用對照表還原。舊 ZIP 容器本身不保證位元組一致。Alpha6、Alpha7、Alpha9.1 的舊簽名私鑰未能取得；原始商業遊戲的未壓縮開發專案也未能取得，只保留現有原始 APK 及可讀的編譯後引擎與設定。Alpha10 只有增量，沒有已發布的 APK。

## 4. 重要安全與限制
此 ZIP **未加密**，含現行簽名私鑰與密碼、個人歷史進度及原始手機備份。僅供本人私下保存、合法使用與接續維護，不要公開。至少保留兩份分別位於本機與私人備份空間。金鑰遺失將影響覆蓋更新；請勿重建不同金鑰替代既有金鑰。下載保存後檢查 ZIP 及 MANIFEST，不能依賴平台永久保存暫存附件。

1.4 是依使用者要求發布的正式版名稱，並非宣稱已完成所有原版伺服器與 Android 16 實機驗證。請讀 `RESUME_DEVELOPMENT.md` 的未完成清單。此封存不能自動取得日後手機上的最新遊戲進度；需要繼續匯出最新 JSON，並另行保留或更新私人封存。
