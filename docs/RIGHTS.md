# face-to-face 素材與授權

起始程式架構、Service Worker 雙快取策略、離線建置工具與通用測試來自本機 `webapp-kit`（MIT License）。產品核心功能（180° 等比例向量手寫石板、打字自動縮放鏡像、雙面議價計算機、翻轉與高對比石板配色）、18 語系文案、所有內聯線條 SVG 圖示與 `tools/icons.mjs` 幾何 PNG 圖示均為本專案原創。使用系統字型，零外部 CDN 執行期依賴。TaiOne 僅作個人筆名，沿用既有商標查核紀錄。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| `index.html`, `style.css`, `app.js`, `locales.js`, `tools/icons.mjs`, `tools/directory-names.json`（原創） | TaiOne · MIT License | 保留著作權與授權聲明，可自由修改與再散布 | `LICENSE` · 2026-12-25 |
| 共用範本與離線封存工具（來自 `webapp-kit`） | TaiOne · MIT License | 保留原聲明 | `LICENSE` · 2026-12-25 |
| 內聯 SVG 線條圖示（手寫繪製） | TaiOne · MIT License | 原創幾何向量，無第三方圖庫 | `index.html` · 2026-12-25 |

## 歷史版本

每次封存核對原版 `LICENSE`、第三方素材與再散布條件，保留原始署名及完整授權。封存自乾淨的單檔 `offline.html`，隔離 `localStorage` 並停用統計。

## 瀏覽統計（2026-12-25）

正式站以 [GoatCounter 計數端點](https://www.goatcounter.com/help/pixel) 統計連線瀏覽，固定路徑 `/face-to-face/` 與標題 `face-to-face`，排除網址參數、筆跡、文字與計算數值。本機預覽、離線啟動與下載單檔不統計。
