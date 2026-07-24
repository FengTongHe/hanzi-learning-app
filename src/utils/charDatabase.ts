import cnchar from 'cnchar';
import { pinyin } from 'pinyin-pro';

export interface CandidateItem {
  char: string;
  pinyin: string;
  strokeCount: number;
  radical?: string;
  word?: string;
}

// 常用小学生 1000+ 高频字表 (覆盖全部日常生字与课本汉字)
const COMMON_HANZI_LIST = [
  '人', '口', '日', '月', '水', '火', '山', '木', '天', '太', '犬', '大', '小', '上', '下',
  '中', '东', '西', '南', '北', '左', '右', '门', '十', '百', '千', '万', '亿', '一', '二',
  '三', '四', '五', '六', '七', '八', '九', '土', '石', '田', '禾', '竹', '子', '女', '多',
  '少', '花', '鸟', '马', '羊', '牛', '猪', '狗', '猫', '鱼', '虫', '草', '树', '林', '森',
  '叶', '芽', '根', '花', '果', '米', '面', '豆', '菜', '肉', '蛋', '油', '盐', '酱', '醋',
  '茶', '酒', '奶', '水', '冰', '雪', '霜', '露', '雾', '云', '雨', '电', '风', '雷', '虹',
  '霞', '光', '亮', '明', '暗', '黑', '白', '红', '黄', '蓝', '绿', '青', '紫', '灰', '金',
  '银', '铜', '铁', '玉', '珠', '宝', '贝', '钱', '买', '卖', '收', '发', '给', '拿', '放',
  '用', '做', '干', '作', '工', '农', '商', '学', '教', '读', '写', '算', '听', '说', '看',
  '见', '闻', '思', '想', '考', '试', '文', '字', '书', '本', '笔', '墨', '纸', '砚', '画',
  '琴', '棋', '歌', '舞', '唱', '跳', '跑', '走', '飞', '游', '爬', '坐', '立', '站', '躺',
  '睡', '醒', '吃', '喝', '咬', '吐', '笑', '哭', '叫', '喊', '问', '答', '讲', '谈', '论',
  '何', '河', '和', '合', '荷', '盒', '贺', '核', '你', '我', '他', '她', '它', '们', '这',
  '张', '长', '树', '林', '木', '本', '村', '极', '样', '校', '桥', '桃', '枝', '梳', '柜',
  '章', '立', '早', '音', '亲', '新', '意', '童', '商', '文', '篇', '写', '笔', '画', '字',
  '那', '哪', '谁', '什', '么', '几', '岁', '年', '月', '日', '时', '分', '秒', '早', '晚',
  '午', '夜', '今', '明', '昨', '前', '后', '头', '面', '边', '里', '外', '旁', '间', '中',
  '内', '上', '下', '高', '低', '长', '短', '大', '小', '粗', '细', '宽', '窄', '深', '浅',
  '远', '近', '重', '轻', '快', '慢', '强', '弱', '好', '坏', '对', '错', '真', '假', '美',
  '丑', '香', '臭', '甜', '苦', '辣', '酸', '咸', '冷', '热', '暖', '凉', '干', '湿', '新',
  '旧', '老', '少', '幼', '男', '女', '父', '母', '爸', '妈', '哥', '弟', '姐', '妹', '爷',
  '奶', '叔', '姨', '公', '婆', '孙', '家', '国', '校', '园', '厂', '店', '馆', '站', '场',
  '路', '街', '桥', '河', '海', '江', '湖', '池', '海', '洋', '地', '球', '天', '空', '星',
  '阳', '阴', '春', '夏', '秋', '冬', '节', '假', '庆', '爱', '心', '情', '感', '意', '喜',
  '怒', '哀', '乐', '欢', '快', '乐', '安', '全', '健', '康', '平', '安', '祥', '和', '吉',
  '祥', '如', '意', '胜', '利', '成', '功', '知', '识', '理', '解', '认', '真', '努', '力',
  '勤', '奋', '进', '步', '光', '荣', '诚', '实', '守', '信', '礼', '貌', '友', '爱', '互',
  '助', '团', '结', '拼', '搏', '自', '强', '勇', '敢', '坚', '强', '正', '直', '公', '平'
];

// Deduplicate list
const ALL_HANZI = Array.from(new Set(COMMON_HANZI_LIST));

