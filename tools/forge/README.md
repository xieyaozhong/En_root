# 建模鍛造爐（Forge）

《符文地牢》所有角色、魔物、首領、道具與場景的建模原始檔。每個模型都是用 C 寫成的立體造型（距離場建模），
算圖後輸出成每單位 2 像素的 HD 像素圖，再打包成遊戲使用的 WebP 圖集與座標檔。

## 重新產生圖檔

需要 `gcc` 與 Python 3（`pip install numpy pillow`）。

```sh
cd tools/forge
./build.sh                      # 編譯
python3 bake.py                 # 全部角色（可指定：python3 bake.py slime boss-king）
python3 bake_props.py           # 道具、門、掩體（可指定：props-common props-0 …）
python3 bake_env.py             # 開始大廳、12 個房間與 18 個首領戰場（加 -f 強制重算；全部約需一小時）
python3 patrons.py              # 八位字根的半身像
python3 portraits.py            # 小頭像
python3 busts.py                # 對話用半身像
python3 package.py              # 打包到 assets/dungeon/models 並更新 dungeon-models-data.js
node ../../tests/dungeon-models.test.cjs
```

暫存檔放在 `tools/forge/build/`，不會進版本庫。只改一個角色時，跑 `bake.py 該角色` 再跑 `package.py` 即可。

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
| `bake*.py` `portraits.py` `busts.py` `patrons.py` `package.py` | 算圖、裁切、打包 |

`big.h` 裡的水池、深谷、熔岩與星井位置，必須和遊戲的 `dungeon-rooms.js` 一致；改了一邊就要改另一邊，再跑 `node tests/dungeon-rooms.test.cjs`。

每個影格記錄腳底錨點與武器尖端位置，遊戲用它對齊影子、碰撞範圍與法術起點；改造型時不必手動調整座標。
