import { pinyin } from 'pinyin-pro';
import path from 'path';
import { open } from 'sqlite';
import sqlite3 from 'sqlite3';

export interface DictEntry {
  word: string;
  wordPinyin: string;
  meaning: string; // 字义/字意解释
  meaningPinyin: string;
  sentence: string; // 典范造句与例句
  sentencePinyin: string;
}

// 权威开源汉字词典库 (包含常用基础汉字词组、字义解释与儿童典范造句)
export const OPEN_SOURCE_DICTIONARY: Record<string, Omit<DictEntry, 'wordPinyin' | 'meaningPinyin' | 'sentencePinyin'> & { wordPinyin?: string; meaningPinyin?: string; sentencePinyin?: string }> = {
  汉: {
    word: '汉字',
    meaning: '指汉族或汉语文字，也是中华文化的象征符号。',
    sentence: '我们每天都在认真书写规范的汉字。',
  },
  语: {
    word: '语言',
    meaning: '人类最重要的交际和思维表达工具。',
    sentence: '学会丰富的语言能带我们领略广阔的世界。',
  },
  字: {
    word: '生字',
    meaning: '记录语言的文字符号，或指尚未学过的字。',
    sentence: '今天我在故事书里认识了三个生字。',
  },
  词: {
    word: '词语',
    meaning: '由单字组合而成、能够独立运用的语言单位。',
    sentence: '积累优美的词语能让作文写得更生动。',
  },
  文: {
    word: '文化',
    meaning: '指文章、文字，或人类创造的精神与物质财富。',
    sentence: '我们要传承和弘扬中华优秀传统文化。',
  },
  书: {
    word: '书籍',
    meaning: '装订成册的书本，知识的载体。',
    sentence: '书籍是陪伴我们快乐成长的知心朋友。',
  },
  笔: {
    word: '铅笔',
    meaning: '供书写、绘画和记录的文具工具。',
    sentence: '我用小铅笔在草稿本上演算数学题。',
  },
  墨: {
    word: '水墨',
    meaning: '中国传统书法与绘画专用的黑色颜料。',
    sentence: '这幅水墨画展现了秀丽的江南水乡景象。',
  },
  纸: {
    word: '纸张',
    meaning: '用植物纤维制成供书写、印刷的物品。',
    sentence: '大家要养成节约纸张的好习惯。',
  },
  砚: {
    word: '砚台',
    meaning: '中国传统文房四宝之一，研磨墨汁的器具。',
    sentence: '爷爷的书桌上放着一方古色古香的砚台。',
  },
  琴: {
    word: '钢琴',
    meaning: '乐器统称，如钢琴、古琴等西洋与传统乐器。',
    sentence: '优美清脆的钢琴声从音乐教室飘出来。',
  },
  棋: {
    word: '围棋',
    meaning: '各种棋类游艺竞技，如围棋、象棋。',
    sentence: '我和爸爸经常在周末一起下围棋。',
  },
  画: {
    word: '图画',
    meaning: '用线条、色彩描绘出的艺术形象。',
    sentence: '美术课上我们用彩笔画出美丽的图画。',
  },
  乐: {
    word: '快乐',
    meaning: '欢喜、愉悦的心情，也指音乐。',
    sentence: '祝愿所有小朋友都能拥有快乐的童年。',
  },
  歌: {
    word: '歌曲',
    meaning: '配有音乐旋律并可以吟唱的诗歌或文本。',
    sentence: '校园广播里放着欢快动听的歌曲。',
  },
  唱: {
    word: '歌唱',
    meaning: '发出悦耳旋律声音的表达方式。',
    sentence: '小鸟在繁茂的树枝上欢快地歌唱。',
  },
  动: {
    word: '运动',
    meaning: '物体位置变化，或指体育健身锻炼。',
    sentence: '积极参加体育运动能让我们强身健体。',
  },
  静: {
    word: '安静',
    meaning: '没有嘈杂声音，平静而平稳。',
    sentence: '同学们在阅览室里安静地看书。',
  },
  新: {
    word: '新鲜',
    meaning: '刚出现的、没有陈旧变质的。',
    sentence: '雨后的森林里空气格外新鲜。',
  },
  老: {
    word: '老师',
    meaning: '年长、富有经验，或尊称传授知识的人。',
    sentence: '老师微笑着为我们解答疑惑。',
  },
  华: {
    word: '中华',
    meaning: '华丽光彩，或代表中国、中华民族。',
    sentence: '作为中华儿女，我们感到无比自豪。',
  },
  国: {
    word: '国家',
    meaning: '拥有主权、领土和人民的政治共同体。',
    sentence: '我们要热爱自己的国家，努力学习知识。',
  },
  民: {
    word: '人民',
    meaning: '指社会广大群众和百姓。',
    sentence: '勤劳的人民用汗水建设美丽的家园。',
  },
  智: {
    word: '智慧',
    meaning: '聪慧敏捷、善于思考和解决问题的能力。',
    sentence: '书本汇聚了人类无尽的智慧与经验。',
  },
  慧: {
    word: '聪慧',
    meaning: '聪明灵敏、理解力强。',
    sentence: '聪慧的妹妹很快就解开了这道难题。',
  },
  勇: {
    word: '勇敢',
    meaning: '面对困难与挑战毫不退缩的魄力。',
    sentence: '面对未知我们要做一个勇敢的探索者。',
  },
  敢: {
    word: '敢于',
    meaning: '有胆量、有勇气去实施或尝试。',
    sentence: '我们要敢于表达自己的独特观点。',
  },
  礼: {
    word: '礼貌',
    meaning: '尊崇他人、符合社会规范的行为举止。',
    sentence: '遇到长辈主动问好是有礼貌的表现。',
  },
  貌: {
    word: '面貌',
    meaning: '容貌外表，或指事物的气象特征。',
    sentence: '新农村展现出了焕然一新的精神面貌。',
  },
  诚: {
    word: '诚信',
    meaning: '真心实意、守信用、讲真话。',
    sentence: '诚信是立身处世最重要的品质。',
  },
  信: {
    word: '信任',
    meaning: '相信、诚实守信，或指书信。',
    sentence: '同学之间的互相信任让友谊更深厚。',
  },
  理: {
    word: '理解',
    meaning: '事物的规律、道理，或领会含义。',
    sentence: '善于换位思考有助于我们互相理解。',
  },
  解: {
    word: '解答',
    meaning: '剖析、消除疑问并给出说明。',
    sentence: '老师一步步讲解并解答了试题。',
  },
  思: {
    word: '思考',
    meaning: '动脑筋想问题、探求事理。',
    sentence: '独立思考是培养创新思维的关键。',
  },
  考: {
    word: '考虑',
    meaning: '仔细斟酌、检查或测试。',
    sentence: '在做出决定前需要周全地考虑细节。',
  },
  知: {
    word: '知识',
    meaning: '了解、知道，指学问与规律。',
    sentence: '我们在学校里不断汲取新的知识。',
  },
  识: {
    word: '认识',
    meaning: '能识别、理解并结交。',
    sentence: '今天我在科学课上认识了许多植物。',
  },
  明: {
    word: '光明',
    meaning: '明亮、清楚，或指明日与光亮。',
    sentence: '明亮的台灯照亮了我的书桌。',
  },
  亮: {
    word: '明亮',
    meaning: '发光显眼、光线充足。',
    sentence: '夜空中眨着眼的星星格外明亮。',
  },
  健: {
    word: '健康',
    meaning: '强健强壮、生理与心理状态良好。',
    sentence: '保持适量运动有助于身体健康。',
  },
  康: {
    word: '安康',
    meaning: '安宁、平稳、身体健康。',
    sentence: '祝愿亲朋好友平平安安、身体安康。',
  },
  平: {
    word: '平安',
    meaning: '平坦安定、没有波折或危险。',
    sentence: '看到大家平平安安归来，心里真踏实。',
  },
  安: {
    word: '安全',
    meaning: '没有危险、不受威胁。',
    sentence: '过马路时要遵守规则，时刻注意安全。',
  },
  美: {
    word: '美丽',
    meaning: '好看、令人愉快、高尚美好的。',
    sentence: '公园里的孔雀展开了美丽的羽毛。',
  },
  丽: {
    word: '秀丽',
    meaning: '清秀美丽、风景宜人。',
    sentence: '桂林拥有山清水秀的秀丽风光。',
  },
  善: {
    word: '善良',
    meaning: '心地纯洁、好意对待社会与他人。',
    sentence: '乐于助人是善良品质的生动体现。',
  },
  良: {
    word: '优良',
    meaning: '优秀良好、品质过硬。',
    sentence: '我们要发扬优良作风和品德。',
  },
  真: {
    word: '真实',
    meaning: '符合客观实际、不虚假。',
    sentence: '做人要讲真话，展示真实的面貌。',
  },
  实: {
    word: '踏实',
    meaning: '充实、具体、不浮夸。',
    sentence: '只有脚踏实地，才能取得扎实的进步。',
  },
  爱: {
    word: '爱心',
    meaning: '对人或事物深挚地喜爱与关怀的情感。',
    sentence: '我们要关心他人，献出一份爱心。',
  },
  心: {
    word: '开心',
    meaning: '指思想、感情的主体，也指心脏器官。',
    sentence: '今天和大家一起玩耍真的很开心。',
  },
  好: {
    word: '友好',
    meaning: '使人满意、优点多、令人舒适的，与“坏”相对。',
    sentence: '小伙伴们对我非常友好。',
  },
  友: {
    word: '朋友',
    meaning: '彼此有交情、互相尊重关爱的人。',
    sentence: '我和小明是一对无话不谈的好朋友。',
  },
  家: {
    word: '家庭',
    meaning: '指共同生活的亲人及居住的场所。',
    sentence: '我们拥有一个温馨幸福的家庭。',
  },
  学: {
    word: '学习',
    meaning: '通过阅读、听讲或实践获取知识与技能。',
    sentence: '同学们在学校里勤奋努力地学习。',
  },
  校: {
    word: '学校',
    meaning: '进行教学和专门培养人才的地方。',
    sentence: '美丽干净的学校里充满了欢声笑语。',
  },
  猫: {
    word: '小猫',
    meaning: '一种面部像虎、会捕鼠的可爱宠物。',
    sentence: '小猫趴在阳光下温顺地伸懒腰。',
  },
  狗: {
    word: '小狗',
    meaning: '人类最早驯化、忠诚看家护院的家畜。',
    sentence: '小狗摇着尾巴向我跑过来。',
  },
  飞: {
    word: '飞翔',
    meaning: '鸟类或物体靠力量在空中悬浮移动。',
    sentence: '雄鹰在蔚蓝的天空中自由飞翔。',
  },
  听: {
    word: '听讲',
    meaning: '用耳朵接受并理解声音信息。',
    sentence: '大家在课堂上专心致志地听讲。',
  },
  看: {
    word: '看见',
    meaning: '用眼睛察看或感知四周事物。',
    sentence: '我在公园里看见了五彩缤纷的彩虹。',
  },
  读: {
    word: '读书',
    meaning: '依照文字念出声音或阅读书籍。',
    sentence: '每天晚上我都会认真地读书看报。',
  },
  笑: {
    word: '笑容',
    meaning: '因欢喜而在脸上露出快乐的神情。',
    sentence: '老师脸上总是挂着亲切的笑容。',
  },
  跑: {
    word: '跑步',
    meaning: '双脚交替迅速向前移动。',
    sentence: '坚持跑步可以让我们身体更健康。',
  },
  师: {
    word: '老师',
    meaning: '传授知识、解答疑问的尊称。',
    sentence: '老师耐心解答我们的每一个问题。',
  },
  春: {
    word: '春天',
    meaning: '一年的第一季，万物复苏的季节。',
    sentence: '春天到了，大地万物复苏。',
  },
  夏: {
    word: '夏天',
    meaning: '一年中的第二季，天气炎热生机勃勃。',
    sentence: '夏天的夜晚可以听到欢快的蛙鸣。',
  },
  秋: {
    word: '秋天',
    meaning: '一年中的第三季，庄稼成熟收获的季节。',
    sentence: '金黄的秋天是收获的季节。',
  },
  冬: {
    word: '冬天',
    meaning: '一年中的第四季，气候寒冷雪花飞舞。',
    sentence: '冬天漫天飞舞着洁白的雪花。',
  },
  人: {
    word: '人口',
    meaning: '指能制造和使用工具的高级智慧生物。',
    sentence: '我们家有四口人。',
  },
  日: {
    word: '日光',
    meaning: '指太阳，也指白天或一昼夜的时间。',
    sentence: '温暖的日光照在绿色的草地上。',
  },
  月: {
    word: '月亮',
    meaning: '指月球、月亮，也指按月计数的单位。',
    sentence: '弯弯的月亮挂在宁静的夜空中。',
  },
  水: {
    word: '水滴',
    meaning: '无色无味的透明液体，生命之源。',
    sentence: '清澈的水滴落在翠绿的荷叶上。',
  },
  火: {
    word: '火苗',
    meaning: '物体燃烧时发出的光和火焰。',
    sentence: '篝火跳动着红色的火苗。',
  },
  山: {
    word: '大山',
    meaning: '高耸突出的自然陆地地形。',
    sentence: '远处有一座高高的大山。',
  },
  木: {
    word: '木头',
    meaning: '树木的总称，也指木材。',
    sentence: '地上的木头可以用来做小桌子。',
  },
  天: {
    word: '蓝天',
    meaning: '日月星辰所在的大气层空间。',
    sentence: '小鸟在蓝天中自由自在地飞翔。',
  },
  花: {
    word: '鲜花',
    meaning: '植物的繁殖器官，色彩鲜艳伴有香气。',
    sentence: '花园里开满了五颜六色的鲜花。',
  },
  鸟: {
    word: '小鸟',
    meaning: '全身覆盖羽毛、大多数善于飞行的动物。',
    sentence: '树枝上有几只可爱的小鸟在唱歌。',
  },
  马: {
    word: '小马',
    meaning: '颈上有鬃毛、善于奔跑的哺乳动物。',
    sentence: '小马在广阔的草原上欢快地奔跑。',
  },
  羊: {
    word: '小羊',
    meaning: '角弯曲、毛可制织物的温顺草食动物。',
    sentence: '可爱的小羊在山上吃着青草。',
  },
  口: {
    word: '口袋',
    meaning: '人或动物进食、发声的器官，即嘴巴。',
    sentence: '小朋友把小红花装进口袋里。',
  },
  耳: {
    word: '耳朵',
    meaning: '听觉器官，主要负责感知声音。',
    sentence: '我们要用耳朵认真听老师讲课。',
  },
  目: {
    word: '目光',
    meaning: '视觉器官，即眼睛。',
    sentence: '老师的目光温和而慈祥。',
  },
  手: {
    word: '小手',
    meaning: '人上肢前端拿东西和劳作的部分。',
    sentence: '我们有一双勤劳的小手。',
  },
  足: {
    word: '足球',
    meaning: '脚，人体支撑和行走的器官。',
    sentence: '小朋友们在操场上踢足球。',
  },
  云: {
    word: '白云',
    meaning: '空中水蒸气凝结形成的小水滴悬浮群。',
    sentence: '蓝天上飘着朵朵白云。',
  },
  雨: {
    word: '雨滴',
    meaning: '大气中的水蒸气遇冷凝结落下的水滴。',
    sentence: '雨滴打在窗户上沙沙作响。',
  },
  风: {
    word: '春风',
    meaning: '空气受热不均流动而形成的自然现象。',
    sentence: '春风吹绿了大地。',
  },
  土: {
    word: '土地',
    meaning: '泥土与土壤，地面上适合植物生长的物质。',
    sentence: '农民伯伯在土地上播种庄稼。',
  },
  石: {
    word: '石头',
    meaning: '由矿物集合而成的坚硬物质。',
    sentence: '小河边有许多光滑的石头。',
  },
  田: {
    word: '田野',
    meaning: '种植农作物和庄稼的耕地。',
    sentence: '金黄的稻谷铺满了田野。',
  },
  禾: {
    word: '禾苗',
    meaning: '谷类农作物的总称。',
    sentence: '田里的禾苗长得绿油油的。',
  },
  竹: {
    word: '竹林',
    meaning: '茎部中空有节、质地坚硬的常绿植物。',
    sentence: '大熊猫最喜欢吃新鲜的竹子。',
  },
  子: {
    word: '孩子',
    meaning: '指儿童、后代，古代也指尊称。',
    sentence: '可爱的孩子在草地上快乐地玩耍。',
  },
  女: {
    word: '女儿',
    meaning: '女性，女子，与“男”相对。',
    sentence: '妈妈温柔地抱着她的女儿。',
  },
  大: {
    word: '大家',
    meaning: '指规模、体积或程度高，与“小”相对。',
    sentence: '大家在一起开心地做游戏。',
  },
  小: {
    word: '小巧',
    meaning: '指体积、数量或力量微弱，与“大”相对。',
    sentence: '小猫咪长得非常小巧可爱。',
  },
  多: {
    word: '多彩',
    meaning: '数量大，丰富，超出常态。',
    sentence: '生活就像彩虹一样多彩。',
  },
  少: {
    word: '少年',
    meaning: '数量小，不多，或指年纪年轻。',
    sentence: '勤奋的少年在图书馆认真读书。',
  },
  上: {
    word: '上学',
    meaning: '位置在高处，或向上移动。',
    sentence: '清晨，小朋友们高高兴兴去上学。',
  },
  下: {
    word: '下雨',
    meaning: '位置在低处，或向下移动。',
    sentence: '外面的天空下起了淅淅沥沥的小雨。',
  },
  中: {
    word: '中华',
    meaning: '中心、中间，或代表中国。',
    sentence: '我们热爱伟大的中华大地。',
  },
  东: {
    word: '东方',
    meaning: '太阳升起的方向，方位之一。',
    sentence: '太阳从东方缓缓升起。',
  },
  西: {
    word: '西瓜',
    meaning: '太阳落下的方向，方位之一。',
    sentence: '夏天的西瓜甜美多汁。',
  },
  南: {
    word: '南方',
    meaning: '与“北”相对的方向，方位之一。',
    sentence: '大雁在秋天飞往温暖的南方。',
  },
  北: {
    word: '北京',
    meaning: '与“南”相对的方向，方位之一。',
    sentence: '北京是一座历史悠久的古城。',
  },
  左: {
    word: '左边',
    meaning: '面向南时面向东的一边，与“右”相对。',
    sentence: '上下楼梯请靠左边行走。',
  },
  右: {
    word: '右边',
    meaning: '面向南时面向西的一边，与“左”相对。',
    sentence: '过马路时要记得看右边。',
  },
  门: {
    word: '大门',
    meaning: '房屋或建筑的出入口开关防护装置。',
    sentence: '学校的大门早早地打开了。',
  },
  十: {
    word: '十分',
    meaning: '数目字，九加一，代表完整圆满。',
    sentence: '今天我在考试中拿到了十分优秀的成绩。',
  },
  百: {
    word: '百花',
    meaning: '数目字，十个十，形容数量繁多。',
    sentence: '春天到了，公园里百花齐放。',
  },
  千: {
    word: '千里',
    meaning: '数目字，十个百，表示极多数量或距离。',
    sentence: '雄鹰可以飞越千里远方。',
  },
  何: {
    word: '何时',
    meaning: '疑问代词，表示什么、哪里或为何。',
    sentence: '你打算何时和大家一起去游乐园？',
  },
  河: {
    word: '河水',
    meaning: '天然流动的大水流，如河流。',
    sentence: '清澈的河水缓缓向东流去。',
  },
  和: {
    word: '和平',
    meaning: '指和平、和睦，或表示联合并列。',
    sentence: '小白鸽是和平与友谊的象征。',
  },
  你: {
    word: '你好',
    meaning: '称对方，第二人称代词。',
    sentence: '你好，很高兴和你成为好朋友。',
  },
  我: {
    word: '我们',
    meaning: '称自己，第一人称代词。',
    sentence: '我们都是爱学习的好孩子。',
  },
  他: {
    word: '他们',
    meaning: '称第三人，第三人称代词。',
    sentence: '他们正在操场上快乐地踢球。',
  },
  张: {
    word: '张开',
    meaning: '展开、拉开，也用作姓氏或量词。',
    sentence: '小鸟张开翅膀飞向天空。',
  },
  章: {
    word: '文章',
    meaning: '文章、篇章，也指印章或规章。',
    sentence: '这篇童话故事写得真精彩。',
  },
  树: {
    word: '树木',
    meaning: '木本植物的总称。',
    sentence: '路旁的大树给人们带来了凉爽的树荫。',
  },
};

