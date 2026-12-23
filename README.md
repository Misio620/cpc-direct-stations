# 中油直營站

在手機上快速找到台灣中油**直營**加油站的網頁 App。

**開啟 App：https://misio620.github.io/cpc-direct-stations/**

> 個人製作，非台灣中油官方 App。

## 為什麼做

在台灣各地旅遊、中途需要加油時，想找中油直營站，但 Google Maps 上的資訊不夠完整和清楚。這個 App 以直營站為主，把加油前需要知道的資訊放在同一個畫面。

## 功能

- **找最近的站**：定位後，營業中的站排在前面，再由近到遠
- **依地區找**：選縣市、鄉鎮區
- **依國道找**：選路線（含方向），依里程排列，並停在離目前位置最近的站；沒有直營站的服務區和休息站也會列出，方便找廁所或休息
- **關鍵字搜尋**：站名、路名、縣市或鄉鎮區、電話，或「國道3號」「關西休息站」等說法
- **每站資訊**：營業狀態與時間、油品、廁所、自助加油、地址、電話
- **一鍵操作**：撥打電話、開啟 Google Maps 導航
- **離線可用**：開過一次後，沒有網路或訊號很弱時，也能立刻開啟上次的資料

## 安裝到手機

| 手機 | 步驟 |
|---|---|
| Android（Chrome） | 右上角 ⋮ →「加到主畫面」或「安裝應用程式」 |
| iPhone（Safari） | 「分享」→「加入主畫面」 |

定位只用來計算距離和排序，在手機上完成，App 不會上傳或保存位置。

## 使用限制

- 距離是直線距離，不是行車距離
- 營業時間不含臨時異動
- 「未查到廁所」表示官方資料中沒有對應紀錄，不等於沒有廁所
- 加油站資料不會自動更新

## 資料來源

| 資料 | 來源 | 版本 |
|---|---|---|
| 加油站（直營 626 站） | [台灣中油](https://data.gov.tw/dataset/6065) | 2026-12-23 |
| 廁所（對應到 604 站，含國道服務區） | [環境部](https://data.gov.tw/dataset/30794)；部分服務區另依高速公路局：[關西](https://www.freeway.gov.tw/NorthService/Guanxi/facilityDetail.aspx?FID=23)、[湖口南下](https://www.freeway.gov.tw/NorthService/Hukou/facilityDetail.aspx?FID=17)、[楊梅](https://www.freeway.gov.tw/Publish.aspx?cnid=195&p=26093)、[石碇](https://www.freeway.gov.tw/NorthService/Shiding/facility.aspx) | 2026-12-23 |
| 國道服務區 | [高速公路局](https://www.freeway.gov.tw/Publish.aspx?cnid=2901) | 2026-12-16 |

加油站與廁所資料依[政府資料開放授權條款](https://data.gov.tw/license)使用。App 圖示為自行繪製，未使用台灣中油商標。

## 開發

使用 HTML、CSS、JavaScript，沒有外部套件，不需要建置。

```bash
# 在電腦上開啟：http://localhost:8765
python -m http.server 8765

# 執行測試（需要 Node.js）
node --test
```

### 更新加油站資料

1. 從[環境部公廁資料](https://data.gov.tw/dataset/30794)下載 CSV，存成 `source/toilets.csv`。缺少這個檔案時，更新後的資料不會有廁所資訊。
2. 執行 `node scripts/update-data.mjs`。
3. 出現「國道清單需更新」時，手動修改 `data/freeways.json`。
4. 廁所或國道資料的版本有變動時，修改 `index.html` 說明視窗內的日期。

### 上線前

改過任何 App 檔案或資料後，執行 `node scripts/stamp.mjs`，手機才會換成新版（重新開啟一到兩次後生效）。忘記執行時，自動測試會失敗。

### 檔案

| 檔案 | 用途 |
|---|---|
| `index.html`、`style.css` | 畫面 |
| `app.js` | 操作、定位與清單顯示 |
| `lib.js` | 距離、營業狀態、搜尋與排序 |
| `sw.js` | 離線功能 |
| `data/` | 加油站與國道資料 |
| `scripts/` | 更新資料、產生圖示 |
| `test/` | 自動測試 |

## 授權

程式碼與圖示採用 [MIT 授權](LICENSE)。`data/` 內的資料不在 MIT 授權範圍，請依各資料來源的規定使用。
