const express = require('express');
const initSqlJs = require('sql.js');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'static')));

// 数据库
let db;
// Render 持久化磁盘路径: /opt/render/project/src/data
const DB_PATH = process.env.RENDER ? '/opt/render/project/src/data/data.db' : './data.db';

// 初始化数据库
async function initDatabase() {
  const SQL = await initSqlJs();
  
  // 尝试加载现有数据库
  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }
  
  // 创建表
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT,
      role TEXT DEFAULT 'member',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  db.run(`
    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      member_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      wechat TEXT,
      level TEXT DEFAULT '普通会员',
      status TEXT DEFAULT '活跃',
      register_date DATE,
      last_active DATE,
      total_spent REAL DEFAULT 0,
      purchase_count INTEGER DEFAULT 0,
      source TEXT,
      tags TEXT,
      remarks TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  db.run(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      product_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      type TEXT,
      price REAL,
      valid_days INTEGER,
      benefits TEXT,
      status TEXT DEFAULT '在售',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  db.run(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_id TEXT UNIQUE NOT NULL,
      member_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      member_name TEXT,
      product_name TEXT,
      amount REAL,
      payment_method TEXT,
      order_date DATE,
      status TEXT DEFAULT '已付款',
      sales_person TEXT,
      remarks TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  db.run(`
    CREATE TABLE IF NOT EXISTS benefits (
      id TEXT PRIMARY KEY,
      benefit_id TEXT UNIQUE NOT NULL,
      member_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      member_name TEXT,
      product_name TEXT,
      benefit_type TEXT,
      start_date DATE,
      end_date DATE,
      remaining_days INTEGER,
      expire_status TEXT DEFAULT '正常',
      use_status TEXT DEFAULT '未使用',
      remarks TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  db.run(`
    CREATE TABLE IF NOT EXISTS levels (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      upgrade_condition TEXT,
      valid_days INTEGER,
      benefits TEXT,
      discount REAL DEFAULT 1.0
    )
  `);
  
  // 初始化默认数据
  initDefaultData();
  saveDatabase();
}

function saveDatabase() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

function initDefaultData() {
  // 初始化管理员账号
  const adminResult = db.exec("SELECT * FROM users WHERE username = 'admin'");
  if (adminResult.length === 0 || adminResult[0].values.length === 0) {
    const hashedPassword = bcrypt.hashSync('admin123', 10);
    db.run('INSERT INTO users (id, username, password, name, role) VALUES (?, ?, ?, ?, ?)',
      [uuidv4(), 'admin', hashedPassword, '管理员', 'admin']);
  }
  
  // 初始化等级
  const levelResult = db.exec('SELECT COUNT(*) as count FROM levels');
  const levelCount = levelResult.length > 0 ? levelResult[0].values[0][0] : 0;
  if (levelCount === 0) {
    const levels = [
      ['普通会员', '注册即可', 365, '基础课程权限', 1.0],
      ['银卡会员', '累计消费满500元', 365, '基础课程+专属活动', 0.95],
      ['金卡会员', '累计消费满2000元', 365, '全部课程+专属客服', 0.9],
      ['钻石会员', '累计消费满5000元', 365, '全部权益+优先报名', 0.85],
      ['黑金会员', '累计消费满10000元', 365, '全部权益+一对一服务', 0.8]
    ];
    levels.forEach(l => {
      db.run('INSERT INTO levels (id, name, upgrade_condition, valid_days, benefits, discount) VALUES (?, ?, ?, ?, ?, ?)',
        [uuidv4(), ...l]);
    });
  }
}

// 辅助函数：将查询结果转为对象数组
function resultToArray(result) {
  if (result.length === 0) return [];
  const columns = result[0].columns;
  return result[0].values.map(row => {
    const obj = {};
    columns.forEach((col, i) => obj[col] = row[i]);
    return obj;
  });
}

// ============ 认证API ============

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const result = db.exec(`SELECT * FROM users WHERE username = '${username}'`);
  const users = resultToArray(result);
  
  if (users.length === 0 || !bcrypt.compareSync(password, users[0].password)) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }
  
  const user = users[0];
  res.json({
    success: true,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role
    }
  });
});

// ============ 会员API ============