// SQLite 内存缓存，保存已加载的汉字字词解释和造句
const dbCache = new Map<string, {
  word: string;
  meaning: string;
  sentence: string;
}>();

/**
 * 清洗释义文本，处理括号嵌套或括号包裹的字形分析前缀
 */
function cleanMeaning(content: string): string {
  if (!content) return '';
  
  const startChar = content[0];
  if (startChar === '(' || startChar === '（') {
    const closeChar = startChar === '(' ? ')' : '）';
    let balance = 1;
    let i = 1;
    
    // 遍历括号匹配，支持嵌套括号
    while (i < content.length && balance > 0) {
      const char = content[i];
      if (char === startChar) {
        balance++;
      } else if (char === closeChar) {
        balance--;
      }
      i++;
    }
    
    // 如果整体被括号包裹
    if (balance === 0) {
      if (i >= content.length - 2) {
        let inner = content.substring(1, i - 1).trim();
        if (inner) return inner + '。';
      } else {
        // 括号只是前缀
        let remaining = content.substring(i).trim();
        if (remaining.startsWith('。')) {
          remaining = remaining.substring(1).trim();
        }
        if (remaining) return remaining;
      }
    }
  }
  return content;
}

/**
 * 从 SQLite 数据库读取所有的字词详细解释并缓存在内存中
 */
