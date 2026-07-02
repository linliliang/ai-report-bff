# ai-report-bff

「自然语言查报表」项目的后端（BFF）。对应学习计划 6 周里的产出。

## 启动（fnm 管理 node，先确保激活）

```bash
npm install
npm run dev      # 开发模式，改代码自动重启
```

启动后打开：
- http://localhost:8787/health  → `{"ok":true,...}`
- http://localhost:8787/echo?name=lll8&times=3  → 把 name 重复 times 次
- http://localhost:8787/echo （不传 name）→ 400，演示 zod 校验拦截

## 进度

- [x] 第 1 周：Hono 服务 + CORS + zod 校验示例接口
- [ ] 第 2 周：mysql2 连中间库，接口吐真实报表数据
- [ ] 第 3 周：接 Claude API + 流式
- [ ] 第 4 周：Tool Use（核心）
- [ ] 第 5 周：多报表 + RAG（按需）
- [ ] 第 6 周：产品化 + 整合进 Vue

## 关键点备忘

- 端口 8787，前端跨域已用 `hono/cors` 放开。
- 所有外部输入在入口用 zod 校验，非法即 400。
- 密钥/连接串一律走 `.env`，永不写进代码、永不提交。
