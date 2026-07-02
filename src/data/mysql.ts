import type { OccupancyQuery, OccupancyRow, ReportProvider } from './types.js'

// 公司用的真库数据源 —— 这就是你【第 2 周】要亲手完成的部分。
// 到时装 mysql2，用参数化查询连 XMS 中间库，把结果映射成 OccupancyRow[]。
//
// 现在先留个明确的桩，家里跑 mock 不受影响；一旦 DATA_SOURCE=mysql 就会提醒你还没接。
export class MysqlReportProvider implements ReportProvider {
  async getOccupancy(_q: OccupancyQuery): Promise<OccupancyRow[]> {
    throw new Error(
      '[第2周任务] MysqlReportProvider 还没实现：用 mysql2 参数化查询连 XMS 中间库并映射成 OccupancyRow[]',
    )
  }
}