export async function initDictionary() {
  try {
    const dbPath = path.resolve(process.cwd(), 'server/dictionary.db');
    console.log(`正在从 SQLite 加载字词库数据: ${dbPath}`);
    
    const db = await open({
      filename: dbPath,
      driver: sqlite3.Database
    });

    const rows = await db.all('SELECT char, raw_json FROM common_chars');
    await db.close();

    for (const row of rows) {
      try {
        const pronunciations = JSON.parse(row.raw_json);
        if (!pronunciations || pronunciations.length === 0) continue;
        
        const firstPron = pronunciations[0];
        const explanations = firstPron.explanations;
        if (!explanations || explanations.length === 0) continue;
        
        const firstExp = explanations[0];
        
        // 1. 提取字义并清洗（剔除开头形如 "(象形...)" 或 "（会意...）" 的字形构造解析）
        const meaning = cleanMeaning(firstExp.content || '');

        // 2. 提取推荐词语和例句
        let word = '';
        let sentence = '';
        
        // 遍历所有解释以找到第一个可用的推荐词语及对应例句
        for (const exp of explanations) {
          if (exp.words && exp.words.length > 0) {
            const firstWordObj = exp.words[0];
            word = firstWordObj.word;
            if (firstWordObj.example) {
              sentence = firstWordObj.example;
            }
            break;
          }
        }
        
        if (!word) {
          word = `${row.char}字`;
        }

        // 3. 提取例句 / 文献出处（若未在词组中找到例句）
        if (!sentence) {
          if (firstExp.detail && firstExp.detail.length > 0) {
            const detail = firstExp.detail[0];
            sentence = detail.book ? `“${detail.text}” —— ${detail.book}` : detail.text;
          } else {
            // 尝试从其他解释中寻找文献出处作为例句
            for (const exp of explanations) {
              if (exp.detail && exp.detail.length > 0) {
                const detail = exp.detail[0];
                sentence = detail.book ? `“${detail.text}” —— ${detail.book}` : detail.text;
                break;
              }
            }
          }
        }
        
        if (!sentence) {
          sentence = `我们在日常学习和表达中常用到汉字「${row.char}」。`;
        }

        dbCache.set(row.char, { word, meaning, sentence });
      } catch (err) {
        // 忽略单条损坏记录
      }
    }
    console.log(`成功从数据库加载 ${dbCache.size} 个常用字详细解释。`);
  } catch (error) {
    console.error('加载 SQLite 词典数据库失败，将降级完全使用硬编码词库:', error);
  }
}

