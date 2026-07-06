import { GoogleGenAI } from '@google/genai'
import { ProxyAgent, setGlobalDispatcher } from 'undici'

// 国内直连 Google 会被墙。Node 默认不走系统代理，所以这里手动指定：
// 只要 .env 里配了 HTTPS_PROXY，就让 Node 的所有网络请求都走那个代理。
const proxy = process.env.HTTPS_PROXY
if (proxy) {
  setGlobalDispatcher(new ProxyAgent(proxy))
  console.log('🌐 已走代理:', proxy)
}

// 连 Gemini 的客户端。key 从 .env 的 GEMINI_API_KEY 读。
export const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

// flash 版又快又便宜，学习够用（有免费额度）
export const MODEL = 'gemini-2.5-flash'
