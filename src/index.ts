import 'dotenv/config'   // ← 必须第一行：把 .env 里的变量读进 process.env，供后面所有代码使用
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod'
import { streamText } from 'hono/streaming'
import { provider } from './data/index.js'
import { ai, MODEL } from './llm.js'
import { Type } from '@google/genai'   // 第4关：定义工具参数类型（OBJECT/STRING…）用
import { retrieve } from './rag.js'    // 第5关：RAG 检索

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
    const llm = await ai.models.generateContentStream({
      model: MODEL,
      contents: parsed.data.question,
      config: { maxOutputTokens: 1024 },
    })
    // Gemini 的每个 chunk 里，chunk.text 直接就是新增的一段文字。
    // 比 Anthropic 简单：不用筛事件类型，有文字就发。
    for await (const chunk of llm) {
      if (chunk.text) await stream.write(chunk.text)
    }
  })
})

// —— 第 4 关 · Tool Use（让 AI 自己决定要不要查库）——
// 核心：调两次 AI，中间夹一次你自己的查库。
// 例：POST /ask-smart  body: { "question": "3月份的支付订单情况怎么样？" }

// ① 这是给 AI 看的「菜单」：告诉它有个工具叫 getPaymentReport，干啥、要啥参数。
//    注意：这里只是「描述」，AI 看了会决定要不要点它——真正执行在下面 ③。
const paymentTool = {
  name: 'getPaymentReport',
  description: '查询某个时间段（可选某家酒店）的支付订单报表。用户问到订单、营收、支付、成交等真实数据时调用它。',
  parameters: {
    type: Type.OBJECT,
    properties: {
      from: { type: Type.STRING, description: '开始日期，格式 YYYY-MM-DD' },
      to: { type: Type.STRING, description: '结束日期，格式 YYYY-MM-DD' },
      hotelid: { type: Type.STRING, description: '酒店ID，可选，如 H000017' },
    },
    required: ['from', 'to'],
  },
}
//查入住率
const occupancyTool = {
  name: 'getOccupancyReport',
  description: '查询某个时间段（可选某家酒店）的入住率报表。用户问到入住率、房间使用情况等真实数据时调用它。',
  parameters: {
    type: Type.OBJECT,
    properties: {
      from: { type: Type.STRING, description: '开始日期，格式 YYYY-MM-DD' },
      to: { type: Type.STRING, description: '结束日期，格式 YYYY-MM-DD' },
      hotelid: { type: Type.STRING, description: '酒店ID，可选，如 H000017' },
    },
    required: ['from', 'to'],
  },
}
// 多轮记忆：多了个可选的 sessionId，用来标记“这是哪一段对话”
const askSmartBody = z.object({
  question: z.string().min(1, 'question 不能为空'),
  sessionId: z.string().optional(), // 不传就当一段临时对话
})

// —— 存对话历史的地方 ——
// key = sessionId，value = 那段对话的 contents 数组。
// 这里用内存 Map：简单、够学，但①所有人共享这台进程 ②重启就清空。
// 真实产品会换成 Redis / 数据库（你公司那套），换的只是“存哪”，思路不变。
const sessions = new Map<string, any[]>()

app.post('/ask-smart', async (c) => {
  const parsed = askSmartBody.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return c.json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 400)
  }
  const { question, sessionId = 'default' } = parsed.data

  // ★变化：不再每次从空开始，而是把这个 session 的旧历史翻出来，接着往后加。
  const contents: any[] = sessions.get(sessionId) ?? []
  contents.push({ role: 'user', parts: [{ text: question }] })
  const config = {
    // 改动1：给 AI 定行为准则——信息不全时反问，别瞎猜
    systemInstruction:
      '你是酒店报表助手。只要用户给的时间能推断出明确起止日期就直接查询：' +
      '如"2024年3月"对应 from=2024-03-01、to=2024-03-31，"第一季度"对应1-3月，不要再追问到具体某天。' +
      '只有当用户完全没提任何时间时，才反问是哪段时间；任何情况下都不要自己编造用户没提到的日期。',
    tools: [{ functionDeclarations: [paymentTool,occupancyTool] }],
  }

  try {
    // ① 第一次调 AI：带着菜单 + 完整历史，看它想不想点单
    const first = await ai.models.generateContent({ model: MODEL, contents, config })
    const call = first.functionCalls?.[0]

    // 如果 AI 没点单（问的是常识），把它的文字答案也存进历史，再返回
    if (!call) {
      contents.push({ role: 'model', parts: [{ text: first.text }] })
      sessions.set(sessionId, contents) // ★把更新后的历史存回去
      return c.json({ ok: true, used_db: false, answer: first.text })
    }

    // ② AI 点了单 → 先用 zod 校验它抽的参数（复用关2的 paymentQuery），再决定查不查库
    const checked = paymentQuery.safeParse(call.args)
    let toolResult: any
    if (!checked.success) {
      // 改动2：参数不合法就不查库，把错误当“工具结果”喂回给 AI，让它去问用户澄清
      toolResult = { error: '参数不合法，无法查询', details: checked.error.flatten().fieldErrors }
    } else {
      if (call.name === 'getOccupancyReport') {
        const rows = await provider.getOccupancyReport(checked.data)
        toolResult = { rows }
      } else if (call.name === 'getPaymentReport') {
        const rows = await provider.getPaymentReport(checked.data)
        toolResult = { rows }
      }
    }

    // ③ 第二次调 AI：把「AI 的点单」+「工具结果（真数据 或 错误）」一起塞回去，让它讲成人话
    contents.push({ role: 'model', parts: [{ functionCall: call }] })
    contents.push({
      role: 'user',
      parts: [{ functionResponse: { name: call.name, response: toolResult } }],
    })
    const second = await ai.models.generateContent({ model: MODEL, contents, config })

    // ★把 AI 最终的人话答案也存进历史，下一轮才接得上
    contents.push({ role: 'model', parts: [{ text: second.text }] })
    sessions.set(sessionId, contents)

    return c.json({
      ok: true,
      used_db: checked.success, // 参数不合法时其实没查库，如实反映
      called: { name: call.name, args: call.args },
      turns: contents.length, // 顺手回给你看：这段对话现在攒了几条历史
      answer: second.text,
    })
  } catch (err) {
    return c.json({ ok: false, error: (err as Error).message }, 500)
  }
})

// —— 第 5 关 · RAG（让 AI 懂酒店术语）——
// 例：POST /ask-rag  body: { "question": "每间可售房平均能赚多少钱？" }
// 流程：检索相关术语 → 塞进 systemInstruction → 问 AI → 连检索到的术语一起返回
app.post('/ask-rag', async (c) => {
  const parsed = askBody.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return c.json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 400)
  }

  // ③④ 检索：按语义相似度捞出最相关的 2 条术语
  const hits = await retrieve(parsed.data.question, 2)

  // ⑤ 塞进上下文：把检索到的术语作为“参考资料”交给 AI
  const knowledge = hits.map((h) => '- ' + h.text).join('\n')
  const res = await ai.models.generateContent({
    model: MODEL,
    contents: parsed.data.question,
    config: {
      systemInstruction:
        '你是酒店经营分析助手。回答时严格依据下面提供的术语口径，不要自行发挥：\n' + knowledge,
    },
  })

  return c.json({
    ok: true,
    retrieved: hits, // 顺手回给你看：检索到了哪几条、相似度多少
    answer: res.text,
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
