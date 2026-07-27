import fs from 'fs';
import path from 'path';
import { HanziItem, MemorizedStatus } from '../src/types';
import { initialHanziList } from './data';
import { getDictionaryEntry } from './dictionary';

const DATA_FILE = path.join(process.cwd(), 'data_hanzi_store.json');

class HanziStore {
  private items: Map<string, HanziItem> = new Map();

  private isInitialized = false;

  constructor() {
    // 构造函数中不再自动初始化，改由 server.ts 在数据库加载完成后统一调用 init()
  }

  public init() {
    if (this.isInitialized) return;
    this.initStore();
    this.isInitialized = true;
  }

  private initStore() {
    if (fs.existsSync(DATA_FILE)) {
      try {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        const parsed: HanziItem[] = JSON.parse(raw);
        parsed.forEach((item) => {
          // If item contains generic auto-generated fallback strings or single char word, refresh from dictionary
          if ((item.aiWord?.endsWith('字') && item.char !== '字') || item.aiWord === item.char || item.aiMeaning?.includes('汉字「')) {
            const dict = getDictionaryEntry(item.char);
            item.aiWord = dict.word;
            item.aiWordPinyin = dict.wordPinyin;
            item.aiMeaning = dict.meaning;
            item.aiMeaningPinyin = dict.meaningPinyin;
            item.aiSentence = dict.sentence;
            item.aiSentencePinyin = dict.sentencePinyin;
          }
          // Auto fill missing dictionary details
          if (!item.aiMeaning || !item.aiWord || !item.aiSentence) {
            const dict = getDictionaryEntry(item.char);
            if (!item.aiMeaning) {
              item.aiMeaning = dict.meaning;
              item.aiMeaningPinyin = dict.meaningPinyin;
            }
            if (!item.aiWord) {
              item.aiWord = dict.word;
              item.aiWordPinyin = dict.wordPinyin;
            }
            if (!item.aiSentence) {
              item.aiSentence = dict.sentence;
              item.aiSentencePinyin = dict.sentencePinyin;
            }
          }
          this.items.set(item.char, item);
        });
        this.save();
        return;
      } catch (e) {
        console.error('Failed to parse existing data file, re-seeding...', e);
      }
    }

    // Seed initial list
    initialHanziList.forEach((seed, index) => {
      const dict = getDictionaryEntry(seed.char);
      const item: HanziItem = {
        ...seed,
        id: `hz_${index + 1}_${seed.char}`,
        aiMeaning: seed.aiMeaning || dict.meaning,
        aiMeaningPinyin: seed.aiMeaningPinyin || dict.meaningPinyin,
        aiWord: seed.aiWord || dict.word,
        aiWordPinyin: seed.aiWordPinyin || dict.wordPinyin,
        aiSentence: seed.aiSentence || dict.sentence,
        aiSentencePinyin: seed.aiSentencePinyin || dict.sentencePinyin,
        createdAt: new Date().toISOString(),
      };
      this.items.set(item.char, item);
    });

    this.save();
  }

