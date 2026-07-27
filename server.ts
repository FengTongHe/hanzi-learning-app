import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { pinyin } from 'pinyin-pro';
import { hanziStore } from './server/store';
import { getDictionaryEntry, initDictionary } from './server/dictionary';

const app = express();
const PORT = 3000;

app.use(express.json());

// ---------------- API ENDPOINTS ----------------

// 1. Get Daily Tasks Queue
app.get('/api/daily-tasks', (req, res) => {
  try {
    const tasks = hanziStore.getDailyTasks();
    res.json(tasks);
  } catch (error) {
    console.error('Error fetching daily tasks:', error);
    res.status(500).json({ error: 'Failed to fetch daily tasks' });
  }
});

// 2. Fetch Word & Sentence from Open-Source Dictionary
app.post('/api/generate-sentence', async (req, res) => {
  const { char } = req.body;
  if (!char) {
    return res.status(400).json({ error: 'Character (char) is required' });
  }

  // Query Open-Source Dictionary Library
  const dictEntry = getDictionaryEntry(char);

  // Check if we already have cached content in store
  const existing = hanziStore.getByChar(char);
  if (existing && existing.aiWord && existing.aiSentence) {
    return res.json({
      word: existing.aiWord,
      wordPinyin: existing.aiWordPinyin || '',
      meaning: existing.aiMeaning || dictEntry.meaning,
      meaningPinyin: existing.aiMeaningPinyin || dictEntry.meaningPinyin,
      sentence: existing.aiSentence,
      sentencePinyin: existing.aiSentencePinyin || '',
    });
  }

  hanziStore.updateAiContent(
    char,
    dictEntry.word,
    dictEntry.wordPinyin,
    dictEntry.sentence,
    dictEntry.sentencePinyin,
    dictEntry.meaning,
    dictEntry.meaningPinyin
  );

  return res.json(dictEntry);
});

// 3. Submit Dictation Result
app.post('/api/submit-result', (req, res) => {
  const { char, result, mode, mistakesInQuiz } = req.body;
  if (!char || !result) {
    return res.status(400).json({ error: 'char and result are required' });
  }

  try {
    const updatedItem = hanziStore.submitResult(
      char,
      result,
      mode || 'dictation',
      mistakesInQuiz || 0
    );
    const dailyData = hanziStore.getDailyTasks();

    res.json({
      success: true,
      item: updatedItem,
      stats: dailyData.stats,
    });
  } catch (error) {
    console.error('Error submitting result:', error);
    res.status(500).json({ error: 'Failed to submit result' });
  }
});

// 4. Get Dashboard Data
app.get('/api/dashboard', (req, res) => {
  try {
    const dashboard = hanziStore.getDashboard();
    res.json(dashboard);
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard' });
  }
});

// 5. Add Custom Character
app.post('/api/add-character', (req, res) => {
  const { char, pinyin, radical, strokeCount } = req.body;
  if (!char) {
    return res.status(400).json({ error: 'Character is required' });
  }

  try {
    const newItem = hanziStore.addCharacter({
      char,
      pinyin: pinyin || '',
      radical: radical || '常用',
      strokeCount: strokeCount || 0,
    });
    res.json({ success: true, item: newItem });
  } catch (error) {
    console.error('Error adding character:', error);
    res.status(500).json({ error: 'Failed to add character' });
  }
});

// 6. Update Character Status
app.post('/api/update-status', (req, res) => {
  const { char, status } = req.body;
  if (!char || !status) {
    return res.status(400).json({ error: 'char and status are required' });
  }

  try {
    hanziStore.setStatus(char, status);
    res.json({ success: true });
  } catch (error) {
    console.error('Error updating status:', error);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// 7. Reset Round for New Learning Cycle
app.post('/api/reset-round', (req, res) => {
  try {
    hanziStore.resetAllToNew();
    const dailyData = hanziStore.getDailyTasks();
    res.json(dailyData);
  } catch (error) {
    console.error('Error resetting round:', error);
    res.status(500).json({ error: 'Failed to reset round' });
  }
});

// 8. Online Handwriting Recognition Service Proxy (Google Input Tools IME Endpoint)
app.post('/api/recognize-handwriting', async (req, res) => {
  const { strokes, width = 300, height = 300 } = req.body;
  if (!strokes || !Array.isArray(strokes) || strokes.length === 0) {
    return res.status(400).json({ error: 'Strokes are required' });
  }

  try {
    const ink = strokes.map((stroke: { x: number; y: number }[]) => [
      stroke.map((p) => Math.round(p.x)),
      stroke.map((p) => Math.round(p.y)),
    ]);

    const googlePayload = {
      options: 'enable_homophone_dict',
      requests: [
        {
          writing_guide: {
            writing_area_width: width,
            writing_area_height: height,
          },
          ink: ink,
          language: 'zh',
        },
      ],
    };

    const response = await fetch(
      'https://www.google.com/inputtools/request?ime=handwriting&app=autokey&cs=1&oe=UTF-8',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(googlePayload),
      }
    );

    const data = await response.json();
    if (data[0] === 'SUCCESS' && data[1] && data[1][0] && data[1][0][1]) {
      const candidatesList: string[] = data[1][0][1];
      
      // 过滤与清洗手写识别候选集：剔除标点符号(如"爱。")、多字连想词(如"爱友")并去除重复字
      const uniqueCandidates: string[] = [];
      const seen = new Set<string>();

      for (const rawCandidate of candidatesList) {
        if (!rawCandidate) continue;
        // 提取候选词中的 CJK 规范汉字
        const cleanChars = rawCandidate.replace(/[^\u4e00-\u9fa5\u3400-\u4dbf\u20000-\u2a6df]/g, '');
        if (cleanChars.length > 0) {
          // 只取手写识别出的主要单字（首位汉字），忽略标点与多字联想词尾
          const primaryChar = cleanChars[0];
          if (!seen.has(primaryChar)) {
            seen.add(primaryChar);
            uniqueCandidates.push(primaryChar);
          }
        }
      }

      return res.json({ candidates: uniqueCandidates });
    }

    res.status(500).json({ error: 'Recognition failed' });
  } catch (error) {
    console.error('Handwriting recognition API error:', error);
    res.status(500).json({ error: 'Handwriting recognition server error' });
  }
});

// ---------------- VITE & SERVER BOOTSTRAP ----------------

async function startServer() {
  // 1. 初始化 SQLite 字典数据库并载入内存缓存
  await initDictionary();
  // 2. 初始化汉字学习状态库
  hanziStore.init();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
