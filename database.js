const path = require('path');

// 数据库文件路径
const DB_PATH = path.join(__dirname, 'game_database.db');

// 创建数据库连接
let db = null;
let dbType = 'none'; // 'sqlite' 或 'memory'

// 纯JS内存数据库后备
const memoryStore = {
  users: [],
  userCharacters: [],
  userStats: [],
  verificationCodes: [],
  nextUserId: 1,
  nextCodeId: 1
};

function getDatabase() {
  if (!db) {
    // 尝试加载 better-sqlite3
    try {
      const Database = require('better-sqlite3');
      try {
        db = new Database(DB_PATH);
        db.pragma('journal_mode = WAL');
        console.log('数据库连接成功 (better-sqlite3)');
        dbType = 'sqlite';
        initDatabase();
      } catch (err) {
        console.error('数据库连接失败:', err.message);
        try {
          db = new Database(':memory:');
          console.log('使用内存数据库 (better-sqlite3 memory)');
          dbType = 'sqlite';
          initDatabase();
        } catch (err2) {
          console.error('内存数据库也失败:', err2.message);
          initMemoryStore();
        }
      }
    } catch (err) {
      console.error('better-sqlite3 模块加载失败，使用纯JS内存数据库:', err.message);
      initMemoryStore();
    }
  }
  return db;
}

// 纯JS内存数据库初始化
function initMemoryStore() {
  dbType = 'memory';
  db = {
    prepare: (sql) => ({
      run: (...args) => memoryPrepareRun(sql, args),
      get: (...args) => memoryPrepareGet(sql, args),
      all: (...args) => memoryPrepareAll(sql, args)
    }),
    exec: (sql) => { /* no-op for memory store */ }
  };
  console.log('使用纯JS内存数据库（数据不会持久化）');
}

function memoryPrepareRun(sql, args) {
  const lowerSql = sql.toLowerCase().trim();
  if (lowerSql.startsWith('insert into users')) {
    const user = {
      id: memoryStore.nextUserId++,
      phone: args[0],
      password: args[1],
      nickname: args[2],
      emerald: 100,
      created_at: new Date().toISOString(),
      last_login: new Date().toISOString()
    };
    memoryStore.users.push(user);
    // 初始化默认角色
    memoryStore.userCharacters.push({ user_id: user.id, character_id: 'steve' });
    memoryStore.userCharacters.push({ user_id: user.id, character_id: 'alex' });
    memoryStore.userCharacters.push({ user_id: user.id, character_id: 'evoker' });
    memoryStore.userStats.push({ user_id: user.id, total_games: 0, wins: 0, losses: 0, kills: 0, damage_dealt: 0 });
    return { lastInsertRowid: user.id, changes: 1 };
  }
  if (lowerSql.startsWith('insert into user_characters')) {
    memoryStore.userCharacters.push({ user_id: args[0], character_id: args[1] });
    return { changes: 1 };
  }
  if (lowerSql.startsWith('insert into user_stats')) {
    memoryStore.userStats.push({ user_id: args[0], total_games: 0, wins: 0, losses: 0, kills: 0, damage_dealt: 0 });
    return { changes: 1 };
  }
  if (lowerSql.startsWith('insert into verification_codes')) {
    memoryStore.verificationCodes.push({
      id: memoryStore.nextCodeId++,
      phone: args[0],
      code: args[1],
      created_at: new Date().toISOString(),
      expires_at: args[2],
      used: 0
    });
    return { lastInsertRowid: memoryStore.nextCodeId - 1, changes: 1 };
  }
  if (lowerSql.startsWith('update users set emerald = emerald +')) {
    const user = memoryStore.users.find(u => u.id === args[1]);
    if (user) user.emerald += args[0];
    return { changes: user ? 1 : 0 };
  }
  if (lowerSql.startsWith('update users set last_login')) {
    const user = memoryStore.users.find(u => u.id === args[0]);
    if (user) user.last_login = new Date().toISOString();
    return { changes: user ? 1 : 0 };
  }
  if (lowerSql.startsWith('update users set emerald = emerald -')) {
    const user = memoryStore.users.find(u => u.id === args[1]);
    if (user) user.emerald -= args[0];
    return { changes: user ? 1 : 0 };
  }
  if (lowerSql.startsWith('update verification_codes set used')) {
    const code = memoryStore.verificationCodes.find(c => c.id === args[0]);
    if (code) code.used = 1;
    return { changes: code ? 1 : 0 };
  }
  if (lowerSql.startsWith('update user_stats set')) {
    const stats = memoryStore.userStats.find(s => s.user_id === args[5]);
    if (stats) {
      stats.total_games += args[0] || 0;
      stats.wins += args[1] || 0;
      stats.losses += args[2] || 0;
      stats.kills += args[3] || 0;
      stats.damage_dealt += args[4] || 0;
      stats.last_updated = new Date().toISOString();
    }
    return { changes: stats ? 1 : 0 };
  }
  return { changes: 0 };
}