  private save() {
    try {
      const list = Array.from(this.items.values());
      fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), 'utf-8');
    } catch (e) {
      console.error('Failed to save hanzi store to file:', e);
    }
  }

  public getAll(): HanziItem[] {
    return Array.from(this.items.values());
  }

  public getByChar(char: string): HanziItem | undefined {
    return this.items.get(char);
  }

  public getDailyTasks() {
    const all = this.getAll();

    // Review Queue: Unmemorized items (need practice / failed before)
    const reviewQueue = all.filter((i) => i.memorizedStatus === 'unmemorized');
    const memorizedItems = all.filter((i) => i.memorizedStatus === 'memorized');
    const newQueue = all.filter((i) => i.memorizedStatus === 'new');

    const total = all.length;
    const memorized = memorizedItems.length;
    const unmemorized = reviewQueue.length;
    const newCount = newQueue.length;

    // Today reviewed count (reviewed within last 24h)
    const now = Date.now();
    const todayReviewed = all.filter(
      (i) => i.lastReviewed && now - new Date(i.lastReviewed).getTime() < 86400000
    ).length;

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
    };
  }

  public submitResult(
    char: string,
    result: 'correct' | 'wrong',
    mode: 'learn' | 'dictation' = 'dictation',
    mistakesInQuiz = 0
  ): HanziItem {
    let item = this.items.get(char);

    if (!item) {
      item = {
        id: `hz_${Date.now()}_${char}`,
        char,
        pinyin: '',
        memorizedStatus: 'new',
        intervalDays: 0,
        reviewCount: 0,
        mistakeCount: 0,
        createdAt: new Date().toISOString(),
      };
    }

    const nowIso = new Date().toISOString();
    item.reviewCount += 1;
    item.lastReviewed = nowIso;

    if (result === 'correct') {
      if (mode === 'dictation' || item.memorizedStatus !== 'new') {
        // Dictation passed -> mark as memorized (已记住)
        item.memorizedStatus = 'memorized';
        item.intervalDays = item.intervalDays === 0 ? 3 : Math.min(item.intervalDays * 2, 30);
      } else {
        // Initial tracing in learn mode -> move to unmemorized (待复习)
        item.memorizedStatus = 'unmemorized';
        item.intervalDays = 1;
      }
    } else {
      item.memorizedStatus = 'unmemorized';
      item.mistakeCount += 1;
      item.intervalDays = 0;
    }

    this.items.set(char, item);
    this.save();
    return item;
  }

  public updateAiContent(
    char: string,
    aiWord: string,
    aiWordPinyin: string,
    aiSentence: string,
    aiSentencePinyin: string,
    aiMeaning?: string,
    aiMeaningPinyin?: string
  ) {
    const item = this.items.get(char);
    if (item) {
      item.aiWord = aiWord;
      item.aiWordPinyin = aiWordPinyin;
      item.aiSentence = aiSentence;
      item.aiSentencePinyin = aiSentencePinyin;
      if (aiMeaning) item.aiMeaning = aiMeaning;
      if (aiMeaningPinyin) item.aiMeaningPinyin = aiMeaningPinyin;
      this.items.set(char, item);
      this.save();
    }
  }

  public addCharacter(itemData: Partial<HanziItem> & { char: string }): HanziItem {
    const existing = this.items.get(itemData.char);
    if (existing) return existing;

    const dict = getDictionaryEntry(itemData.char);
    const newItem: HanziItem = {
      id: `hz_${Date.now()}_${itemData.char}`,
      char: itemData.char,
      pinyin: itemData.pinyin || '',
      radical: itemData.radical || '',
      strokeCount: itemData.strokeCount || 0,
      memorizedStatus: 'new',
      intervalDays: 0,
      reviewCount: 0,
      mistakeCount: 0,
      aiWord: itemData.aiWord || dict.word,
      aiWordPinyin: itemData.aiWordPinyin || dict.wordPinyin,
      aiMeaning: itemData.aiMeaning || dict.meaning,
      aiMeaningPinyin: itemData.aiMeaningPinyin || dict.meaningPinyin,
      aiSentence: itemData.aiSentence || dict.sentence,
      aiSentencePinyin: itemData.aiSentencePinyin || dict.sentencePinyin,
      categoryTags: itemData.categoryTags || ['自定义生字'],
      createdAt: new Date().toISOString(),
    };

    this.items.set(itemData.char, newItem);
    this.save();
    return newItem;
  }

  public setStatus(char: string, status: MemorizedStatus) {
    const item = this.items.get(char);
    if (item) {
      item.memorizedStatus = status;
      this.save();
    }
  }

  public resetAllToNew() {
    this.items.forEach((item) => {
      item.memorizedStatus = 'new';
      item.intervalDays = 0;
      item.reviewCount = 0;
      item.mistakeCount = 0;
    });
    this.save();
  }

  public getDashboard() {
    const all = this.getAll();
    const memorized = all.filter((i) => i.memorizedStatus === 'memorized');
    const unmemorized = all.filter((i) => i.memorizedStatus === 'unmemorized');
    const newWords = all.filter((i) => i.memorizedStatus === 'new');

    const total = all.length;
    const memorizedCount = memorized.length;
    const unmemorizedCount = unmemorized.length;
    const newCount = newWords.length;
    const memorizedRate = total > 0 ? Math.round((memorizedCount / total) * 100) : 0;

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
    };
  }
}

export const hanziStore = new HanziStore();
