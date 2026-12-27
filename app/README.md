# 《符文地牢》手機版

同一份遊戲，用 [Capacitor](https://capacitorjs.com) 包成 iOS 和 Android App。遊戲本身的程式都在上一層資料夾，這裡只放手機的外殼。

| 想做的事 | 指令（在 `app/` 裡） |
| --- | --- |
| 第一次安裝 | `npm ci`（需要 Node 24） |
| 把最新的遊戲放進兩個 App | `npm run sync` |
| 用 Android Studio 開啟 | `npm run android` |
| 用 Xcode 開啟（需要 Mac） | `npm run ios` |

手邊沒有電腦也能做，都在 GitHub 的 **Actions** 頁按 Run workflow：

- **手機版**：編譯兩個 App。跑完在頁面最下方下載 `word-relic-android`，裡面的 `app-debug.apk` 可以直接裝到 Android 手機試玩。勾選「開啟試玩」時，會在模擬的 iPhone 和 Android 手機裡打開 App，自己玩一小段（`look/drive.js`），並把畫面印在紀錄裡。勾選「評審版」時，改做出全部開放的 APK，下載名稱是 `word-relic-android-judge`。
- **評審版**：只做比賽評審用的 Android APK（全部開放、不必購買）。跑完下載 `word-relic-android-judge`。上架鎖定不受影響。
- **上架版**：做出可以上傳到商店的檔案。需要先放好金鑰，見下面。

## 付費內容

- 商品代號 `wordrelic.full`，種類是「一次性、非消耗型」。兩家商店後台都要建立同名商品，價格在後台決定，遊戲會自動顯示。
- 沒買：第一片大地全部可玩（含那一區的首領），每級開放最常用的 200 字。買了：全部開放，且同一趟冒險可以直接接著走。
- 判斷是否購買的程式在 `dungeon-edition.js`。
- 比賽評審請用評審版 APK（`npm run build:judge`），四片大地與全部單字一開始就開放。商店上架仍用 `npm run build`，維持試玩鎖定。

## 上傳到商店

金鑰只放在 GitHub 的 **Settings → Secrets and variables → Actions**，不要放進版本庫。然後執行 Actions 的「上架版」，每次上傳把「第幾次上傳」加一。

| 平台 | 需要的金鑰 | 結果 |
| --- | --- | --- |
| iPhone、iPad | `APPLE_TEAM_ID`、`APPLE_KEY_ID`、`APPLE_ISSUER_ID`、`APPLE_KEY`（App Store Connect API 金鑰 `.p8` 的全部文字，權限選「管理」） | 自動簽署並上傳到 TestFlight |
| Android | `ANDROID_KEYSTORE`（`keytool` 做的上傳金鑰，轉成 base64）、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` | 下載 `.aab`，到 Play 管理中心上傳 |

沒有金鑰時，「上架版」只會確認編譯沒問題，並說明還缺什麼。簽署與上傳要有開發者帳號才能試，第一次執行請留意紀錄。

有 Mac 的話也可以用 Xcode：在 Signing & Capabilities 選自己的帳號，然後 Product → Archive。

App 的識別碼是 `io.github.xieyaozhong.wordrelic`。第一次上傳之後就不能再改。

圖示與啟動畫面由 `tools/store/art.py` 用遊戲裡的模型畫出來；商店截圖由 `tools/store/shots.py` 打開真的遊戲拍下來。
