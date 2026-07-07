// 报表数据的统一形状。真库和假数据都得吐成这个样子，
// 上层（接口、AI）就不用管数据到底从哪来。

// —— 支付订单报表（来自真实表 mob2_pay_thirdorder）——
export interface PaymentReportRow {
  hotelid: string       // 酒店
  date: string          // 日期 YYYY-MM-DD
  orderCount: number    // 当天订单笔数
  totalAmount: number   // 当天金额合计
}
export interface OccupancyReportRow  {
  hotelid: string
  date: string
  rate: number      // 入住率百分比，如 78 表示 78%
}
export interface PaymentReportQuery {
  hotelid?: string      // 不传 = 全部酒店
  from: string          // 起始日期 YYYY-MM-DD
  to: string            // 结束日期 YYYY-MM-DD（含当天）
}

// 「取数」这件事被抽象成一个接口。
// 家里用 mock 实现，公司用 mysql 实现——上层代码一个字都不用改。
export interface ReportProvider {
  getPaymentReport(q: PaymentReportQuery): Promise<PaymentReportRow[]>
  getOccupancyReport(q: PaymentReportQuery): Promise<OccupancyReportRow[]>
}