function memoryPrepareGet(sql, args) {
  const lowerSql = sql.toLowerCase().trim();
  if (lowerSql.includes('select * from users where phone')) {
    return memoryStore.users.find(u => u.phone === args[0] && u.password === args[1]) || null;
  }
  if (lowerSql.includes('select * from users where id')) {
    return memoryStore.users.find(u => u.id === args[0]) || null;
  }
  if (lowerSql.includes('select emerald from users where id')) {
    const user = memoryStore.users.find(u => u.id === args[0]);
    return user ? { emerald: user.emerald } : null;
  }
  if (lowerSql.includes('select * from user_characters where user_id')) {
    return memoryStore.userCharacters.find(uc => uc.user_id === args[0] && uc.character_id === args[1]) || null;
  }
  if (lowerSql.includes('select * from user_stats where user_id')) {
    return memoryStore.userStats.find(s => s.user_id === args[0]) || null;
  }
  if (lowerSql.includes('select * from verification_codes')) {
    const now = new Date().toISOString();
    return memoryStore.verificationCodes.find(c =>
      c.phone === args[0] && c.code === args[1] && c.used === 0 && c.expires_at > now
    ) || null;
  }
  return null;
}

function memoryPrepareAll(sql, args) {
  const lowerSql = sql.toLowerCase().trim();
  if (lowerSql.includes('select character_id from user_characters')) {
    return memoryStore.userCharacters
      .filter(uc => uc.user_id === args[0] && uc.owned !== 0)
      .map(uc => ({ character_id: uc.character_id }));
  }
  return [];
}

