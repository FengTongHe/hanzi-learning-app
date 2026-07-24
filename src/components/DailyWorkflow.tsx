import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Volume2, Sparkles, ArrowRight, BookOpen, PenTool, Check, RotateCcw, AlertCircle, RefreshCw, CheckCircle2 } from 'lucide-react';
import { HanziItem } from '../types';
import { HanziBoard } from './HanziBoard';
import { speakChinese } from '../utils/speech';

interface DailyWorkflowProps {
  reviewQueue: HanziItem[];
  newQueue: HanziItem[];
  stats?: {
    total: number;
    memorized: number;
    unmemorized: number;
    new: number;
    todayReviewed: number;
  };
  onTaskCompleted: () => void;
}

export const DailyWorkflow: React.FC<DailyWorkflowProps> = ({
  reviewQueue,
  newQueue,
  stats,
  onTaskCompleted,
}) => {
  // Queue active type state: 'review' (旧字复习) or 'new' (新字解锁)
  const [activeQueue, setActiveQueue] = useState<'review' | 'new'>(
    reviewQueue.length > 0 ? 'review' : 'new'
  );
  const [roundQueue, setRoundQueue] = useState<HanziItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [currentMode, setCurrentMode] = useState<'learn' | 'dictation'>('learn');

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showEndLearningModal, setShowEndLearningModal] = useState(false);

  const targetCount = 10;
  const todayReviewed = stats?.todayReviewed || 0;
  const reachedTarget = todayReviewed >= targetCount;

  // Initialize or start a round with a fixed batch (up to 10 words for new words)
  const startRound = (type: 'review' | 'new', reqReview = reviewQueue, reqNew = newQueue) => {
    setActiveQueue(type);
    setCurrentIndex(0);
    setCurrentMode(type === 'review' ? 'dictation' : 'learn');
    if (type === 'review' && reqReview.length > 0) {
      setRoundQueue(reqReview);
    } else {
      setRoundQueue(reqNew.slice(0, 10));
    }
  };

  // Initial populate round queue when component mounts or data loads
  useEffect(() => {
    if (roundQueue.length === 0) {
      if (reviewQueue.length > 0) {
        startRound('review', reviewQueue, newQueue);
      } else if (newQueue.length > 0) {
        startRound('new', reviewQueue, newQueue);
      }
    }
  }, [reviewQueue, newQueue]);

  const isReviewPhase = activeQueue === 'review';
  const currentQueue = roundQueue;

  const handleStartNewLearning = async () => {
    setIsRefreshing(true);
    try {
      // If no new/review words remain, reset round so child can learn again
      if (newQueue.length === 0 && reviewQueue.length === 0) {
        await fetch('/api/reset-round', { method: 'POST' });
      }
      await onTaskCompleted();
    } catch (e) {
      console.error('Failed to sync task list:', e);
    } finally {
      setIsRefreshing(false);
    }

    startRound('new');
    speakChinese('开启新一轮解锁新字学习！');
  };

  const handleEndLearning = () => {
    confetti({
      particleCount: 100,
      spread: 80,
      origin: { y: 0.6 },
    });
    speakChinese('恭喜你！今天已经完成了10个汉字的学习目标！写得真棒，好好休息一下眼睛吧！');
    setShowEndLearningModal(true);
  };

  const [aiData, setAiData] = useState<{
    word?: string;
    wordPinyin?: string;
    meaning?: string;
    meaningPinyin?: string;
    sentence?: string;
    sentencePinyin?: string;
  }>({});
  const [loadingAi, setLoadingAi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dictationResult, setDictationResult] = useState<'none' | 'correct' | 'wrong'>('none');

  const currentItem = currentQueue[currentIndex];

  // Fetch AI generated child word, meaning & sentence on item change
  useEffect(() => {
    if (!currentItem) return;

    setAiData({
      word: currentItem.aiWord,
      wordPinyin: currentItem.aiWordPinyin,
      meaning: currentItem.aiMeaning,
      meaningPinyin: currentItem.aiMeaningPinyin,
      sentence: currentItem.aiSentence,
      sentencePinyin: currentItem.aiSentencePinyin,
    });
    setDictationResult('none');
    setSubmitting(false);

    // Auto load AI dictionary details if missing
    if (!currentItem.aiWord || !currentItem.aiSentence || !currentItem.aiMeaning) {
      fetchAiSentence(currentItem.char);
    }
  }, [currentIndex, currentItem?.char]);

  const spokenDictationKey = useRef<string>('');

  // Auto read aloud in dictation mode with character + compound word
  useEffect(() => {
    if (!currentItem) return;

    if (currentMode === 'dictation') {
      const word = aiData.word || currentItem.aiWord || '';
      const key = `${currentItem.char}-${currentMode}-${currentIndex}-${word}`;
      if (spokenDictationKey.current !== key) {
        spokenDictationKey.current = key;
        const speakStr = word
          ? `${currentItem.char}，词组：${word}`
          : `${currentItem.char}，${currentItem.pinyin}`;
        speakChinese(speakStr);
      }
    }
  }, [currentItem?.char, currentMode, currentIndex, aiData.word]);

  const fetchAiSentence = async (char: string) => {
    setLoadingAi(true);
    try {
      const res = await fetch('/api/generate-sentence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ char }),
      });
      const data = await res.json();
      setAiData(data);
      if (currentItem && currentItem.char === char) {
        currentItem.aiWord = data.word;
        currentItem.aiWordPinyin = data.wordPinyin;
        currentItem.aiMeaning = data.meaning;
        currentItem.aiMeaningPinyin = data.meaningPinyin;
        currentItem.aiSentence = data.sentence;
        currentItem.aiSentencePinyin = data.sentencePinyin;
      }
    } catch (e) {
      console.error('Failed to generate sentence:', e);
    } finally {
      setLoadingAi(false);
    }
  };

  // Play Speech synthesis audio
  const handlePlayAudio = (text?: string) => {
    if (!currentItem) return;
    const speakStr = text || currentItem.char;
    speakChinese(speakStr);
  };

  // Submit dictation result
  const handleSubmitResult = async (result: 'correct' | 'wrong', mistakesCount = 0) => {
    if (!currentItem || submitting || dictationResult !== 'none') return;
    setSubmitting(true);
    setDictationResult(result);

    if (result === 'correct') {
      // Trigger celebration confetti
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.7 },
      });
      if (currentMode === 'dictation') {
        speakChinese(`回答正确！听写通过，已标记为已记住！`, 1.0);
      } else {
        speakChinese(`新字临摹完成！已加入待复习字库。`, 1.0);
      }
    } else {
      if (currentMode === 'learn') {
        speakChinese(`没关系，多练几遍就能记住了。`, 1.0);
      } else {
        speakChinese(`加把劲，我们再复习一下。`, 1.0);
      }
    }

    try {
      await fetch('/api/submit-result', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          char: currentItem.char,
          result,
          mode: currentMode,
          mistakesInQuiz: mistakesCount,
        }),
      });
      if (onTaskCompleted) {
        onTaskCompleted();
      }
    } catch (e) {
      console.error('Failed to submit dictation result:', e);
    } finally {
      setSubmitting(false);
    }
  };

  // Switch between review queue and new queue manually or automatically
  const handleSwitchQueue = (target: 'review' | 'new') => {
    if (target === 'review') {
      if (reviewQueue.length > 0) {
        startRound('review');
        speakChinese('检查已学习字库，开启复习旧字模式');
      } else {
        handleStartNewLearning();
        speakChinese('已从服务器同步字库，当前没有待复习的旧字，开启新一轮解锁新字学习！');
      }
    } else {
      if (newQueue.length > 0) {
        startRound('new');
        speakChinese('开启解锁新字模式');
      } else {
        speakChinese('所有新字都已经解锁学习完啦！');
      }
    }
  };

  // Next card progression
  const handleNext = () => {
    onTaskCompleted();
    if (currentIndex < currentQueue.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      // Finished current round queue
      if (activeQueue === 'review' && newQueue.length > 0) {
        startRound('new');
        speakChinese('旧字复习完成！现在为你开启解锁新字模式。');
      } else {
        if (todayReviewed + 1 >= targetCount) {
          handleEndLearning();
        }
        setRoundQueue([]); // Triggers completion screen
      }
    }
  };

  // All queues completed state!
  if (!currentItem) {
    return (
      <div className="bg-white/90 backdrop-blur-md rounded-3xl p-10 border-2 border-[#D5E8D4] shadow-xl text-center flex flex-col items-center justify-center max-w-lg mx-auto my-8">
        <div className="w-20 h-20 rounded-full bg-[#E9F7EF] flex items-center justify-center text-[#27AE60] mb-4 animate-bounce">
          <Sparkles className="w-10 h-10" />
        </div>
        <h3 className="text-2xl font-black text-[#2D3436] mb-2">今天的工作完成啦！ 🌟</h3>
        <p className="text-[#88A681] font-bold text-sm mb-6">
          太棒了！所有复习字和新字都已完成练习。继续保持，明天再接再厉！
        </p>
        <button
          onClick={reachedTarget ? handleEndLearning : handleStartNewLearning}
          disabled={isRefreshing}
          className={`flex items-center gap-2 px-6 py-3 font-black rounded-2xl shadow-md hover:scale-105 active:scale-95 transition text-white ${
            reachedTarget ? 'bg-[#FF7675] hover:bg-[#D63031]' : 'bg-[#27AE60] hover:bg-[#219653]'
          }`}
        >
          {reachedTarget ? <CheckCircle2 className="w-5 h-5" /> : <Sparkles className={`w-5 h-5 ${isRefreshing ? 'animate-spin' : ''}`} />}
          {isRefreshing ? '正在加载...' : reachedTarget ? '结束学习' : '开始新的学习'}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 relative">
      {/* Top Bento Header Banner */}
      <div className="bg-white rounded-[28px] p-5 border-4 border-[#E9E5D4] shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className={`px-4 py-1.5 rounded-full font-black text-xs flex items-center gap-1.5 ${
              isReviewPhase ? 'bg-[#FF7675] text-white shadow-xs' : 'bg-[#88A681] text-white shadow-xs'
            }`}
          >
            {isReviewPhase ? <RotateCcw className="w-3.5 h-3.5" /> : <BookOpen className="w-3.5 h-3.5" />}
            {isReviewPhase ? '复习旧字队列' : reviewQueue.length === 0 ? '字库无待复习 · 解锁新字' : '生字新词队列'}
          </span>
          <span className="text-[#2D3436] font-extrabold text-sm">
            第 {currentIndex + 1} / {currentQueue.length} 字
          </span>
          <button
            onClick={reachedTarget ? handleEndLearning : handleStartNewLearning}
            disabled={isRefreshing}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition border active:scale-95 shrink-0 shadow-xs ${
              reachedTarget
                ? 'bg-[#FF7675] hover:bg-[#D63031] text-white border-[#FF7675]'
                : 'bg-[#E9F7EF] text-[#27AE60] hover:bg-[#D5E8D4] border-[#D5E8D4]'
            }`}
            title={reachedTarget ? '已达成10字目标，点击结束今日学习' : '开启新一轮汉字学习'}
          >
            {reachedTarget ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <Sparkles className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            )}
            <span>{isRefreshing ? '加载中' : reachedTarget ? '结束学习' : '开始新的学习'}</span>
          </button>
        </div>

        {/* Goal Progress bar pill (Fixed 10 words target) */}
        <div className="flex items-center gap-2.5 bg-[#FDFCF0] px-3.5 py-1.5 rounded-2xl border border-[#E9E5D4] shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black uppercase tracking-wider text-[#A09B8E]">今日目标</span>
            <span className="bg-[#E9F7EF] text-[#27AE60] font-black text-xs px-2 py-0.5 rounded-lg border border-[#D5E8D4]">
              10 字
            </span>
          </div>

          <div className="w-20 h-2.5 bg-[#F0EEE2] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                todayReviewed >= targetCount ? 'bg-[#27AE60]' : 'bg-[#E67E22]'
              }`}
              style={{
                width: `${Math.min(100, Math.round((todayReviewed / targetCount) * 100))}%`,
              }}
            />
          </div>
          <span className="text-xs font-black text-[#2D3436]">
            {Math.min(todayReviewed, targetCount)}/{targetCount}
          </span>
        </div>

        {/* Mode Switch Pills */}
        <div className="flex items-center bg-[#F0EEE2] p-1 rounded-2xl border border-[#E9E5D4]">
          <button
            onClick={() => setCurrentMode('learn')}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-black transition ${
              currentMode === 'learn'
                ? 'bg-white text-[#2D3436] shadow-2xs'
                : 'text-[#A09B8E] hover:text-[#2D3436]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-[#88A681]" />
            AI 笔顺演示
          </button>
          <button
            onClick={() => {
              if (reviewQueue.length > 0) {
                if (activeQueue !== 'review') {
                  startRound('review');
                  speakChinese('开启旧字挑战听写模式');
                } else {
                  setCurrentMode('dictation');
                }
              } else {
                speakChinese('暂无待复习的旧字，请先学习解锁新字后再来挑战听写！');
              }
            }}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-black transition ${
              currentMode === 'dictation'
                ? 'bg-[#88A681] text-white shadow-2xs'
                : 'text-[#A09B8E] hover:text-[#2D3436]'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            听写测验
          </button>
        </div>
      </div>

      {/* Main Bento Grid Workspace */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
        {/* Left Bento Tile: Writing Grid */}
        <div className="md:col-span-6 bg-white rounded-[32px] p-6 border-4 border-[#E9E5D4] shadow-xs flex flex-col items-center justify-between min-h-[420px]">
          {/* Header Character Pinyin & Audio */}
          <div className="text-center w-full mb-2">
            <div className="flex items-center justify-center gap-2">
              <span className="text-3xl font-black text-[#2D3436] font-mono tracking-wide">
                {currentItem.pinyin}
              </span>
              <button
                onClick={() => {
                  speakChinese(currentItem.char);
                }}
                className="w-9 h-9 rounded-full bg-[#FFEAA7] hover:bg-[#F1C40F]/80 flex items-center justify-center text-[#D35400] transition active:scale-90 border border-[#F1C40F]"
                title="朗读发音"
              >
                <Volume2 className="w-5 h-5" />
              </button>
            </div>
            {currentItem.radical && currentMode !== 'dictation' && (
              <span className="text-xs text-[#A09B8E] font-bold mt-1 inline-block">
                偏旁: {currentItem.radical} | 笔画: {currentItem.strokeCount || '?'}画
              </span>
            )}
          </div>

          {/* Hanzi Writer Component */}
          <HanziBoard
            char={currentItem.char}
            mode={currentMode}
            onQuizSuccess={(errs) => handleSubmitResult('correct', errs)}
            onQuizFail={(errs) => handleSubmitResult('wrong', errs)}
          />
        </div>

        {/* Right Bento Tile: AI Context & Helper */}
        <div className="md:col-span-6 bg-[#E9F7EF] rounded-[32px] p-6 border-2 border-[#D5E8D4] shadow-xs flex flex-col justify-between min-h-[420px]">
          {currentMode === 'dictation' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-[#88A681] rounded-xl flex items-center justify-center text-white text-xs font-black shadow-2xs">
                    <PenTool className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-black text-[#2D3436] text-lg">挑战听写模式</h3>
                    <p className="text-xs text-[#88A681] font-bold">🔒 词典助记锦囊已隐藏，请凭记忆默写</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border-2 border-[#D5E8D4] flex flex-col items-center justify-center text-center space-y-3 my-2">
                <div className="w-14 h-14 rounded-full bg-[#E9F7EF] border border-[#27AE60]/30 flex items-center justify-center text-[#27AE60] shadow-xs">
                  <Volume2 className="w-7 h-7 animate-pulse" />
                </div>

                <div>
                  <p className="text-xs font-black text-[#27AE60] uppercase tracking-wider">听写测试中</p>
                  <p className="text-2xl font-black text-[#2D3436] mt-2 tracking-widest">
                    【 ? 】
                  </p>
                  <p className="text-xs text-[#A09B8E] font-medium mt-2">
                    已隐藏文字与相关字提示，请听语音默写
                  </p>
                </div>

                <button
                  onClick={() => {
                    const word = aiData.word || currentItem.aiWord || '';
                    const speakStr = word
                      ? `${currentItem.char}，词组：${word}`
                      : `${currentItem.char}，${currentItem.pinyin}`;
                    speakChinese(speakStr);
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#27AE60] hover:bg-[#219653] text-white font-black text-xs shadow-xs active:scale-95 transition"
                >
                  <Volume2 className="w-4 h-4" />
                  重新播放听写语音
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-[#27AE60] rounded-xl flex items-center justify-center text-white text-xs font-black shadow-2xs">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <h3 className="font-black text-[#2D3436] text-lg">开源词典助记</h3>
                </div>
                <button
                  onClick={() =>
                    handlePlayAudio(
                      `${currentItem.char}。词组：${aiData.word || ''}。解释：${aiData.meaning || ''}。造句：${aiData.sentence || ''}`
                    )
                  }
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-[#D5E8D4] text-[#27AE60] text-xs font-bold hover:bg-[#D5E8D4]/50 transition"
                  title="朗读词组、字义解释与造句"
                >
                  <Volume2 className="w-4 h-4" />
                  朗读全部
                </button>
              </div>

              {loadingAi ? (
                <div className="p-6 rounded-2xl bg-white border border-[#D5E8D4] flex items-center justify-center gap-3 text-[#27AE60] text-sm font-bold animate-pulse">
                  <Sparkles className="w-5 h-5 animate-spin" />
                  正在检索开源词典字义与造句...
                </div>
              ) : (
                <div className="space-y-3">
                  {/* AI Compound Word */}
                  <div className="bg-white p-3.5 rounded-2xl border border-[#D5E8D4] flex items-center justify-between">
                    <div>
                      <p className="text-xs font-black text-[#27AE60] uppercase tracking-wider">词组组词</p>
                      <p className="text-xl font-black text-[#2D3436]">
                        {aiData.word || `${currentItem.char}字`}
                      </p>
                      <p className="text-xs font-mono text-[#27AE60] font-bold">
                        {aiData.wordPinyin}
                      </p>
                    </div>
                    <button
                      onClick={() => handlePlayAudio(aiData.word)}
                      className="p-2.5 rounded-xl bg-[#E9F7EF] text-[#27AE60] hover:bg-[#D5E8D4] transition"
                      title="朗读词组"
                    >
                      <Volume2 className="w-4.5 h-4.5" />
                    </button>
                  </div>

                  {/* Character Meaning / Definition */}
                  <div className="bg-white p-3.5 rounded-2xl border border-[#D5E8D4] flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-black text-[#27AE60] uppercase tracking-wider mb-0.5">字义解释</p>
                      <p className="text-sm font-bold leading-relaxed text-[#2D3436]">
                        {aiData.meaning || `指「${currentItem.char}」或相关字义。`}
                      </p>
                      {aiData.meaningPinyin && (
                        <p className="text-xs font-mono text-[#A09B8E] mt-0.5 font-semibold">
                          {aiData.meaningPinyin}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => handlePlayAudio(aiData.meaning || `指${currentItem.char}或相关字义。`)}
                      className="p-2.5 rounded-xl bg-[#E9F7EF] text-[#27AE60] hover:bg-[#D5E8D4] transition shrink-0 mt-0.5"
                      title="朗读字义解释"
                    >
                      <Volume2 className="w-4.5 h-4.5" />
                    </button>
                  </div>

                  {/* AI Example Sentence */}
                  <div className="bg-white p-3.5 rounded-2xl border border-[#D5E8D4] flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-black text-[#27AE60] uppercase tracking-wider mb-0.5">儿童造句</p>
                      <p className="text-sm font-bold leading-relaxed text-[#2D3436]">
                        “{aiData.sentence || `我们在学校里快乐地学习汉字「${currentItem.char}」。`}”
                      </p>
                      <p className="text-xs font-mono text-[#A09B8E] mt-0.5 font-semibold">
                        {aiData.sentencePinyin}
                      </p>
                    </div>
                    <button
                      onClick={() => handlePlayAudio(aiData.sentence || `我们在学校里快乐地学习汉字「${currentItem.char}」。`)}
                      className="p-2.5 rounded-xl bg-[#E9F7EF] text-[#27AE60] hover:bg-[#D5E8D4] transition shrink-0 mt-0.5"
                      title="朗读造句"
                    >
                      <Volume2 className="w-4.5 h-4.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Dictation Feedback & Progression */}
          <div className="pt-4 border-t border-[#D5E8D4] flex flex-col gap-3">
            <div className="text-xs font-bold text-[#2D3436]">
              {dictationResult === 'correct' && (
                <span className="text-[#27AE60] font-black flex items-center gap-1 text-sm">
                  <Check className="w-4 h-4" />{' '}
                  {activeQueue === 'new' || currentMode === 'learn'
                    ? '初学完成！已标记【已学习】，存入待复习库 🌱'
                    : '听写通过！判定为【已记住】🎉'}
                </span>
              )}
              {dictationResult === 'wrong' && (
                <span className="text-[#FF7675] font-black flex items-center gap-1 text-sm">
                  <AlertCircle className="w-4 h-4" />{' '}
                  {activeQueue === 'new' || currentMode === 'learn'
                    ? '临摹未完成，已标记【需多加练习】'
                    : '听写未通过，已标记入【待复习】'}
                </span>
              )}
              {dictationResult === 'none' && (
                <span className="text-[#88A681]">
                  {activeQueue === 'new' || currentMode === 'learn'
                    ? '在左侧田字格中随笔顺演示，一笔一划临摹新字。'
                    : '在左侧田字格中凭记忆一笔一划完成听写。'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => handleSubmitResult('wrong')}
                className="flex-1 px-4 py-3 rounded-xl bg-white text-[#2D3436] font-bold text-xs border border-[#D5E8D4] hover:bg-[#F0EEE2] transition"
              >
                {activeQueue === 'new' || currentMode === 'learn' ? '标记未掌握' : '标记未记住'}
              </button>
              <button
                onClick={handleNext}
                className="flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#27AE60] hover:bg-[#219653] text-white font-black text-xs shadow-sm active:scale-95 transition"
              >
                {activeQueue === 'new' || currentMode === 'learn' ? '学习下一个字' : '下一个字'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Navigation Workflow Bar (Bento Dark Tile) */}
      <div className="bg-[#2D3436] rounded-[24px] px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-white">
        <div className="flex flex-wrap items-center gap-4 sm:gap-8 text-xs font-bold">
          <button
            onClick={() => handleSwitchQueue('review')}
            className={`flex items-center gap-2 transition hover:scale-105 active:scale-95 ${
              isReviewPhase ? 'opacity-100 ring-2 ring-[#FF7675] px-2 py-1 rounded-xl bg-white/10' : 'opacity-60 hover:opacity-100'
            }`}
            title="查看待复习旧字"
          >
            <span className="w-6 h-6 rounded-full bg-[#FF7675] text-white flex items-center justify-center text-xs font-black">1</span>
            <span className="text-white">1. 复习旧字 ({reviewQueue.length})</span>
          </button>
          <div className="w-6 h-[2px] bg-white/20 hidden sm:block" />
          <button
            onClick={() => {
              if (reviewQueue.length > 0) {
                if (activeQueue !== 'review') {
                  startRound('review');
                  speakChinese('开启旧字挑战听写模式');
                } else {
                  setCurrentMode('dictation');
                }
              } else {
                speakChinese('暂无待复习的旧字，请先学习解锁新字后再来挑战听写！');
              }
            }}
            className={`flex items-center gap-2 transition hover:scale-105 active:scale-95 ${
              currentMode === 'dictation'
                ? 'text-[#FFD23F] opacity-100 ring-2 ring-[#FFD23F] px-2 py-1 rounded-xl bg-white/10'
                : 'opacity-60 hover:opacity-100 text-white'
            }`}
            title="切换至挑战听写模式"
          >
            <span className="w-6 h-6 rounded-full bg-[#FFD23F] text-[#2D3436] flex items-center justify-center text-xs font-black">2</span>
            <span className="text-white">2. 挑战听写</span>
          </button>
          <div className="w-6 h-[2px] bg-white/20 hidden sm:block" />
          <button
            onClick={() => handleSwitchQueue('new')}
            className={`flex items-center gap-2 transition hover:scale-105 active:scale-95 ${
              !isReviewPhase ? 'opacity-100 ring-2 ring-[#88A681] px-2 py-1 rounded-xl bg-white/10' : 'opacity-60 hover:opacity-100'
            }`}
            title="解锁新字学习"
          >
            <span className="w-6 h-6 rounded-full bg-[#88A681] text-white flex items-center justify-center text-xs font-black">3</span>
            <span className="text-white">3. 解锁新字 ({newQueue.length})</span>
          </button>
        </div>

        <div className="text-white/50 text-[11px] font-mono tracking-wider">
          AI TUTOR ENGINE ACTIVE
        </div>
      </div>

      {/* End Learning Celebration Modal Overlay */}
      {showEndLearningModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full border-4 border-[#FFD23F] shadow-2xl text-center space-y-5 animate-in zoom-in duration-300 relative">
            <div className="w-20 h-20 bg-[#FFEAA7] rounded-full flex items-center justify-center mx-auto text-4xl border-2 border-[#F1C40F] shadow-inner animate-bounce">
              🏆
            </div>
            <div>
              <h3 className="text-2xl font-black text-[#2D3436]">今日 10 字目标全勤达成！</h3>
              <p className="text-xs font-bold text-[#88A681] mt-1">
                太厉害了！今天已经完成了 {todayReviewed} 个汉字的听写与练习！
              </p>
            </div>

            <div className="bg-[#FDFCF0] p-4 rounded-2xl border border-[#E9E5D4] text-left space-y-2 text-xs font-bold text-[#2D3436]">
              <div className="flex justify-between">
                <span>今日已练汉字:</span>
                <span className="text-[#27AE60] font-black">{todayReviewed} 个</span>
              </div>
              <div className="flex justify-between">
                <span>设定的每日目标:</span>
                <span className="text-[#D35400] font-black">{targetCount} 个</span>
              </div>
              <div className="flex justify-between">
                <span>护眼提示:</span>
                <span className="text-[#FF7675] font-black">已学习 {targetCount} 字，请休息眼睛 15 分钟 🌿</span>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setShowEndLearningModal(false)}
                className="flex-1 py-3 px-4 rounded-2xl bg-[#E9E5D4] hover:bg-[#D8D4C0] text-[#2D3436] font-black text-xs transition"
              >
                休息一下 (结束)
              </button>
              <button
                onClick={() => {
                  setShowEndLearningModal(false);
                  handleStartNewLearning();
                }}
                className="flex-1 py-3 px-4 rounded-2xl bg-[#27AE60] hover:bg-[#219653] text-white font-black text-xs shadow-sm hover:scale-105 transition"
              >
                精力充沛，再学一轮
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

};