app.get('/api/members', (req, res) => {
  const result = db.exec('SELECT * FROM members ORDER BY created_at DESC');
  res.json(resultToArray(result));
});

app.post('/api/members', (req, res) => {
  const data = req.body;
  const id = uuidv4();
  const countResult = db.exec('SELECT COUNT(*) as count FROM members');
  const count = countResult.length > 0 ? countResult[0].values[0][0] : 0;
  const member_id = 'M' + String(count + 1).padStart(4, '0');
  
  db.run(`INSERT INTO members (id, member_id, name, phone, wechat, level, status, register_date, source, tags, remarks)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, member_id, data.name, data.phone, data.wechat, data.level || '普通会员',
     data.status || '活跃', data.register_date, data.source, data.tags, data.remarks]);
  
  saveDatabase();
  res.json({ success: true, member_id });
});

app.put('/api/members/:member_id', (req, res) => {
  const data = req.body;
  db.run(`UPDATE members SET name = ?, phone = ?, wechat = ?, level = ?, status = ?, 
    source = ?, tags = ?, remarks = ?, updated_at = datetime('now')
    WHERE member_id = ?`,
    [data.name, data.phone, data.wechat, data.level, data.status,
     data.source, data.tags, data.remarks, req.params.member_id]);
  saveDatabase();
  res.json({ success: true });
});

app.delete('/api/members/:member_id', (req, res) => {
  db.run('DELETE FROM members WHERE member_id = ?', [req.params.member_id]);
  db.run('DELETE FROM orders WHERE member_id = ?', [req.params.member_id]);
  db.run('DELETE FROM benefits WHERE member_id = ?', [req.params.member_id]);
  saveDatabase();
  res.json({ success: true });
});

app.get('/api/members/:member_id/detail', (req, res) => {
  const memberResult = db.exec(`SELECT * FROM members WHERE member_id = '${req.params.member_id}'`);
  const benefitsResult = db.exec(`SELECT * FROM benefits WHERE member_id = '${req.params.member_id}'`);
  const ordersResult = db.exec(`SELECT * FROM orders WHERE member_id = '${req.params.member_id}' ORDER BY order_date DESC`);
  
  res.json({
    member: resultToArray(memberResult)[0] || null,
    benefits: resultToArray(benefitsResult),
    orders: resultToArray(ordersResult)
  });
});

// ============ 产品API ============

app.get('/api/products', (req, res) => {
  const result = db.exec('SELECT * FROM products ORDER BY created_at DESC');
  res.json(resultToArray(result));
});

app.post('/api/products', (req, res) => {
  const data = req.body;
  const id = uuidv4();
  const countResult = db.exec('SELECT COUNT(*) as count FROM products');
  const count = countResult.length > 0 ? countResult[0].values[0][0] : 0;
  const product_id = 'P' + String(count + 1).padStart(4, '0');
  
  db.run(`INSERT INTO products (id, product_id, name, type, price, valid_days, benefits, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, product_id, data.name, data.type, data.price, data.valid_days, data.benefits, data.status || '在售']);
  
  saveDatabase();
  res.json({ success: true, product_id });
});

app.put('/api/products/:product_id', (req, res) => {
  const data = req.body;
  db.run(`UPDATE products SET name = ?, type = ?, price = ?, valid_days = ?, benefits = ?, status = ?
    WHERE product_id = ?`,
    [data.name, data.type, data.price, data.valid_days, data.benefits, data.status, req.params.product_id]);
  saveDatabase();
  res.json({ success: true });
});

app.delete('/api/products/:product_id', (req, res) => {
  db.run('DELETE FROM products WHERE product_id = ?', [req.params.product_id]);
  saveDatabase();
  res.json({ success: true });
});

// ============ 订单API ============

app.get('/api/orders', (req, res) => {
  const result = db.exec('SELECT * FROM orders ORDER BY order_date DESC');
  res.json(resultToArray(result));
});

