import { ai } from './llm.js'

// ============ 第 5 关 · RAG（检索增强）============
// 目标：让 AI 听懂它训练时不一定懂的“酒店内部术语/口径”。
// 机制五步：① 建知识库 ② 离线嵌入 ③ 查询嵌入 ④ 算相似度 ⑤ 塞进上下文
// 本文件负责 ①~④，第⑤步（塞进上下文）在 index.ts 的 /ask-rag 里做。

const EMBED_MODEL = 'gemini-embedding-001'

// ① 知识库：每条是一小段“术语解释”。真实项目里这些来自你们的字段字典/制度文档。
const KNOWLEDGE: string[] = [
  'OCC（入住率，Occupancy）：已售客房数 ÷ 可售客房总数 × 100%，衡量房间卖出去的比例。',
  'ADR（平均房价，Average Daily Rate）：客房总收入 ÷ 已售客房数，即每间卖出去的房平均卖了多少钱。',
  'RevPAR（每间可售房收入，Revenue Per Available Room）：客房总收入 ÷ 可售客房总数，等于 ADR × OCC，衡量整体客房经营效率。',
  '夜审（Night Audit）：每天凌晨对当日营业数据结账、过账、生成报表的流程，是当日经营数据的结算时点。',
  '房晚（间夜，Room Night）：一间房住一晚记为 1 个房晚，是住宿量的统计单位。',
  '房态：客房当前状态，包括可售、已入住、维修、脏房、净房等。',
]

// 一条知识 = 文字 + 它的向量。启动时算好，存内存。
type Doc = { text: string; vector: number[] }
let store: Doc[] = []
let ready: Promise<void> | null = null

// 把一批文字转成向量。response.embeddings 里每条的 values 就是那串数字。
async function embed(texts: string[]): Promise<number[][]> {
  const res = await ai.models.embedContent({ model: EMBED_MODEL, contents: texts })
  return (res.embeddings ?? []).map((e) => e.values as number[])
}

// ② 离线嵌入：把整个知识库转成向量，只做一次（懒加载：第一次用到时才算）。
export function initRag(): Promise<void> {
  if (!ready) {
    ready = embed(KNOWLEDGE).then((vectors) => {
      store = KNOWLEDGE.map((text, i) => ({ text, vector: vectors[i] }))
      console.log(`📚 RAG 知识库已嵌入：${store.length} 条`)
    })
  }
  return ready
}

// 余弦相似度：两个向量“方向”有多接近。1=几乎同义，0=无关。
// 公式：点积 ÷ (各自长度相乘)。这就是“语义相似”背后的数学。
function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb))
}

// ③④ 检索：把问题也嵌入，和每条知识算相似度，返回最相关的前 topK 条。
export async function retrieve(question: string, topK = 2) {
  await initRag()
  const [qVec] = await embed([question])
  return store
    .map((d) => ({ text: d.text, score: cosine(qVec, d.vector) }))
    .sort((a, b) => b.score - a.score) // 相似度从高到低
    .slice(0, topK)
}
