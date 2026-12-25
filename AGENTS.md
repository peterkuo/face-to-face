# face-to-face 專案規則

此為獨立的 GitHub Pages Web App「**雙面溝通石板**」（`Face to Face`）。先讀相鄰的 `../webapp-kit/AGENTS.md`、`../webapp-kit/docs/TASTE.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。用繁體中文溝通。

- 每次施工依序讀 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（先讀完第一、二層，絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 與 Git 狀態；預設隔離不讀其他專案。
- 版號 `version.js` 嚴格保持 `const RELEASE = 'v001';`（`Beta` 期介面顯示為 `v001 · Beta by TaiOne`，不可點擊純文字）。
- `app.js` 持久化僅允許直接呼叫 `localStorage.getItem(`、`setItem(`、`removeItem(`，不可用 `clear()` 或別名，確保 `tools/history.mjs` 封存隔離通過。
- 畫布 `#drawCanvas` 局部啟用 `touch-action: none`；其餘文字、版號、說明與輸出數值保留原生選取複製。
- 分享按鈕依 R053（純個人即時工具）置於「？」說明頁頂端；回報連結依規範置於「？」底部且離線單檔保留。
- 無聲音訊防休眠一律禁用；僅提供選用式 Screen Wake Lock API 切換（位於「？」偏好設定）。
- 公開發布一律經共用庫 `node tools/publish-app.mjs face-to-face --publish --queue` 排入投遞箱。
