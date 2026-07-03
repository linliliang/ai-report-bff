import mysql from 'mysql2/promise'

// —— 连接池（connection pool）——
// 不要每次查询都新开一个数据库连接（慢、易爆）。
// 连接池预先维护一小撮连接，查询时借一个、用完还回去，反复复用。
// 这是后端连数据库的标准做法。
export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 5,       // 最多同时 5 个连接
  charset: 'utf8mb4',       // 支持中文/emoji
  timezone: '+08:00',       // 按东八区解释时间
})
