import 'dotenv/config'   // ← 必须第一行：把 .env 里的变量读进 process.env，供后面所有代码使用
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod'
import { streamText } from 'hono/streaming'
import { provider } from './data/index.js'
import { anthropic, MODEL } from './llm.js'

const app = new Hono()

// —— CORS：让你的 Vue 前端（不同端口）能调到这个后端 ——
app.use('/*', cors())

// —— 第 1 周 · 接口 1：健康检查 ——
// 打开 http://localhost:8787/health 应该看到 {"ok":true,...}
app.get('/health', (c) => {
  return c.json({ ok: true, service: 'ai-report-bff', time: new Date().toISOString() })
})
app.get('/ping', (c) => {
  return c.json({ "msg": "pong" })
})
// —— 第 1 周 · 接口 2：用 zod 校验参数 ——
// 例：/echo?name=lll8&times=3  ->  返回把 name 重复 times 次
// zod 的作用：把「不可信的外部输入」在入口处挡一道，非法就返回 400。
const echoQuery = z.object({
  name: z.string().min(1, 'name 不能为空'),
  // query 传进来都是字符串，coerce 会帮你转成 number 再校验
  times: z.coerce.number().int().min(1).max(5).default(1),
})

app.get('/echo', (c) => {
  const parsed = echoQuery.safeParse({
    name: c.req.query('name'),
    times: c.req.query('times'),
  })

  if (!parsed.success) {
    // 参数非法：返回 400 + 具体哪里错了
    return c.json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 400)
  }

  const { name, times } = parsed.data
  return c.json({ ok: true, result: Array(times).fill(name) })
})

// —— 支付订单报表：家里读 mock、公司读真库，全靠 provider 抽象 ——
// 例：/report/payment?from=2024-03-01&to=2024-03-31
//     /report/payment?from=2024-03-01&to=2024-03-31&hotelid=H000017
const paymentQuery = z.object({
  hotelid: z.string().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'from 需为 YYYY-MM-DD'),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'to 需为 YYYY-MM-DD'),
})

app.get('/report/payment', async (c) => {
  const parsed = paymentQuery.safeParse({
    hotelid: c.req.query('hotelid'),
    from: c.req.query('from'),
    to: c.req.query('to'),
  })
  if (!parsed.success) {
    return c.json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 400)
  }

  try {
    const rows = await provider.getPaymentReport(parsed.data)
    return c.json({ ok: true, count: rows.length, rows })
  } catch (err) {
    // 连库失败 / SQL 出错会走到这里
    return c.json({ ok: false, error: (err as Error).message }, 500)
  }
})

// —— 第 3 周 · 问 AI（流式）——
// 前端 POST 一个问题过来，Claude 的回答一个字一个字地流回去。
// 例：POST /ask  body: { "question": "用三句话解释什么是入住率" }
const askBody = z.object({
  question: z.string().min(1, 'question 不能为空'),
})

app.post('/ask', async (c) => {
  const parsed = askBody.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return c.json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 400)
  }

  // streamText：把这个响应变成“边生成边发”的流，而不是等全部好了再发。
  return streamText(c, async (stream) => {
    const llm = anthropic.messages.stream({
      model: MODEL,
      max_tokens: 1024,
      messages: [{ role: 'user', content: parsed.data.question }],
    })
    // 大模型每吐一小段文字，就立刻写给前端。
    for await (const event of llm) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        await stream.write(event.delta.text)
      }
    }
  })
})

const port = 8787
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`✅ ai-report-bff 已启动：http://localhost:${info.port}`)
  console.log(`   健康检查:  http://localhost:${info.port}/health`)
  console.log(`   示例接口:  http://localhost:${info.port}/echo?name=lll8&times=3`)
  console.log(`   报表接口:  http://localhost:${info.port}/report/payment?from=2024-03-01&to=2024-03-31`)
  console.log(`   问AI(POST): http://localhost:${info.port}/ask  body:{"question":"..."}`)
})
