import type { OccupancyQuery, OccupancyRow, ReportProvider } from './types.js'

// 家里用的假数据源：一份像真的酒店入住率/营收样本。
// 覆盖 2 家门店、几天的数据，够你在家练全部 AI 逻辑了。
const SAMPLE: OccupancyRow[] = [
  { store: '望京店', date: '2026-06-01', roomsAvailable: 120, roomsSold: 90, occupancyRate: 0.75, revenue: 43200 },
  { store: '望京店', date: '2026-06-02', roomsAvailable: 120, roomsSold: 102, occupancyRate: 0.85, revenue: 49500 },
  { store: '望京店', date: '2026-06-03', roomsAvailable: 120, roomsSold: 66, occupancyRate: 0.55, revenue: 31800 },
  { store: '三里屯店', date: '2026-06-01', roomsAvailable: 80, roomsSold: 72, occupancyRate: 0.90, revenue: 51840 },
  { store: '三里屯店', date: '2026-06-02', roomsAvailable: 80, roomsSold: 78, occupancyRate: 0.975, revenue: 56160 },
  { store: '三里屯店', date: '2026-06-03', roomsAvailable: 80, roomsSold: 40, occupancyRate: 0.50, revenue: 28800 },
]

export class MockReportProvider implements ReportProvider {
  async getOccupancy(q: OccupancyQuery): Promise<OccupancyRow[]> {
    return SAMPLE.filter((r) => {
      if (q.store && r.store !== q.store) return false
      if (r.date < q.from || r.date > q.to) return false
      return true
    })
  }
}
