# 專案交接（face-to-face）

## 目標與使用情境
- 產品名稱：**雙面溝通石板**（英文：`Face to Face`，資料夾／Repo／Pages：`face-to-face`）。
- 情境：手機平放桌上，你在下半部手寫、打字或按計算機議價，上半部即時旋轉 180° 同步放大給對面看；適合長輩溝通、吵雜餐廳與出國議價。

## 使用者已確認的偏好、專案例外及原因
- 使用者一次性完整授權（2026-12-25）：設計規格拍板、實作、自動化驗收、`offline.html`、獨立 Git 建倉提交、`gh` 公開建倉（`peterkuo/face-to-face`）並啟用 GitHub Pages（`v001 · Beta`）、公開目錄走投遞箱 `--queue`、標準收尾與釋鎖。
- 介面遵循 `webapp-kit/docs/TASTE.md`：暖白石板／深色石板高對比配色、等寬數字零抖動、禁用廉價 emoji、80/20 主頁克制、分享鍵依 R053 置於「？」頂端。
- 選用 `Beta` 發表標記：介面頁首顯示 `v001 · Beta` + 純文字 `by TaiOne`；`version.js` 維持 `const RELEASE = 'v001';` 以相容雙快取與歷史封存工具。
- 完整 18 語系 UI 與 `tools/directory-names.json` 均已於首版補齊（出國議價天然需要多語）。

## 檔案分工、資料保存、版本與快取機制
- `index.html`：滿版雙面結構、內聯線條 SVG、Open Graph、`?` 說明對話框（含分享、偏好、R034 分段指南、更新、下載、歷史版本與許願箱連結）。
- `style.css`：暖白／深色石板 CSS Design Tokens、頂部安全區 `--top-gap`、手機直向與 `max-height: 520px` 橫向適配、`prefers-reduced-motion`。
- `app.js`：向量等比例鏡像手寫畫布（Quadratic Bezier）、打字二分搜尋自動縮放鏡像、議價計算機（`−10%`、`−20%`、`−30%`、`÷2`）、一鍵上下翻轉、復原、`Screen Wake Lock`（選用）、全域錯誤逃生橫幅、`localStorage`（`schemaVersion: 1`，直接呼叫 `getItem/setItem/removeItem`）。
- `locales.js`：18 語系完整翻譯與首選語言備援規則。
- `sw.js` / `site.js` / `download.js` / `versions.js` / `offline.html`：沿用 `webapp-kit` 瀏覽器自動查版與主畫面手動更新雙快取隔離架構，零外部 CDN。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/icons.mjs` 產生抗鋸齒雙面石板幾何圖示（180 / 192 / 512）。
- `node tools/offline.mjs` 產生 `offline.html`，僅放行 `webApps/feedback/` 許願箱連結。
- 授權與素材詳見 `docs/RIGHTS.md`（MIT License · TaiOne）。

## 本次更新的通用偏好與範本同步狀態
- 2026-12-25 依據 `webapp-kit` 最新規範、`docs/TASTE.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md` 建置並保留 `.webapp-kit` 基準與 `docs/WEBAPP-RULES.md` 快照。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- 本機測試清單與公開目錄佇列狀態於發布完成後補記。

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/face-to-face`（`main` 分支根目錄發布 GitHub Pages）
- 正式網址：`https://peterkuo.github.io/face-to-face/`

## 已測項目與結果、實機待測項目
- 自動化測試（2026-12-26 `v002` 全過）：
  - 依 `docs/REVIEW.md` 完成關鍵 Bug 與 Top 3 修繕：
    1. 修正 `#flipToggle` 翻轉 180° 後手寫座標反轉（`isShellRotated180()`＋`pointerNorm()` 反轉與 `getAspectBox` 映射）及 `resizeCanvases()` 縮放時覆寫 `state.srcAspect` 導致舊筆跡變形的 bug（僅於空畫布時更新，並於清除復原備份保留 `srcAspect`）。
    2. 議價計算機補齊標準 `%` 運算（`1000 − 20 % = 800`）、套用議價快捷鍵前自動結算待算式（`500 + 300` 按 `−20%` 得 `640`）、加入計算機 Undo 歷史與 `#calcUndoBtn`（支援 `Ctrl/Cmd+Z`）；於計算機模式隱藏重複之中軸 `#clearBtn`，並以間距隔離 `#flipToggle` 與 `#clearBtn`；落地 `R098` Top Layer `popover="manual"` Toast 與 `R099` 3.6 秒可點擊 Undo。
    3. 依 `R100` 與評審建議縮小多餘 `--top-gap`、避免 `390px` 頁首換行、將 `.seg-btn`／`.chip-btn`／橫向按鍵還原為 `≥ 44px` 觸控熱區、橫向左右並排取消 180° 倒立（翻轉改用 `row-reverse`），以及長文鏡像超出 `14px` 下限時自動啟用 `overflow-y: auto` 捲動不裁切。
  - 已執行 `node tools/offline.mjs` 重建 `v002` 離線單檔。
  - `node --test tools/verify.mjs`：19/19 PASS。
  - `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs face-to-face`：0 error, 0 warn。
  - `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs face-to-face`：5/5 gates PASS。
- 自動化測試（2026-12-25 `v001` 全過）：
  - `node --test tools/verify.mjs`：19/19 PASS（18 語系、雙快取隔離、離線單檔、歷史封存、GoatCounter 隔離、孤兒控件、`directory-names.json`）。
  - `node tools/stability-lint.mjs face-to-face`：0 error, 0 warn。
  - `node tools/stability-smoke.mjs face-to-face`：5/5 gates PASS。
  - 擴充無頭瀏覽器 E2E 驗證（Edge CDP）：`390×844`、`844×390` 橫向、`1280×800` 桌面與 `file://offline.html` 皆 0 console.error、0 pageerror、0 水平溢位；驗證手寫 L 型 180° 等比例鏡像／清除／復原、打字二分縮放零裁切（修正 `prefers-reduced-motion` `0.01ms` transition 干擾）、計算機議價快捷（`1,200 −20% → 960`、`÷2 → 480`、`0.1+0.2=0.3`、`5÷0=—`）、深色主題與重載持久化、`de` / `ar` RTL、R053 分享鍵與 R042 `by TaiOne`／`moreApps`／`feedback` 連結。
- 實機待測：iOS / Android 手機實機平放桌面手寫跟手度、Safari 主畫面安裝與頂端模糊區清晰度、Screen Wake Lock 實際鎖屏表現。

## 已知限制與下一步
- 轉正（移除 `Beta` 標記）前，須依 `webapp-kit/docs/PERSONA-QA.md` 補跑 5 角色黑盒假人驗貨並完成實機確認。

- 2026-12-27 (v003): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
