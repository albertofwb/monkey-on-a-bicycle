# AGENTS.md

Three.js 程序化建模的「猴子骑自行车」循环动画。无外部模型/贴图，所有形体由代码生成。

## 运行

```bash
./start.sh          # http://127.0.0.1:5173/（ES module + importmap 必须走 http）
./start.sh 9000     # 指定端口
```

⚠️ 别用 8080（Strata LLM）和 8000（hermes-api）。

## 结构

- `index.html` — importmap + 画布
- `src/main.js` — 全部逻辑：场景、猴子/自行车建模、两骨 IK、循环动画
- `preview.png` — README 预览图
- `node_modules/three` — three@0.170（本地依赖，已 gitignore）

## 约定

- 交互：拖拽旋转 / 滚轮缩放 / `P` 暂停
- 手/脚位置用 `twoBoneIK()` 实时求解，不要手调欧拉角
- 动画必须无缝循环（车轮纯滚动、曲柄同步脚踏）