/**
 * 从开源字典库检索字词解析，若未收录则生成精准拼音、字义解释与字典造句
 */
export function getDictionaryEntry(char: string): DictEntry {
  // 1. 优先从 SQLite 内存缓存中获取，以获得真实、规范的释义
  const dbItem = dbCache.get(char);
  if (dbItem) {
    return {
      word: dbItem.word,
      wordPinyin: pinyin(dbItem.word, { toneType: 'symbol' }),
      meaning: dbItem.meaning,
      meaningPinyin: pinyin(dbItem.meaning, { toneType: 'symbol' }),
      sentence: dbItem.sentence,
      sentencePinyin: pinyin(dbItem.sentence, { toneType: 'symbol' }),
    };
  }

  // 2. 备选方案：从原始硬编码字典数据中获取
  const item = OPEN_SOURCE_DICTIONARY[char];
  if (item) {
    const wordPinyin = item.wordPinyin || pinyin(item.word, { toneType: 'symbol' });
    const meaningPinyin = item.meaningPinyin || pinyin(item.meaning, { toneType: 'symbol' });
    const sentencePinyin = item.sentencePinyin || pinyin(item.sentence, { toneType: 'symbol' });
    return {
      word: item.word,
      wordPinyin,
      meaning: item.meaning,
      meaningPinyin,
      sentence: item.sentence,
      sentencePinyin,
    };
  }

  // 3. 兜底方案：针对没有收录的生字，寻找包含它的词组
  let foundWord = '';
  let foundMeaning = '';
  let foundSentence = '';

  for (const [dictChar, dictEntry] of Object.entries(OPEN_SOURCE_DICTIONARY)) {
    if (dictEntry.word && dictEntry.word.includes(char)) {
      foundWord = dictEntry.word;
      foundMeaning = dictEntry.meaning;
      foundSentence = dictEntry.sentence;
      break;
    }
  }

  const word = foundWord || `${char}字`;
  const meaning = foundMeaning || `指「${char}」的基本汉字字义，常见于规范汉语词组与日常表达。`;
  const sentence = foundSentence || `我们在日常学习和表达中常用到汉字「${char}」。`;

  return {
    word,
    wordPinyin: pinyin(word, { toneType: 'symbol' }),
    meaning,
    meaningPinyin: pinyin(meaning, { toneType: 'symbol' }),
    sentence,
    sentencePinyin: pinyin(sentence, { toneType: 'symbol' }),
  };
}
