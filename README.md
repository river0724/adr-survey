# ADR 問卷循環分派

GitHub Pages 提供問卷入口。Cloudflare Worker 使用同一個 Durable Object 保存全部瀏覽器的分派順序。第一輪依 `問卷網址.txt` 的序號分派，從 A1 到 I2，第 19 次新分派回到 A1。服務依實際收到並完成分派的先後順序處理同時進站的請求。

同一瀏覽器保留匿名識別碼，再次開啟相同入口時沿用原分派。清除網站資料、改用其他瀏覽器或裝置時，會取得新的分派。分派資料只有匿名識別碼和分派次序，問卷填答由 SurveyCake 收集。

## 部署設定

1. 修改 `worker/wrangler.toml` 裡的 `ALLOWED_ORIGIN`，填入 GitHub Pages 的網域與協定，例如 `https://example.github.io`。省略儲存庫路徑與尾端斜線。
2. 在 `worker` 目錄以已登入 Cloudflare 的 Wrangler 執行 `npx wrangler deploy`。
3. 把部署好的 `https://…workers.dev/assign` 填到 `index.html` 的 `assignment-endpoint`。將 `index.html` 放在 GitHub Pages 的發布目錄。
4. 在測試用 Worker 上用不同瀏覽器資料驗證 1、2、18、19 的分派和重新開啟行為。正式收樣使用獨立的、尚未分派的 Worker，讓第一筆有效分派從序號 1 開始。

未填寫服務網址時，入口會顯示「問卷入口尚未開放」。分派服務出錯時，入口提供重新連線按鈕。