// 初始化数据库表
function initDatabase() {
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        phone TEXT UNIQUE NOT NULL,
        password TEXT,
        nickname TEXT,
        avatar TEXT,
        emerald INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_login DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS user_characters (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        character_id TEXT NOT NULL,
        owned INTEGER DEFAULT 1,
        FOREIGN KEY (user_id) REFERENCES users(id),
        UNIQUE(user_id, character_id)
      );

      CREATE TABLE IF NOT EXISTS user_stats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        total_games INTEGER DEFAULT 0,
        wins INTEGER DEFAULT 0,
        losses INTEGER DEFAULT 0,
        kills INTEGER DEFAULT 0,
        damage_dealt INTEGER DEFAULT 0,
        last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
      );

      CREATE TABLE IF NOT EXISTS verification_codes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        phone TEXT NOT NULL,
        code TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME,
        used INTEGER DEFAULT 0
      );
    `);
    console.log('所有数据库表已就绪');
  } catch (err) {
    console.error('初始化数据库表失败:', err.message);
  }
}

// 用户注册（保持回调接口兼容 server.js）
function registerUser(phone, password, nickname, callback) {
  try {
    const stmt = db.prepare(`INSERT INTO users (phone, password, nickname, emerald) VALUES (?, ?, ?, 100)`);
    const info = stmt.run(phone, password, nickname);
    const userId = info.lastInsertRowid;

    if (dbType === 'sqlite') {
      // 初始化用户角色（默认给史蒂夫和艾利克斯和唤魔者）
      db.prepare(`INSERT INTO user_characters (user_id, character_id) VALUES (?, 'steve')`).run(userId);
      db.prepare(`INSERT INTO user_characters (user_id, character_id) VALUES (?, 'alex')`).run(userId);
      db.prepare(`INSERT INTO user_characters (user_id, character_id) VALUES (?, 'evoker')`).run(userId);
      // 初始化用户战绩
      db.prepare(`INSERT INTO user_stats (user_id) VALUES (?)`).run(userId);
    }

    callback(null, { id: userId, phone, nickname, emerald: 100, characters: ['steve', 'alex', 'evoker'] });
  } catch (err) {
    callback(err, null);
  }
}

// 用户登录
function loginUser(phone, password, callback) {
  try {
    const user = db.prepare(`SELECT * FROM users WHERE phone = ? AND password = ?`).get(phone, password);
    if (user) {
      // 更新最后登录时间
      db.prepare(`UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?`).run(user.id);
      // 获取用户角色
      const characters = db.prepare(`SELECT character_id FROM user_characters WHERE user_id = ? AND owned = 1`).all(user.id);
      user.characters = characters.map(c => c.character_id);
      callback(null, user);
    } else {
      callback(new Error('手机号或密码错误'), null);
    }
  } catch (err) {
    callback(err, null);
  }
}

// 获取用户信息
function getUserById(userId, callback) {
  try {
    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
    if (!user) {
      callback(new Error('用户不存在'), null);
      return;
    }
    // 获取用户角色
    const characters = db.prepare(`SELECT character_id FROM user_characters WHERE user_id = ? AND owned = 1`).all(userId);
    // 获取用户战绩
    const stats = db.prepare(`SELECT * FROM user_stats WHERE user_id = ?`).get(userId);

    user.characters = characters.map(c => c.character_id);
    user.stats = stats || { total_games: 0, wins: 0, losses: 0, kills: 0, damage_dealt: 0 };
    callback(null, user);
  } catch (err) {
    callback(err, null);
  }
}

// 更新用户绿宝石
function updateUserEmerald(userId, amount, callback) {
  try {
    db.prepare(`UPDATE users SET emerald = emerald + ? WHERE id = ?`).run(amount, userId);
    callback(null);
  } catch (err) {
    callback(err);
  }
}

// 购买角色
function buyCharacter(userId, characterId, price, callback) {
  try {
    // 检查是否已拥有
    const existing = db.prepare(`SELECT * FROM user_characters WHERE user_id = ? AND character_id = ?`).get(userId, characterId);
    if (existing) {
      callback(new Error('已拥有该角色'));
      return;
    }
    // 检查绿宝石是否足够
    const user = db.prepare(`SELECT emerald FROM users WHERE id = ?`).get(userId);
    if (user.emerald < price) {
      callback(new Error('绿宝石不足'));
      return;
    }
    // 扣除绿宝石并添加角色
    db.prepare(`UPDATE users SET emerald = emerald - ? WHERE id = ?`).run(price, userId);
    db.prepare(`INSERT INTO user_characters (user_id, character_id) VALUES (?, ?)`).run(userId, characterId);
    callback(null);
  } catch (err) {
    callback(err);
  }
}

// 更新用户战绩
function updateUserStats(userId, stats, callback) {
  try {
    db.prepare(`
      UPDATE user_stats SET 
        total_games = total_games + ?,
        wins = wins + ?,
        losses = losses + ?,
        kills = kills + ?,
        damage_dealt = damage_dealt + ?,
        last_updated = CURRENT_TIMESTAMP
        WHERE user_id = ?
    `).run(stats.totalGames || 0, stats.wins || 0, stats.losses || 0, stats.kills || 0, stats.damageDealt || 0, userId);
    callback(null);
  } catch (err) {
    callback(err);
  }
}

// 保存验证码
function saveVerificationCode(phone, code, callback) {
  try {
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    db.prepare(`INSERT INTO verification_codes (phone, code, expires_at) VALUES (?, ?, ?)`).run(phone, code, expiresAt);
    callback(null);
  } catch (err) {
    callback(err);
  }
}

// 验证验证码
function verifyCode(phone, code, callback) {
  try {
    const row = db.prepare(`
      SELECT * FROM verification_codes 
      WHERE phone = ? AND code = ? AND used = 0 AND expires_at > CURRENT_TIMESTAMP 
      ORDER BY created_at DESC LIMIT 1
    `).get(phone, code);
    if (row) {
      db.prepare(`UPDATE verification_codes SET used = 1 WHERE id = ?`).run(row.id);
      callback(null, true);
    } else {
      callback(null, false);
    }
  } catch (err) {
    callback(err, false);
  }
}

module.exports = {
  getDatabase,
  registerUser,
  loginUser,
  getUserById,
  updateUserEmerald,
  buyCharacter,
  updateUserStats,
  saveVerificationCode,
  verifyCode
};
