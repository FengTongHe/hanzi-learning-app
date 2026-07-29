import fs from 'fs';
import path from 'path';
import { open, Database as SqliteDatabase } from 'sqlite';
import sqlite3 from 'sqlite3';
import cnchar from 'cnchar';
import { pinyin } from 'pinyin-pro';
import { HanziItem, MemorizedStatus } from '../src/types';
import { getDictionaryEntry } from './dictionary';

const DATA_FILE = path.join(process.cwd(), 'data_hanzi_store.json');

class HanziStore {
  private db: any = null;
  private isInitialized = false;

  public async init() {
    if (this.isInitialized) return;
    
    const dbPath = path.resolve(process.cwd(), 'server/dictionary.db');
    this.db = await open({
      filename: dbPath,
      driver: sqlite3.Database
    });

    // Create learning_progress and user_settings tables if they don't exist
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS learning_progress (
        char TEXT PRIMARY KEY,
        memorizedStatus TEXT NOT NULL DEFAULT 'new',
        intervalDays INTEGER NOT NULL DEFAULT 0,
        reviewCount INTEGER NOT NULL DEFAULT 0,
        mistakeCount INTEGER NOT NULL DEFAULT 0,
        lastReviewed TEXT,
        createdAt TEXT NOT NULL,
        radical TEXT,
        strokeCount INTEGER
      );

      CREATE TABLE IF NOT EXISTS user_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    // Migrate from data_hanzi_store.json if it exists and learning_progress is empty
    const checkEmpty = await this.db.get('SELECT COUNT(*) as count FROM learning_progress');
    if (checkEmpty.count === 0 && fs.existsSync(DATA_FILE)) {
      try {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        const parsed: HanziItem[] = JSON.parse(raw);
        for (const item of parsed) {
          await this.db.run(`
            INSERT OR IGNORE INTO learning_progress (
              char, memorizedStatus, intervalDays, reviewCount, mistakeCount, lastReviewed, createdAt, radical, strokeCount
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `, [
            item.char, item.memorizedStatus, item.intervalDays, item.reviewCount,
            item.mistakeCount, item.lastReviewed || null, item.createdAt,
            item.radical || null, item.strokeCount || null
          ]);
        }
        console.log('Successfully migrated learning history from data_hanzi_store.json to SQLite database.');
      } catch (e) {
        console.error('Failed to migrate data_hanzi_store.json:', e);
      }
    }

    this.isInitialized = true;
  }

  public async getCurrentPlanId(): Promise<number> {
    const row = await this.db.get("SELECT value FROM user_settings WHERE key = 'current_plan_id'");
    return row ? parseInt(row.value, 10) : 1;
  }

  public async selectPlan(planId: number): Promise<void> {
    await this.db.run(
      "INSERT OR REPLACE INTO user_settings (key, value) VALUES ('current_plan_id', ?)",
      [planId.toString()]
    );
  }

