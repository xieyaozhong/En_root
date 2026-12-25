# 《符文地牢》手機版

同一份遊戲，用 [Capacitor](https://capacitorjs.com) 包成 iOS 和 Android App。遊戲本身的程式都在上一層資料夾，這裡只放手機的外殼。

| 想做的事 | 指令（在 `app/` 裡） |
| --- | --- |
| 第一次安裝 | `npm ci`（需要 Node 24） |
| 把最新的遊戲放進兩個 App | `npm run sync` |
| 用 Android Studio 開啟 | `npm run android` |
| 用 Xcode 開啟（需要 Mac） | `npm run ios` |

手邊沒有電腦也能編譯：到 GitHub 的 **Actions → 手機版 → Run workflow**，幾分鐘後在該次執行的頁面下方下載 `word-relic-android`，裡面的 `app-debug.apk` 可以直接裝到 Android 手機試玩。

## 付費內容

- 商品代號 `wordrelic.full`，種類是「一次性、非消耗型」。兩家商店後台都要建立同名商品，價格在後台決定，遊戲會自動顯示。
- 沒買：第一片大地全部可玩（含那一區的首領），每級開放最常用的 200 字。買了：全部開放，且同一趟冒險可以直接接著走。
- 判斷是否購買的程式在 `dungeon-edition.js`。

## 上傳到商店

- **Android**：用 `keytool` 做一把上傳金鑰，自己保管好（不要放進版本庫）。設定環境變數 `WORDRELIC_KEYSTORE`、`WORDRELIC_KEYSTORE_PASSWORD`、`WORDRELIC_KEY_ALIAS`、`WORDRELIC_KEY_PASSWORD` 後執行 `cd android && ./gradlew bundleRelease`，上傳產生的 `.aab`。
- **iOS**：在 Xcode 選自己的開發者帳號（Signing & Capabilities），加上 In-App Purchase，然後 Product → Archive。
- 每次上傳都要把版本號加一：Android 在 `android/app/build.gradle` 的 `versionCode`，iOS 在 Xcode 的 Build。
- App 的識別碼是 `io.github.xieyaozhong.wordrelic`。第一次上傳之後就不能再改。

圖示與啟動畫面由 `tools/store/art.py` 用遊戲裡的模型畫出來。
