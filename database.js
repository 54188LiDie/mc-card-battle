const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// 数据库文件路径
const DB_PATH = path.join(__dirname, 'game_database.db');

// 创建数据库连接
let db = null;

function getDatabase() {
  if (!db) {
    db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        console.error('数据库连接失败:', err);
      } else {
        console.log('数据库连接成功');
        initDatabase();
      }
    });
  }
  return db;
}

// 初始化数据库表
function initDatabase() {
  db.serialize(() => {
    // 用户表
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT UNIQUE NOT NULL,
      password TEXT,
      nickname TEXT,
      avatar TEXT,
      emerald INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_login DATETIME DEFAULT CURRENT_TIMESTAMP
    )`, (err) => {
      if (err) {
        console.error('创建用户表失败:', err);
      } else {
        console.log('用户表已就绪');
      }
    });

    // 用户角色表
    db.run(`CREATE TABLE IF NOT EXISTS user_characters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      character_id TEXT NOT NULL,
      owned INTEGER DEFAULT 1,
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(user_id, character_id)
    )`, (err) => {
      if (err) {
        console.error('创建用户角色表失败:', err);
      } else {
        console.log('用户角色表已就绪');
      }
    });

    // 用户战绩表
    db.run(`CREATE TABLE IF NOT EXISTS user_stats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      total_games INTEGER DEFAULT 0,
      wins INTEGER DEFAULT 0,
      losses INTEGER DEFAULT 0,
      kills INTEGER DEFAULT 0,
      damage_dealt INTEGER DEFAULT 0,
      last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )`, (err) => {
      if (err) {
        console.error('创建用户战绩表失败:', err);
      } else {
        console.log('用户战绩表已就绪');
      }
    });

    // 验证码表（用于手机验证）
    db.run(`CREATE TABLE IF NOT EXISTS verification_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      code TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      expires_at DATETIME,
      used INTEGER DEFAULT 0
    )`, (err) => {
      if (err) {
        console.error('创建验证码表失败:', err);
      } else {
        console.log('验证码表已就绪');
      }
    });
  });
}

// 用户注册
function registerUser(phone, password, nickname, callback) {
  const sql = `INSERT INTO users (phone, password, nickname, emerald) VALUES (?, ?, ?, 100)`;
  db.run(sql, [phone, password, nickname], function(err) {
    if (err) {
      callback(err, null);
    } else {
      const userId = this.lastID;
      // 初始化用户角色（默认给史蒂夫和艾利克斯）
      db.run(`INSERT INTO user_characters (user_id, character_id) VALUES (?, 'steve')`, [userId]);
      db.run(`INSERT INTO user_characters (user_id, character_id) VALUES (?, 'alex')`, [userId]);
      // 初始化用户战绩
      db.run(`INSERT INTO user_stats (user_id) VALUES (?)`, [userId]);
      callback(null, { id: userId, phone, nickname, emerald: 100, characters: ['steve', 'alex'] });
    }
  });
}

// 用户登录
function loginUser(phone, password, callback) {
  const sql = `SELECT * FROM users WHERE phone = ? AND password = ?`;
  db.get(sql, [phone, password], (err, row) => {
    if (err) {
      callback(err, null);
    } else if (row) {
      // 更新最后登录时间
      db.run(`UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?`, [row.id]);
      // 获取用户角色
      db.all(`SELECT character_id FROM user_characters WHERE user_id = ? AND owned = 1`, [row.id], (err, characters) => {
        if (err) {
          callback(err, null);
        } else {
          row.characters = characters.map(c => c.character_id);
          callback(null, row);
        }
      });
    } else {
      callback(new Error('手机号或密码错误'), null);
    }
  });
}

// 获取用户信息
function getUserById(userId, callback) {
  const sql = `SELECT * FROM users WHERE id = ?`;
  db.get(sql, [userId], (err, user) => {
    if (err) {
      callback(err, null);
    } else if (!user) {
      callback(new Error('用户不存在'), null);
    } else {
      // 获取用户角色
      db.all(`SELECT character_id FROM user_characters WHERE user_id = ? AND owned = 1`, [userId], (err, characters) => {
        if (err) {
          callback(err, null);
        } else {
          // 获取用户战绩
          db.get(`SELECT * FROM user_stats WHERE user_id = ?`, [userId], (err, stats) => {
            if (err) {
              callback(err, null);
            } else {
              user.characters = characters.map(c => c.character_id);
              user.stats = stats || { total_games: 0, wins: 0, losses: 0, kills: 0, damage_dealt: 0 };
              callback(null, user);
            }
          });
        }
      });
    }
  });
}

// 更新用户绿宝石
function updateUserEmerald(userId, amount, callback) {
  const sql = `UPDATE users SET emerald = emerald + ? WHERE id = ?`;
  db.run(sql, [amount, userId], function(err) {
    if (err) {
      callback(err);
    } else {
      callback(null);
    }
  });
}

// 购买角色
function buyCharacter(userId, characterId, price, callback) {
  db.serialize(() => {
    // 检查是否已拥有
    db.get(`SELECT * FROM user_characters WHERE user_id = ? AND character_id = ?`, [userId, characterId], (err, row) => {
      if (err) {
        callback(err);
      } else if (row) {
        callback(new Error('已拥有该角色'));
      } else {
        // 扣除绿宝石
        db.get(`SELECT emerald FROM users WHERE id = ?`, [userId], (err, user) => {
          if (err) {
            callback(err);
          } else if (user.emerald < price) {
            callback(new Error('绿宝石不足'));
          } else {
            db.run(`UPDATE users SET emerald = emerald - ? WHERE id = ?`, [price, userId]);
            db.run(`INSERT INTO user_characters (user_id, character_id) VALUES (?, ?)`, [userId, characterId]);
            callback(null);
          }
        });
      }
    });
  });
}

// 更新用户战绩
function updateUserStats(userId, stats, callback) {
  const sql = `UPDATE user_stats SET 
    total_games = total_games + ?,
    wins = wins + ?,
    losses = losses + ?,
    kills = kills + ?,
    damage_dealt = damage_dealt + ?,
    last_updated = CURRENT_TIMESTAMP
    WHERE user_id = ?`;
  db.run(sql, [stats.totalGames || 0, stats.wins || 0, stats.losses || 0, stats.kills || 0, stats.damageDealt || 0, userId], function(err) {
    if (err) {
      callback(err);
    } else {
      callback(null);
    }
  });
}

// 保存验证码
function saveVerificationCode(phone, code, callback) {
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5分钟有效期
  const sql = `INSERT INTO verification_codes (phone, code, expires_at) VALUES (?, ?, ?)`;
  db.run(sql, [phone, code, expiresAt], (err) => {
    if (err) {
      callback(err);
    } else {
      callback(null);
    }
  });
}

// 验证验证码
function verifyCode(phone, code, callback) {
  const sql = `SELECT * FROM verification_codes 
    WHERE phone = ? AND code = ? AND used = 0 AND expires_at > CURRENT_TIMESTAMP 
    ORDER BY created_at DESC LIMIT 1`;
  db.get(sql, [phone, code], (err, row) => {
    if (err) {
      callback(err, false);
    } else if (row) {
      // 标记为已使用
      db.run(`UPDATE verification_codes SET used = 1 WHERE id = ?`, [row.id]);
      callback(null, true);
    } else {
      callback(null, false);
    }
  });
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
