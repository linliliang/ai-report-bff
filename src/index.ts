import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod'
import { provider } from './data/index.js'

const app = new Hono()

// —— CORS：让你的 Vue 前端（不同端口）能调到这个后端 ——
app.use('/*', cors())

// —— 第 1 周 · 接口 1：健康检查 ——
// 打开 http://localhost:8787/health 应该看到 {"ok":true,...}
app.get('/health', (c) => {
  return c.json({ ok: true, service: 'ai-report-bff', time: new Date().toISOString() })
})

// —— 第 1 周 · 接口 2：用 zod 校验参数 ——
// 例：/echo?name=lll8&times=3  ->  返回把 name 重复 times 次
// zod 的作用：把「不可信的外部输入」在入口处挡一道，非法就返回 400。
const echoQuery = z.object({
  name: z.string().min(1, 'name 不能为空'),
  // query 传进来都是字符串，coerce 会帮你转成 number 再校验
  times: z.coerce.number().int().min(1).max(10).default(1),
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

// —— 入住率报表：家里读 mock、公司读真库，全靠 provider 抽象 ——
// 例：/report/occupancy?from=2026-06-01&to=2026-06-03
//     /report/occupancy?from=2026-06-01&to=2026-06-03&store=望京店
const occupancyQuery = z.object({
  store: z.string().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'from 需为 YYYY-MM-DD'),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'to 需为 YYYY-MM-DD'),
})

app.get('/report/occupancy', async (c) => {
  const parsed = occupancyQuery.safeParse({
    store: c.req.query('store'),
    from: c.req.query('from'),
    to: c.req.query('to'),
  })
  if (!parsed.success) {
    return c.json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 400)
  }

  try {
    const rows = await provider.getOccupancy(parsed.data)
    return c.json({ ok: true, count: rows.length, rows })
  } catch (err) {
    // 比如公司数据源还没接，会走到这里
    return c.json({ ok: false, error: (err as Error).message }, 500)
  }
})

const port = 8787
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`✅ ai-report-bff 已启动：http://localhost:${info.port}`)
  console.log(`   健康检查:  http://localhost:${info.port}/health`)
  console.log(`   示例接口:  http://localhost:${info.port}/echo?name=lll8&times=3`)
  console.log(`   报表接口:  http://localhost:${info.port}/report/occupancy?from=2026-06-01&to=2026-06-03`)
})