app.post('/api/orders', (req, res) => {
  const data = req.body;
  const id = uuidv4();
  const countResult = db.exec('SELECT COUNT(*) as count FROM orders');
  const count = countResult.length > 0 ? countResult[0].values[0][0] : 0;
  const order_id = 'O' + String(count + 1).padStart(4, '0');
  const today = new Date().toISOString().split('T')[0];
  
  const memberResult = db.exec(`SELECT * FROM members WHERE member_id = '${data.member_id}'`);
  const member = resultToArray(memberResult)[0];
  
  const productResult = db.exec(`SELECT * FROM products WHERE product_id = '${data.product_id}'`);
  const product = resultToArray(productResult)[0];
  
  // 插入订单
  db.run(`INSERT INTO orders (id, order_id, member_id, product_id, member_name, product_name, amount, payment_method, order_date, status, sales_person, remarks)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, order_id, data.member_id, data.product_id, member?.name, product?.name,
     data.amount, data.payment_method, today, data.status || '已付款', data.sales_person, data.remarks]);
  
  // 创建权益
  if (product && product.valid_days) {
    const benefitId = uuidv4();
    const benefitCountResult = db.exec('SELECT COUNT(*) as count FROM benefits');
    const benefitCount = benefitCountResult.length > 0 ? benefitCountResult[0].values[0][0] : 0;
    const benefit_id = 'B' + String(benefitCount + 1).padStart(4, '0');
    
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + product.valid_days);
    
    db.run(`INSERT INTO benefits (id, benefit_id, member_id, product_id, member_name, product_name, benefit_type, start_date, end_date, remaining_days)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [benefitId, benefit_id, data.member_id, data.product_id, member?.name, product?.name,
       product.type, today, endDate.toISOString().split('T')[0], product.valid_days]);
  }
  
  // 更新会员统计
  if (member) {
    const newTotal = (member.total_spent || 0) + (parseFloat(data.amount) || 0);
    const newCount = (member.purchase_count || 0) + 1;
    db.run('UPDATE members SET total_spent = ?, purchase_count = ?, last_active = ? WHERE member_id = ?',
      [newTotal, newCount, today, data.member_id]);
  }
  
  saveDatabase();
  res.json({ success: true, order_id });
});

app.delete('/api/orders/:order_id', (req, res) => {
  db.run('DELETE FROM orders WHERE order_id = ?', [req.params.order_id]);
  saveDatabase();
  res.json({ success: true });
});

// ============ 权益API ============

app.get('/api/benefits', (req, res) => {
  updateBenefitStatus();
  const result = db.exec('SELECT * FROM benefits ORDER BY end_date ASC');
  res.json(resultToArray(result));
});

app.get('/api/benefits/expiring', (req, res) => {
  updateBenefitStatus();
  const result = db.exec(`SELECT * FROM benefits WHERE expire_status IN ('即将到期', '已过期') ORDER BY end_date ASC`);
  res.json(resultToArray(result));
});

app.put('/api/benefits/:benefit_id', (req, res) => {
  const data = req.body;
  if (data.end_date) {
    const endDate = new Date(data.end_date);
    const today = new Date();
    const remaining = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));
    const expire_status = remaining <= 0 ? '已过期' : (remaining <= 7 ? '即将到期' : '正常');
    
    db.run('UPDATE benefits SET end_date = ?, remaining_days = ?, expire_status = ?, use_status = ?, remarks = ? WHERE benefit_id = ?',
      [data.end_date, remaining, expire_status, data.use_status, data.remarks, req.params.benefit_id]);
  } else {
    db.run('UPDATE benefits SET use_status = ?, remarks = ? WHERE benefit_id = ?',
      [data.use_status, data.remarks, req.params.benefit_id]);
  }
  saveDatabase();
  res.json({ success: true });
});

app.delete('/api/benefits/:benefit_id', (req, res) => {
  db.run('DELETE FROM benefits WHERE benefit_id = ?', [req.params.benefit_id]);
  saveDatabase();
  res.json({ success: true });
});

function updateBenefitStatus() {
  const today = new Date();
  const result = db.exec('SELECT id, end_date FROM benefits');
  const benefits = resultToArray(result);
  
  benefits.forEach(b => {
    if (b.end_date) {
      const endDate = new Date(b.end_date);
      const remaining = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));
      const expire_status = remaining <= 0 ? '已过期' : (remaining <= 7 ? '即将到期' : '正常');
      db.run('UPDATE benefits SET remaining_days = ?, expire_status = ? WHERE id = ?',
        [remaining, expire_status, b.id]);
    }
  });
  saveDatabase();
}

// ============ 等级API ============

