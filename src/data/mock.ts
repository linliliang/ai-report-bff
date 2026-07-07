import type { PaymentReportQuery, PaymentReportRow, ReportProvider,OccupancyReportRow } from './types.js'

// 家里用的假数据源：一份像真的支付订单报表样本。
// 覆盖 2 家酒店、几天的数据，够你在家练全部逻辑。
const SAMPLE: PaymentReportRow[] = [
  { hotelid: 'H000017', date: '2024-03-04', orderCount: 4, totalAmount: 1200.06 },
  { hotelid: 'H000017', date: '2024-03-07', orderCount: 8, totalAmount: 0.27 },
  { hotelid: 'H000017', date: '2024-03-11', orderCount: 12, totalAmount: 0.36 },
  { hotelid: 'H000017', date: '2024-03-19', orderCount: 6, totalAmount: 0.18 },
  { hotelid: 'H000099', date: '2024-03-07', orderCount: 3, totalAmount: 888.5 },
  { hotelid: 'H000099', date: '2024-03-19', orderCount: 5, totalAmount: 320.0 },
]
const OCCUPANCY_SAMPLE: OccupancyReportRow[] = [
  { hotelid: 'H000017', date: '2024-03-04', rate: 78 },
  { hotelid: 'H000017', date: '2024-03-07', rate: 82 },
  { hotelid: 'H000017', date: '2024-03-11', rate: 85 },
  { hotelid: 'H000017', date: '2024-03-19', rate: 75 },
  { hotelid: 'H000099', date: '2024-03-07', rate: 88 },
  { hotelid: 'H000099', date: '2024-03-19', rate: 92 },
]
export class MockReportProvider implements ReportProvider {
  async getPaymentReport(q: PaymentReportQuery): Promise<PaymentReportRow[]> {
    return SAMPLE.filter((r) => {
      if (q.hotelid && r.hotelid !== q.hotelid) return false
      if (r.date < q.from || r.date > q.to) return false
      return true
    })
  }
  async getOccupancyReport(q: PaymentReportQuery): Promise<OccupancyReportRow[]> {
    return OCCUPANCY_SAMPLE.filter((r) => {
      if (q.hotelid && r.hotelid !== q.hotelid) return false
      if (r.date < q.from || r.date > q.to) return false
      return true
    })
  }
}
