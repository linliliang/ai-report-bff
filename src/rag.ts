import Database from 'better-sqlite3'
import * as sqliteVec from 'sqlite-vec'
import { ai } from './llm.js'

// ============ 第 5 关 · RAG（检索增强）· 向量数据库版 ============
// 和上一版比，唯一变化：存储 + 检索从「内存数组 + 手写 cosine」
// 换成「sqlite-vec 向量数据库 + 一句 SQL」。机制五步不变。

const EMBED_MODEL = 'gemini-embedding-001'
const DIM = 768 // 显式固定维度：建向量表时 float[DIM] 必须和嵌入维度一致

// ① 知识库：真实项目里这些来自你们的字段字典/制度文档
const KNOWLEDGE: string[] = [
  'OCC（入住率，Occupancy）：已售客房数 ÷ 可售客房总数 × 100%，衡量房间卖出去的比例。',
  'ADR（平均房价，Average Daily Rate）：客房总收入 ÷ 已售客房数，即每间卖出去的房平均卖了多少钱。',
  'RevPAR（每间可售房收入，Revenue Per Available Room）：客房总收入 ÷ 可售客房总数，等于 ADR × OCC，衡量整体客房经营效率。',
  '夜审（Night Audit）：每天凌晨对当日营业数据结账、过账、生成报表的流程，是当日经营数据的结算时点。',
  '房晚（间夜，Room Night）：一间房住一晚记为 1 个房晚，是住宿量的统计单位。',
  '房态：客房当前状态，包括可售、已入住、维修、脏房、净房等。',
]

let db: Database.Database | null = null
let ready: Promise<void> | null = null





// ③④ 检索：手写 cosine 循环 → 一句 SQL。这就是「向量数据库」替你干的活。
export async function retrieve(question: string, topK = 2) {
  await initRag()
  const [qVec] = await embed([question])
  const rows = db!
    .prepare(
      `SELECT text, distance
       FROM vec_terms
       WHERE embedding MATCH ?
       ORDER BY distance
       LIMIT ?`,
    )
    .all(JSON.stringify(qVec), topK) as { text: string; distance: number }[]
  // cosine distance 越小越像；转成 score=1-distance，和上一版口径一致
  return rows.map((r) => ({ text: r.text, score: 1 - r.distance }))
}


// ② 建库 + 入库（懒加载，只做一次）
export function initRag(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      db = new Database(':memory:') // 学习用内存库；改成 new Database('rag.db') 就落成磁盘文件
      sqliteVec.load(db)
      // 向量表：embedding 是索引列（float[768]、用 cosine 距离）；+text 是附加列，存原文
      db.exec(
        `CREATE VIRTUAL TABLE vec_terms USING vec0(embedding float[${DIM}] distance_metric=cosine, +text text)`,
      )
      const vectors = await embed(KNOWLEDGE)
      const insert = db.prepare('INSERT INTO vec_terms(rowid, embedding, text) VALUES (?, ?, ?)')
      // rowid 必须是整数 → 用 BigInt；向量用 JSON 字符串传
      KNOWLEDGE.forEach((text, i) => insert.run(BigInt(i), JSON.stringify(vectors[i]), text))
      console.log(`📚 RAG 知识库已入库(sqlite-vec)：${KNOWLEDGE.length} 条`)
    })()
  }
  return ready
}

// 把一批文字转成向量。outputDimensionality 固定成 DIM，和建表维度对齐。
async function embed(texts: string[]): Promise<number[][]> {
  const res = await ai.models.embedContent({
    model: EMBED_MODEL,
    contents: texts,
    config: { outputDimensionality: DIM },
  })
  return (res.embeddings ?? []).map((e) => e.values as number[])
}