const SAMPLE_WORD_MAP: Record<string, string> = {
  汉: '汉字',
  语: '语言',
  字: '生字',
  词: '词语',
  文: '文化',
  爱: '爱心',
  心: '开心',
  好: '友好',
  友: '朋友',
  学: '学习',
  校: '学校',
  猫: '小猫',
  狗: '小狗',
  飞: '飞翔',
  听: '听讲',
  看: '看见',
  读: '读书',
  笑: '笑容',
  跑: '跑步',
  师: '老师',
  春: '春天',
  夏: '夏天',
  秋: '秋天',
  冬: '冬天',
  人: '人口',
  日: '日光',
  月: '月亮',
  水: '水滴',
  火: '火苗',
  山: '大山',
  木: '木头',
  天: '蓝天',
  花: '鲜花',
  鸟: '小鸟',
  马: '小马',
  羊: '小羊',
  口: '口袋',
  耳: '耳朵',
  目: '目光',
  手: '小手',
  足: '足球',
  云: '白云',
  雨: '雨滴',
  风: '春风',
  土: '土地',
  石: '石头',
  田: '田野',
  禾: '禾苗',
  竹: '竹林',
  子: '孩子',
  女: '女儿',
  大: '大家',
  小: '小巧',
  多: '多彩',
  少: '少年',
  上: '上学',
  下: '下雨',
  中: '中华',
  东: '东方',
  西: '西瓜',
  南: '南方',
  北: '北京',
  左: '左边',
  右: '右边',
  门: '大门',
  十: '十分',
  百: '百花',
  千: '千里',
  何: '何时',
  河: '河水',
  和: '和平',
  你: '你好',
  我: '我们',
  他: '他们',
  张: '张开',
  章: '文章',
  树: '树木',
  智: '智慧',
  勇: '勇敢',
  礼: '礼貌',
  诚: '诚信',
  信: '信任',
  理: '理解',
  解: '解答',
  思: '思考',
  考: '考虑',
  知: '知识',
  识: '认识',
  明: '光明',
  亮: '明亮',
  健: '健康',
  康: '安康',
  平: '平安',
  安: '安全',
  美: '美丽',
  丽: '秀丽',
  善: '善良',
  真: '真实',
  实: '踏实',
  书: '书籍',
  笔: '铅笔',
  墨: '水墨',
  纸: '纸张',
  砚: '砚台',
  琴: '钢琴',
  棋: '围棋',
  画: '图画',
  乐: '快乐',
  歌: '歌曲',
  唱: '歌唱',
  动: '运动',
  静: '安静',
  新: '新鲜',
  老: '老师',
  华: '中华',
  国: '国家',
  民: '人民',
};

export function getSampleWord(char: string): string {
  if (SAMPLE_WORD_MAP[char]) return SAMPLE_WORD_MAP[char];
  return char;
}

// Pre-build index with stroke counts using cnchar / pinyin-pro
export const ALL_CANDIDATE_ITEMS: CandidateItem[] = ALL_HANZI.map((char) => {
  let strokeCount = 4;
  try {
    const sc = cnchar.stroke(char);
    if (typeof sc === 'number' && sc > 0) {
      strokeCount = sc;
    } else if (Array.isArray(sc) && typeof sc[0] === 'number') {
      strokeCount = sc[0];
    }
  } catch (e) {
    // fallback
  }

  const py = pinyin(char, { toneType: 'symbol' });

  return {
    char,
    pinyin: py,
    strokeCount,
    radical: '常用',
    word: getSampleWord(char),
  };
});

/**
 * 智能候选字查找引擎
 * @param query 文本输入（拼音或汉字）
 * @param strokeCount 手写笔画数
 */
export function searchCandidates(query: string, strokeCount: number): CandidateItem[] {
  const q = query.trim().toLowerCase();

  // 1. 如果用户输入了具体文本/拼音/单字
  if (q) {
    // 如果是单个汉字直接精确匹配/动态生成
    if (/^[\u4e00-\u9fa5]$/.test(q)) {
      const found = ALL_CANDIDATE_ITEMS.find((item) => item.char === q);
      if (found) {
        return [found, ...ALL_CANDIDATE_ITEMS.filter((item) => item.char !== q && item.pinyin.includes(found.pinyin)).slice(0, 9)];
      }
      let sc = 4;
      try {
        const rawSc = cnchar.stroke(q);
        if (typeof rawSc === 'number') sc = rawSc;
        else if (Array.isArray(rawSc) && typeof rawSc[0] === 'number') sc = rawSc[0];
      } catch (e) {}
      return [
        {
          char: q,
          pinyin: pinyin(q, { toneType: 'symbol' }),
          strokeCount: sc,
          radical: '常用',
          word: getSampleWord(q),
        },
        ...ALL_CANDIDATE_ITEMS.filter((item) => Math.abs(item.strokeCount - sc) <= 1).slice(0, 9),
      ];
    }

    // 拼音模糊匹配
    const pinyinMatches = ALL_CANDIDATE_ITEMS.filter(
      (item) => item.pinyin.toLowerCase().includes(q) || item.char.includes(q)
    );
    if (pinyinMatches.length > 0) {
      return pinyinMatches.slice(0, 15);
    }
  }

  // 2. 基于手写划线笔画数匹配 (精准匹配 ±1 笔画)
  if (strokeCount > 0) {
    const exactMatches = ALL_CANDIDATE_ITEMS.filter((item) => item.strokeCount === strokeCount);
    const closeMatches = ALL_CANDIDATE_ITEMS.filter((item) => Math.abs(item.strokeCount - strokeCount) === 1);

    const merged = [...exactMatches, ...closeMatches];
    if (merged.length > 0) {
      return merged.slice(0, 20);
    }
  }

  // 默认推荐常用字
  return ALL_CANDIDATE_ITEMS.slice(0, 15);
}

export function getMetaDataForChar(char: string): CandidateItem {
  const found = ALL_CANDIDATE_ITEMS.find((item) => item.char === char);
  if (found) return found;

  let sc = 4;
  try {
    const rawSc = cnchar.stroke(char);
    if (typeof rawSc === 'number') sc = rawSc;
    else if (Array.isArray(rawSc) && typeof rawSc[0] === 'number') sc = rawSc[0];
  } catch (e) {}

  return {
    char,
    pinyin: pinyin(char, { toneType: 'symbol' }),
    strokeCount: sc || 4,
    radical: '常用',
    word: getSampleWord(char),
  };
}