app.get('/api/levels', (req, res) => {
  const result = db.exec('SELECT * FROM levels ORDER BY discount DESC');
  res.json(resultToArray(result));
});

app.post('/api/levels', (req, res) => {
  const data = req.body;
  const id = uuidv4();
  db.run('INSERT INTO levels (id, name, upgrade_condition, valid_days, benefits, discount) VALUES (?, ?, ?, ?, ?, ?)',
    [id, data.name, data.upgrade_condition, data.valid_days, data.benefits, data.discount || 1.0]);
  saveDatabase();
  res.json({ success: true });
});

app.put('/api/levels/:id', (req, res) => {
  const data = req.body;
  db.run('UPDATE levels SET name = ?, upgrade_condition = ?, valid_days = ?, benefits = ?, discount = ? WHERE id = ?',
    [data.name, data.upgrade_condition, data.valid_days, data.benefits, data.discount, req.params.id]);
  saveDatabase();
  res.json({ success: true });
});

app.delete('/api/levels/:id', (req, res) => {
  db.run('DELETE FROM levels WHERE id = ?', [req.params.id]);
  saveDatabase();
  res.json({ success: true });
});

// ============ 统计API ============

app.get('/api/stats/overview', (req, res) => {
  updateBenefitStatus();
  
  const totalMembers = db.exec('SELECT COUNT(*) as count FROM members')[0]?.values[0][0] || 0;
  const activeMembers = db.exec("SELECT COUNT(*) as count FROM members WHERE status = '活跃'")[0]?.values[0][0] || 0;
  const expiringResult = db.exec("SELECT COUNT(DISTINCT member_id) as count FROM benefits WHERE expire_status IN ('即将到期', '已过期')");
  const expiringMembers = expiringResult[0]?.values[0][0] || 0;
  const totalRevenue = db.exec("SELECT COALESCE(SUM(amount), 0) as total FROM orders WHERE status = '已付款'")[0]?.values[0][0] || 0;
  const monthRevenue = db.exec(`SELECT COALESCE(SUM(amount), 0) as total FROM orders WHERE status = '已付款' AND strftime('%Y-%m', order_date) = '${new Date().toISOString().slice(0, 7)}'`)[0]?.values[0][0] || 0;
  const totalOrders = db.exec('SELECT COUNT(*) as count FROM orders')[0]?.values[0][0] || 0;
  
  const levelDist = resultToArray(db.exec('SELECT level, COUNT(*) as count FROM members GROUP BY level'));
  const statusDist = resultToArray(db.exec('SELECT status, COUNT(*) as count FROM members GROUP BY status'));
  const productSales = resultToArray(db.exec(`SELECT product_name, COUNT(*) as count, SUM(amount) as revenue FROM orders WHERE status = '已付款' GROUP BY product_id ORDER BY revenue DESC LIMIT 5`));
  const sourceDist = resultToArray(db.exec('SELECT source, COUNT(*) as count FROM members GROUP BY source'));
  const recentMembers = resultToArray(db.exec('SELECT * FROM members ORDER BY created_at DESC LIMIT 5'));
  const expiringBenefits = resultToArray(db.exec(`SELECT b.*, m.phone, m.wechat FROM benefits b LEFT JOIN members m ON b.member_id = m.member_id WHERE b.expire_status IN ('即将到期', '已过期') ORDER BY b.end_date ASC LIMIT 10`));
  
  res.json({
    total_members: totalMembers,
    active_members: activeMembers,
    expiring_members: expiringMembers,
    total_revenue: totalRevenue,
    month_revenue: monthRevenue,
    total_orders: totalOrders,
    level_distribution: levelDist,
    status_distribution: statusDist,
    product_sales: productSales,
    source_distribution: sourceDist,
    recent_members: recentMembers,
    expiring_benefits: expiringBenefits
  });
});

// 主页面 - 重定向到登录页
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'static', 'login.html'));
});

// 主页面
app.get('/index.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'static', 'index.html'));
});

// 启动服务
initDatabase().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`
================================================
  会员管理系统SaaS版启动成功！
================================================
  访问地址: http://localhost:${PORT}
  
  默认管理员账号:
  用户名: admin
  密码: admin123
  
  请登录后立即修改密码！
================================================
    `);
  });
});