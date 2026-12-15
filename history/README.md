# 歷史資料索引

- 1.5 是目前正式版；目錄保留精確 1.3 供歷代差分還原，1.4 與 1.5 APK 另存原始檔並可透過目錄驗證。請勿移除 1.3 差分基底。

- `apk_catalog.json` 與 `apk_deltas/`：原版及 Alpha6、Alpha7、Alpha9.1、Alpha11、Beta1、Beta2、Beta3、1.0、1.1、1.2、1.3 的確切 APK。以封存內1.3原檔為基底，可使用 `tools/apk_history.py` 位元組級還原。舊版本未再簽名。無 Alpha8、Alpha9.0 原始二進位；Alpha10未單獨發布 APK。
- `extracted_patches/`：各版 APK 的 offline.js、offline.html、classes.dex、AndroidManifest.xml（如存在）。原遊戲資源均在可還原的 APK 中。
- `maintenance_archives/`、`maintenance_catalog.json`：現存 Alpha10、Alpha11、Beta1–3 開發 ZIP 的各檔內容；重複的大型基底／同一金鑰只存一次，使用 `tools/restore_maintenance.py` 重新建立該維護目錄。不保存舊 ZIP 容器的壓縮位元組，對照表保存來源 ZIP SHA256 及還原檔的校驗值。
- `work_notes/`：歷次尚可取得的工作檔、類別切片、建置器及道路圖；僅作歷史參考。歷史腳本可能有當時的絕對路徑或已知缺陷，當前可攜式入口以 `tools/rebuild15.py` 為準。
