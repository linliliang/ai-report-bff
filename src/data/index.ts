import type { ReportProvider } from './types.js'
import { MockReportProvider } from './mock.js'
import { MysqlReportProvider } from './mysql.js'

// 一个开关决定用哪套数据源：
//   家里： DATA_SOURCE=mock （默认）
//   公司： DATA_SOURCE=mysql
// 上层代码只 import 这个 provider，永远不用关心背后是假数据还是真库。
const source = process.env.DATA_SOURCE ?? 'mock'

export const provider: ReportProvider =
  source === 'mysql' ? new MysqlReportProvider() : new MockReportProvider()

console.log(`📊 数据源: ${source}`)
