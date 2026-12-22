# 存檔格式與遷移

普通 JSON：`format: "kin-offline-save-1"`、`meta`（schema=1, game="kin-shopping-mall", writer="1.3", at、algorithm="fnv1a32-utf16", checksum）、`save`（完整原版資料、錢包、員工、待處理 userOps、financials、tTime、point、kinAssist 等）。checksum 是 `JSON.stringify(save)` 的 UTF-16 code unit FNV-1a32 小寫8位十六進位；非密碼學簽章。舊 envelope 或 raw save 經同一結構檢查，未知欄位保留。

大型封裝：`format: "kin-offline-packed-1"`, `codec: "lzss16-utf8-base64-v1"`, `bytes`（解壓 UTF-8 位元組長度）、`checksum`（解壓後原字串 FNV-1a32 UTF16）、`payload`（標準 Base64）。8個 token 共用一個旗標 byte，低位先讀；0=單 byte literal，1=16-bit little-endian backward distance（1..65535）、1-byte length-minus-3（3..258 bytes）。允許重疊複製；所有來源和輸出邊界及尾端標記驗證，無損復原。上限為16 MiB解壓資料、4 MiB外部 JSON；不是保證實際可存16 MiB所有內容。active localStorage 在512 KiB以上可使用更小的壓縮內容，接近外部上限須保留封裝餘量，過大則不覆寫；實際配額依裝置。現有 `kin.offline.backup.v2` 也受保護。

在解開封存後：

```sh
node current/save_tool.js inspect personal_history/KinShoppingMall_1.0_Import_Day90.json
node current/save_tool.js unpack INPUT.json NEW_UNPACKED.json
node current/save_tool.js normalize INPUT.json NEW_NORMALIZED.json
```

所有工具拒絕覆蓋輸入檔。舊版可讀普通 JSON（仍須符合舊版大小限制），不認識 packed 形式。若用舊版，先解包並核對是否符合舊版4 MiB限制；不保證所有1.0新增欄位能被舊版本保留。避免降版在現有 App 資料上直接執行。壓縮／校驗不提供加密或防竄改安全保證。手機最新進度需手動匯出或外部自動備份；封存內只保留歷史第90天，沒有日後手機資料。

## 1.1 新增欄位
`kinAssist.shop.firstGift11` 保存首充領取憑據（claimed、source、at），與累計 `claimed` 分開。郵件 `first-charge-1000-1` 與待提交 `YHUserGiftOp` 在同一存檔內。舊檔無此欄位仍能讀取；不要手動刪除或修改該欄位。降版無法正確處理新增首充入口，建議維持 1.1 以上。

## 1.2
倍速不新增存檔欄位，僅在目前執行中的營業場景生效。普通與壓縮格式維持原相容規則。

## 1.3 新增欄位
`kinAssist.auto13={v:1,holdDay:原版 dayCount}` 代表最後快進已結算的日期，登入時顯示原版閉店畫面；手動開新日會清除 holdDay。舊檔無此欄位正常相容。快進前獨立備份 `kin.offline.auto13.before` 是可校驗的一般或壓縮 JSON，可從存檔與診斷選擇匯出，再正常匯入；它是 App 本機額外備份而非內嵌於每個存檔。每次快進更新此備份，請另存 App 外。手動倍速已移除。

## 1.4
未新增或刪除存檔欄位；限時經營點沿用 `kinAssist.welfare.daily` 的每日領取紀錄及既有點數欄位，舊存檔不需手動轉換。新匯出存檔的 writer 標示為 1.4，原有結構與校驗規則不變。升級前請另外匯出手機最新 JSON。

## 1.5
經營點 `point` 可為負數。`kinAssist.pointAdjust15={v:1,count,deducted,day,at}` 記錄玩家手動執行的一次性補扣；`count` 為玩家輸入的離線營業次數、`deducted=count*2`。補扣與紀錄同一次提交；原本資料保留於 `kin.offline.point-adjust15.before`，可在存檔與診斷匯出。若還原到補扣前舊備份，該舊備份自然沒有此紀錄，需自行判斷是否再次執行。

舊版 1.4 及更早版本會拒絕負點數存檔，請勿將負點數 JSON 匯回舊版。1.5 的 `current/save_tool15.js` 可檢查、解包、正規化 1.5 存檔；歷史 `save_tool.js` 保留給舊版。正常點數自然回復仍依原速度逐點回補，負數時不能開新營業日。

## 1.6
`kinAssist.pointMakeup16={v:1,slots,perSlot,granted,at,basis,policy}` 是玩家確認後一次性補發的紀錄。`slots` 為玩家確認的漏領時段數，`perSlot` 取原版設定 40，`granted=slots*perSlot`；`policy` 表示允許補發總額超過平時上限。補發與紀錄同一次提交；`kin.offline.point-makeup16.before` 保留補發前備份，可由 SAF 匯出。原有 `pointAdjust15` 補扣紀錄獨立保留。

估算使用舊福利 `createdDay` 至目前 UTC 日期之間的完整日期數，不包含當日，並假設每日兩時段。這不是實際登入天數、可領次數或已領紀錄；舊存檔沒有完整歷日資料，玩家可調整時段數。遊戲內天數及快進天數不參與計算。

## 1.7
未新增存檔欄位。快進將自動員工操作與當日原版結算作為同一交易；若員工將因低心情離職或重播不一致，整日不提交。既有快進前備份 `kin.offline.auto13.before` 保持原有格式及每次快進覆寫規則。它記錄完整遊戲狀態；匯入會回復整份進度，不只還原員工。匯出 writer 標示為 1.7；舊檔、未知欄位與負經營點沿用既有遷移方式。

## 1.8
未新增或變更存檔欄位。線上時長倒數改用記憶體快取，不寫入存檔；匯出 writer 標示為 1.8，舊檔、未知欄位與負經營點沿用既有相容規則。
