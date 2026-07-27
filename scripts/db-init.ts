import fs from 'fs';
import path from 'path';
import { open } from 'sqlite';
import sqlite3 from 'sqlite3';

// 1. 定义数据源和数据库目标路径 (使用 process.cwd() 代替 __dirname，支持 ES Module)
const sourceJsonPath = 'C:/Users/fengt/Downloads/chinese-dictionary-main/chinese-dictionary-main/character/common/char_common_detail.json';
const dbDir = path.resolve(process.cwd(), 'server');
const dbPath = path.join(dbDir, 'dictionary.db');

console.log('--- 汉字词典 SQLite 数据库初始化 ---');
console.log(`数据源路径: ${sourceJsonPath}`);
console.log(`目标数据库: ${dbPath}`);

// 2. 检查源文件是否存在
if (!fs.existsSync(sourceJsonPath)) {
  console.error(`错误: 找不到字词库数据源文件: ${sourceJsonPath}`);
  console.error('请确保 chinese-dictionary-main 仓库已正确下载。');
  process.exit(1);
}

// 3. 确保目标目录存在
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

interface Explanation {
  content: string;
  speech?: string;
  example?: string;
  detail?: Array<{ text: string; book?: string }>;
  words?: Array<{ word: string; text?: string; example?: string }>;
}

interface Pronunciation {
  pinyin: string;
  explanations: Explanation[];
}

interface DictItem {
  char: string;
  pronunciations: Pronunciation[];
  index: number;
}

async function run() {
  // 4. 初始化 SQLite 数据库连接
  const db = await open({
    filename: dbPath,
    driver: sqlite3.Database
  });

  // 5. 创建表结构
  await db.exec(`
    CREATE TABLE IF NOT EXISTS common_chars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      char TEXT UNIQUE NOT NULL,
      pinyin_list TEXT NOT NULL,  -- 拼音列表，多音字用逗号分隔，方便 LIKE 模糊查询
      raw_json TEXT NOT NULL       -- 存放原始的所有解释和多音字结构的 JSON 字符串
    )
  `);

  // 对汉字和拼音建立索引，提升查询效率
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_char ON common_chars(char)`);
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_pinyins ON common_chars(pinyin_list)`);

  console.log('正在读取并解析数据文件...');

  // 6. 读取并解析数据（兼容处理该文件开头缺少 [ 、结尾有逗号的情况）
  let rawData = fs.readFileSync(sourceJsonPath, 'utf8').trim();
  if (!rawData.startsWith('[')) {
    rawData = '[' + rawData + ']';
  }

  try {
    const characters: DictItem[] = JSON.parse(rawData);
    console.log(`成功解析 ${characters.length} 个汉字，开始写入数据库...`);

    // 7. 开启数据库事务，进行批量插入以确保极高的性能
    await db.exec('BEGIN TRANSACTION');
    
    const insertStmt = await db.prepare('INSERT OR REPLACE INTO common_chars (char, pinyin_list, raw_json) VALUES (?, ?, ?)');

    for (const item of characters) {
      const char = item.char;
      // 收集这个字的所有读音，以逗号拼接成字符串
      const pinyins = item.pronunciations.map(p => p.pinyin).filter(Boolean).join(',');
      // 完整数据转为字符串存入
      const rawJson = JSON.stringify(item.pronunciations);
      
      await insertStmt.run(char, pinyins, rawJson);
    }

    await insertStmt.finalize();
    await db.exec('COMMIT');

    console.log(`导入成功！共写入 ${characters.length} 条字词数据。`);
  } catch (e) {
    await db.exec('ROLLBACK');
    console.error('解析或写入数据库失败, 已回滚事务:', e);
  } finally {
    await db.close();
    console.log('数据库连接已关闭。');
  }
}

run().catch(err => {
  console.error('导入脚本执行异常:', err);
});
