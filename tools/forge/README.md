# 建模鍛造爐（Forge）

《符文地牢》所有角色、魔物、首領、道具與場景的建模原始檔。每個模型都是用 C 寫成的立體造型（距離場建模），會變成兩種東西：

- **立體角色**：`live.py` 把造型切成三角形，連同每個動作的關鍵姿勢存進 `assets/dungeon/live`。遊戲（`dungeon-live.js`）即時算圖，
  所以能轉到任何角度，動作之間也能平順銜接。平常看到的都是這個。
- **圖集**：`bake.py` 算成每單位 2 像素的圖片。場景與道具用它；角色的圖集只在手機不能即時算立體時當備用。

## 重新產生

需要 `gcc` 與 Python 3（`pip install numpy pillow`）；標 ★ 的步驟還要 `pip install playwright` 和 Chrome。

```sh
cd tools/forge
./build.sh                      # 編譯
python3 live.py                 # 立體角色（可指定：python3 live.py slime boss-king；加 -c 會印出和原造型的誤差）
python3 likeness.py             # ★ 記下主角正確的樣子，遊戲用它判斷手機有沒有畫錯。live.py 之後一定要跑
python3 stills.py               # ★ 小頭像、對話半身像、八位字根
python3 bake.py                 # 備用圖集（可指定角色）
python3 bake_props.py           # 道具、門、掩體（可指定：props-common props-0 …）
python3 bake_env.py             # 開始大廳、12 個房間與 18 個首領戰場（加 -f 強制重算；全部約需一小時）
python3 package.py              # 打包到 assets/dungeon/models 並更新 dungeon-models-data.js
node ../../tests/dungeon-live.test.cjs && node ../../tests/dungeon-models.test.cjs
```

暫存檔放在 `tools/forge/build/`，不會進版本庫。

## 檔案分工

| 檔案 | 內容 |
| --- | --- |
| `core.h` `render.h` | 造型運算、材質、打光、描邊、像素化 |
| `rig.h` `parts.h` | 人形骨架、動作曲線、臉與手等共用零件 |
| `hero.h` `npc.h` | 主角、露米娜與八位旅人 |
| `boss.h` `boss2.h` `enemy.h` | 九位封印守護者、十二種魔物 |
| `patron.h` | 八位字根 |
| `env.h` `rooms.h` `arenas.h` `big.h` `props.h` | 場景引擎、地面與牆的材質、首領戰場的主題、大房間的配置、道具 |
| `hall.h` | 開始大廳與它的家具；位置要和 `dungeon-rooms.js` 的 `HALL` 一致 |
| `live.c` `live.py` `likeness.py` `stills.py` | 切三角形、打包、自我檢查、靜態圖 |
| `bake*.py` `package.py` | 圖集的算圖、裁切、打包 |

改造型時記得三件事：

- 動作函式的零件數量和順序不要隨時間改變。`live.c` 靠順序認出「同一個零件」，再在姿勢之間平滑移動。
- 會循環的動作，最後要剛好接回開頭：旋轉要轉整圈。測試會抓出接不起來的零件。
- `tuck(零件, 距離)` 讓腿之類的零件躲在布後面，避免走路時穿出衣服；負數則是往前。

`big.h` 裡的水池、深谷、熔岩與星井位置，必須和遊戲的 `dungeon-rooms.js` 一致；改了一邊就要改另一邊，再跑 `node tests/dungeon-rooms.test.cjs`。

圖集的每個影格與立體角色的每個關鍵姿勢，都記錄了腳底錨點與武器尖端位置，遊戲用它對齊影子、碰撞範圍與法術起點；改造型時不必手動調整座標。
