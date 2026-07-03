import { pool } from '../db.js'
import type { PaymentReportQuery, PaymentReportRow, ReportProvider } from './types.js'

// 公司用的真库数据源：连 XMS 中间库，查真实的支付订单表。
export class MysqlReportProvider implements ReportProvider {
  async getPaymentReport(q: PaymentReportQuery): Promise<PaymentReportRow[]> {
    // —— 参数化查询：用户输入永远用 ? 占位，绝不拼字符串 ——
    // params 数组里的值会被 mysql2 当作“数据”安全地塞进去，
    // 就算 hotelid 传了个恶意字符串，也只会被当普通文本，注入不了。
    const params: (string | number)[] = [q.from, q.to]
    let where = 'create_date >= ? AND create_date < DATE_ADD(?, INTERVAL 1 DAY)'
    if (q.hotelid) {
      where += ' AND hotelid = ?'
      params.push(q.hotelid)
    }

    const sql = `
      SELECT hotelid,
             DATE_FORMAT(create_date, '%Y-%m-%d') AS date,
             COUNT(*)          AS orderCount,
             SUM(order_amount) AS totalAmount
      FROM mob2_pay_thirdorder
      WHERE ${where}
      GROUP BY hotelid, date
      ORDER BY date DESC, hotelid`

    const [rows] = await pool.query(sql, params)

    // 数据库返回的 decimal/count 可能是字符串，统一转成 number 再吐出去。
    return (rows as any[]).map((r) => ({
      hotelid: r.hotelid,
      date: r.date,
      orderCount: Number(r.orderCount),
      totalAmount: Number(r.totalAmount),
    }))
  }
}
