import Anthropic from '@anthropic-ai/sdk'

// 连 Claude 的客户端。它会自动读环境变量 ANTHROPIC_API_KEY（在 .env 里填）。
// 就像 db.ts 里的 pool 是“连数据库的入口”，这个 anthropic 是“连大模型的入口”。
export const anthropic = new Anthropic()

// 我们统一用这个模型
export const MODEL = 'claude-opus-4-8'