  public async getDailyTasks() {
    const planId = await this.getCurrentPlanId();
    const minId = (planId - 1) * 20 + 1;
    const maxId = planId * 20;

    // Fetch all characters in the current plan from common_chars
    const rows = await this.db.all(`
      SELECT cc.id, cc.char, cc.pinyin_list,
             lp.memorizedStatus, lp.intervalDays, lp.reviewCount, lp.mistakeCount, lp.lastReviewed, lp.createdAt, lp.radical, lp.strokeCount
      FROM common_chars cc
      LEFT JOIN learning_progress lp ON cc.char = lp.char
      WHERE cc.id >= ? AND cc.id <= ?
      ORDER BY cc.id ASC
    `, [minId, maxId]);

    const allItems: HanziItem[] = [];

    for (const row of rows) {
      const dict = getDictionaryEntry(row.char);
      
      let radical = row.radical || '常用';
      let strokeCount = row.strokeCount;
      if (strokeCount === null || strokeCount === undefined) {
        try {
          const rawSc = cnchar.stroke(row.char);
          if (typeof rawSc === 'number') strokeCount = rawSc;
          else if (Array.isArray(rawSc) && typeof rawSc[0] === 'number') strokeCount = rawSc[0];
        } catch (e) {}
        if (!strokeCount) strokeCount = 4;
      }

      const item: HanziItem = {
        id: `hz_${row.id}_${row.char}`,
        char: row.char,
        pinyin: row.pinyin_list.split(',')[0],
        radical,
        strokeCount,
        memorizedStatus: row.memorizedStatus || 'new',
        intervalDays: row.intervalDays || 0,
        reviewCount: row.reviewCount || 0,
        mistakeCount: row.mistakeCount || 0,
        lastReviewed: row.lastReviewed || undefined,
        createdAt: row.createdAt || new Date().toISOString(),
        aiWord: dict.word,
        aiWordPinyin: dict.wordPinyin,
        aiMeaning: dict.meaning,
        aiMeaningPinyin: dict.meaningPinyin,
        aiSentence: dict.sentence,
        aiSentencePinyin: dict.sentencePinyin,
      };
      allItems.push(item);
    }

    // Filter review and new queues for this plan
    const reviewQueue = allItems.filter((i) => i.memorizedStatus === 'unmemorized');
    const newQueue = allItems.filter((i) => i.memorizedStatus === 'new');

    const total = allItems.length;
    const memorized = allItems.filter((i) => i.memorizedStatus === 'memorized').length;
    const unmemorized = reviewQueue.length;
    const newCount = newQueue.length;

    // Today reviewed count (reviewed on the same local calendar day, globally)
    const now = new Date();
    const allTodayReviewedRows = await this.db.all(`
      SELECT lastReviewed FROM learning_progress WHERE lastReviewed IS NOT NULL
    `);
    const todayReviewed = allTodayReviewedRows.filter((r) => {
      const reviewDate = new Date(r.lastReviewed);
      return (
        reviewDate.getFullYear() === now.getFullYear() &&
        reviewDate.getMonth() === now.getMonth() &&
        reviewDate.getDate() === now.getDate()
      );
    }).length;

    return {
      reviewQueue,
      newQueue,
      stats: {
        total,
        memorized,
        unmemorized,
        new: newCount,
        todayReviewed,
      },
      currentPlanId: planId,
    };
  }

