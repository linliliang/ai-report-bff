// 报表数据的统一形状。真库和假数据都得吐成这个样子，
// 上层（接口、AI）就不用管数据到底从哪来。

export interface OccupancyRow {
  store: string        // 门店
  date: string         // 日期 YYYY-MM-DD
  roomsAvailable: number
  roomsSold: number
  occupancyRate: number // 入住率 0~1
  revenue: number       // 营收（元）
}

export interface OccupancyQuery {
  store?: string        // 不传 = 全部门店
  from: string          // 起始日期
  to: string            // 结束日期
}

// 「取数」这件事被抽象成一个接口。
// 家里用 mock 实现，公司用 mysql 实现——上层代码一个字都不用改。
export interface ReportProvider {
  getOccupancy(q: OccupancyQuery): Promise<OccupancyRow[]>
}