  public async submitResult(
    char: string,
    result: 'correct' | 'wrong',
    mode: 'learn' | 'dictation' = 'dictation',
    mistakesInQuiz = 0
  ): Promise<any> {
    let item = await this.db.get('SELECT * FROM learning_progress WHERE char = ?', [char]);

    if (!item) {
      let strokeCount = 4;
      try {
        const rawSc = cnchar.stroke(char);
        if (typeof rawSc === 'number') strokeCount = rawSc;
        else if (Array.isArray(rawSc) && typeof rawSc[0] === 'number') strokeCount = rawSc[0];
      } catch (e) {}

      item = {
        char,
        memorizedStatus: 'new',
        intervalDays: 0,
        reviewCount: 0,
        mistakeCount: 0,
        lastReviewed: null,
        createdAt: new Date().toISOString(),
        radical: '常用',
        strokeCount: strokeCount || 4,
      };
    }

    const nowIso = new Date().toISOString();
    let reviewCount = item.reviewCount + 1;
    let mistakeCount = item.mistakeCount;
    let memorizedStatus = item.memorizedStatus;
    let intervalDays = item.intervalDays;

    if (result === 'correct') {
      if (mode === 'dictation' || item.memorizedStatus !== 'new') {
        memorizedStatus = 'memorized';
        intervalDays = item.intervalDays === 0 ? 3 : Math.min(item.intervalDays * 2, 30);
      } else {
        memorizedStatus = 'unmemorized';
        intervalDays = 1;
      }
    } else {
      memorizedStatus = 'unmemorized';
      mistakeCount += 1;
      intervalDays = 0;
    }

    await this.db.run(`
      INSERT OR REPLACE INTO learning_progress (
        char, memorizedStatus, intervalDays, reviewCount, mistakeCount, lastReviewed, createdAt, radical, strokeCount
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      char, memorizedStatus, intervalDays, reviewCount, mistakeCount, nowIso, item.createdAt || nowIso, item.radical || '常用', item.strokeCount || 4
    ]);

    const dailyData = await this.getDailyTasks();

    return {
      success: true,
      item: {
        char,
        memorizedStatus,
        intervalDays,
        reviewCount,
        mistakeCount,
        lastReviewed: nowIso,
        createdAt: item.createdAt || nowIso,
      },
      stats: dailyData.stats,
    };
  }

  public async setStatus(char: string, status: MemorizedStatus): Promise<void> {
    let item = await this.db.get('SELECT * FROM learning_progress WHERE char = ?', [char]);
    const nowIso = new Date().toISOString();
    if (!item) {
      let strokeCount = 4;
      try {
        const rawSc = cnchar.stroke(char);
        if (typeof rawSc === 'number') strokeCount = rawSc;
        else if (Array.isArray(rawSc) && typeof rawSc[0] === 'number') strokeCount = rawSc[0];
      } catch (e) {}

      await this.db.run(`
        INSERT INTO learning_progress (char, memorizedStatus, intervalDays, reviewCount, mistakeCount, createdAt, radical, strokeCount)
        VALUES (?, ?, 0, 0, 0, ?, '常用', ?)
      `, [char, status, nowIso, strokeCount || 4]);
    } else {
      await this.db.run(`
        UPDATE learning_progress
        SET memorizedStatus = ?
        WHERE char = ?
      `, [status, char]);
    }
  }

  public async resetAllToNew(): Promise<void> {
    const planId = await this.getCurrentPlanId();
    const minId = (planId - 1) * 20 + 1;
    const maxId = planId * 20;

    const rows = await this.db.all('SELECT char FROM common_chars WHERE id >= ? AND id <= ?', [minId, maxId]);
    const chars = rows.map(r => r.char);

    for (const char of chars) {
      await this.db.run(`
        UPDATE learning_progress
        SET memorizedStatus = 'new', intervalDays = 0, reviewCount = 0, mistakeCount = 0, lastReviewed = NULL
        WHERE char = ?
      `, [char]);
    }
  }

  public async getDashboard() {
    const planId = await this.getCurrentPlanId();
    const minId = (planId - 1) * 20 + 1;
    const maxId = planId * 20;

    // Fetch all characters in the current plan from common_chars
    const rows = await this.db.all(`
      SELECT cc.id, cc.char, cc.pinyin_list,
             lp.memorizedStatus, lp.intervalDays, lp.reviewCount, lp.mistakeCount, lp.lastReviewed, lp.createdAt, lp.radical, lp.strokeCount
      FROM common_chars cc
      LEFT JOIN learning_progress lp ON cc.char = lp.char
      WHERE cc.id >= ? AND cc.id <= ?
      ORDER BY cc.id ASC
    `, [minId, maxId]);

    const memorized: HanziItem[] = [];
    const unmemorized: HanziItem[] = [];
    const newWords: HanziItem[] = [];

    for (const row of rows) {
      const dict = getDictionaryEntry(row.char);
      let radical = row.radical || '常用';
      let strokeCount = row.strokeCount;
      if (strokeCount === null || strokeCount === undefined) {
        try {
          const rawSc = cnchar.stroke(row.char);
          if (typeof rawSc === 'number') strokeCount = rawSc;
          else if (Array.isArray(rawSc) && typeof rawSc[0] === 'number') strokeCount = rawSc[0];
        } catch (e) {}
        if (!strokeCount) strokeCount = 4;
      }

      const item: HanziItem = {
        id: `hz_${row.id}_${row.char}`,
        char: row.char,
        pinyin: row.pinyin_list.split(',')[0],
        radical,
        strokeCount,
        memorizedStatus: row.memorizedStatus || 'new',
        intervalDays: row.intervalDays || 0,
        reviewCount: row.reviewCount || 0,
        mistakeCount: row.mistakeCount || 0,
        lastReviewed: row.lastReviewed || undefined,
        createdAt: row.createdAt || new Date().toISOString(),
        aiWord: dict.word,
        aiWordPinyin: dict.wordPinyin,
        aiMeaning: dict.meaning,
        aiMeaningPinyin: dict.meaningPinyin,
        aiSentence: dict.sentence,
        aiSentencePinyin: dict.sentencePinyin,
      };

      if (item.memorizedStatus === 'memorized') {
        memorized.push(item);
      } else if (item.memorizedStatus === 'unmemorized') {
        unmemorized.push(item);
      } else {
        newWords.push(item);
      }
    }

    const total = rows.length;
    const memorizedCount = memorized.length;
    const unmemorizedCount = unmemorized.length;
    const newCount = newWords.length;
    const memorizedRate = total > 0 ? Math.round((memorizedCount / total) * 100) : 0;

    // Calculate plan progress for plans 1 to 100
    const allProgressRows = await this.db.all(`
      SELECT cc.id
      FROM common_chars cc
      JOIN learning_progress lp ON cc.char = lp.char
      WHERE cc.id <= 2000 AND lp.memorizedStatus = 'memorized'
    `);

    const planProgress: Record<number, number> = {};
    for (let p = 1; p <= 100; p++) {
      planProgress[p] = 0;
    }
    for (const row of allProgressRows) {
      const pId = Math.floor((row.id - 1) / 20) + 1;
      if (pId >= 1 && pId <= 100) {
        planProgress[pId]++;
      }
    }

    const planProgressList = Object.entries(planProgress).map(([id, count]) => ({
      planId: parseInt(id, 10),
      completedCount: count,
      totalCount: 20,
    }));

    return {
      memorized,
      unmemorized,
      newWords,
      stats: {
        total,
        memorizedCount,
        unmemorizedCount,
        newCount,
        memorizedRate,
      },
      currentPlanId: planId,
      planProgress: planProgressList,
    };
  }

  public async addCharacter(itemData: Partial<HanziItem> & { char: string }): Promise<HanziItem> {
    const char = itemData.char;
    let existing = await this.db.get('SELECT char FROM common_chars WHERE char = ?', [char]);
    if (!existing) {
      const dict = getDictionaryEntry(char);
      const pinyinVal = itemData.pinyin || pinyin(char, { toneType: 'symbol' });
      
      const mockRawJson = JSON.stringify([{
        pronunciation: pinyinVal,
        explanations: [{
          content: dict.meaning,
          words: [{
            word: dict.word,
            example: dict.sentence
          }]
        }]
      }]);

      await this.db.run(`
        INSERT INTO common_chars (char, pinyin_list, raw_json)
        VALUES (?, ?, ?)
      `, [char, pinyinVal, mockRawJson]);
    }

    let progress = await this.db.get('SELECT * FROM learning_progress WHERE char = ?', [char]);
    const nowIso = new Date().toISOString();
    if (!progress) {
      let strokeCount = itemData.strokeCount;
      if (strokeCount === null || strokeCount === undefined) {
        try {
          const rawSc = cnchar.stroke(char);
          if (typeof rawSc === 'number') strokeCount = rawSc;
          else if (Array.isArray(rawSc) && typeof rawSc[0] === 'number') strokeCount = rawSc[0];
        } catch (e) {}
      }

      await this.db.run(`
        INSERT INTO learning_progress (
          char, memorizedStatus, intervalDays, reviewCount, mistakeCount, createdAt, radical, strokeCount
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        char, 'new', 0, 0, 0, nowIso, itemData.radical || '常用', strokeCount || 4
      ]);
    }

    const dict = getDictionaryEntry(char);
    const cc = await this.db.get('SELECT id, pinyin_list FROM common_chars WHERE char = ?', [char]);
    const updatedProgress = await this.db.get('SELECT * FROM learning_progress WHERE char = ?', [char]);

    return {
      id: `hz_${cc.id}_${char}`,
      char,
      pinyin: cc.pinyin_list.split(',')[0],
      radical: updatedProgress.radical || '常用',
      strokeCount: updatedProgress.strokeCount || 4,
      memorizedStatus: updatedProgress.memorizedStatus,
      intervalDays: updatedProgress.intervalDays,
      reviewCount: updatedProgress.reviewCount,
      mistakeCount: updatedProgress.mistakeCount,
      lastReviewed: updatedProgress.lastReviewed || undefined,
      createdAt: updatedProgress.createdAt,
      aiWord: dict.word,
      aiWordPinyin: dict.wordPinyin,
      aiMeaning: dict.meaning,
      aiMeaningPinyin: dict.meaningPinyin,
      aiSentence: dict.sentence,
      aiSentencePinyin: dict.sentencePinyin,
    };
  }
}

export const hanziStore = new HanziStore();
