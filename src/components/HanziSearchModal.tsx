import React, { useState, useEffect, useRef } from 'react';
import { X, Search, PenTool, Volume2, RotateCcw, CheckCircle2, Sparkles, Plus, BookOpen, Play, Check, Cpu } from 'lucide-react';
import { HanziBoard } from './HanziBoard';
import { speakChinese } from '../utils/speech';
import { searchCandidates, CandidateItem, getMetaDataForChar } from '../utils/charDatabase';
import { recognizeOfflineHandwriting } from '../utils/localOfflineRecognizer';

interface HanziSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCharacterAdded?: () => void;
}

export const HanziSearchModal: React.FC<HanziSearchModalProps> = ({
  isOpen,
  onClose,
  onCharacterAdded,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [strokePaths, setStrokePaths] = useState<Array<Array<{ x: number; y: number }>>>([]);
  const [currentStroke, setCurrentStroke] = useState<Array<{ x: number; y: number }>>([]);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const [confirmedChar, setConfirmedChar] = useState<CandidateItem | null>(null);

  const [dictDetail, setDictDetail] = useState<{
    word: string;
    wordPinyin: string;
    meaning?: string;
    meaningPinyin?: string;
    sentence: string;
    sentencePinyin: string;
  } | null>(null);
  const [loadingDict, setLoadingDict] = useState(false);
  const [addedStatus, setAddedStatus] = useState<boolean>(false);

  // Initialize Canvas
  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      redrawCanvas(ctx, strokePaths);
    }
  }, [isOpen]);

  // Handle canvas redrawing
  const redrawCanvas = (
    ctx: CanvasRenderingContext2D,
    paths: Array<Array<{ x: number; y: number }>>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw lines
    ctx.strokeStyle = '#27AE60';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    paths.forEach((path) => {
      if (path.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(path[0].x, path[0].y);
      for (let i = 1; i < path.length; i++) {
        ctx.lineTo(path[i].x, path[i].y);
      }
      ctx.stroke();
    });
  };

  // Find candidate matches based on online handwriting engine with local offline fallback
  useEffect(() => {
    let isMounted = true;

    if (searchQuery.trim()) {
      const matched = searchCandidates(searchQuery, strokePaths.length);
      setCandidates(matched);
      return;
    }

    if (strokePaths.length === 0) {
      setCandidates(searchCandidates('', 0));
      return;
    }

    // 1. 优先同步展现本地神经网络离线识别候选字 (零延迟)
    const offlineCandidates = recognizeOfflineHandwriting(strokePaths);
    setCandidates(offlineCandidates);

    // 2. 异步请求高精度神经网络手写识别服务（支持识别全量 7000+ 汉字如 "章", "树", "藏" 等）
    const fetchOnlineCandidates = async () => {
      try {
        const res = await fetch('/api/recognize-handwriting', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ strokes: strokePaths, width: 300, height: 300 }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.candidates && Array.isArray(data.candidates) && data.candidates.length > 0) {
          if (!isMounted) return;
          const uniqueChars: string[] = [];
          const seen = new Set<string>();

          data.candidates.forEach((rawCandidate: string) => {
            if (!rawCandidate) return;
            const cleanChars = rawCandidate.replace(/[^\u4e00-\u9fa5\u3400-\u4dbf\u20000-\u2a6df]/g, '');
            if (cleanChars.length > 0) {
              const primaryChar = cleanChars[0];
              if (!seen.has(primaryChar)) {
                seen.add(primaryChar);
                uniqueChars.push(primaryChar);
              }
            }
          });

          const mapped = uniqueChars.map((char: string) => getMetaDataForChar(char));
          setCandidates(mapped);
        }
      } catch (err) {
        // 网络不通时自动维持本地离线算法
      }
    };

    fetchOnlineCandidates();

    return () => {
      isMounted = false;
    };
  }, [strokePaths, searchQuery]);

  // Mouse/Touch Drawing Event Handlers
  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    setIsDrawing(true);
    setCurrentStroke([{ x, y }]);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const newPath = [...currentStroke, { x, y }];
    setCurrentStroke(newPath);

    redrawCanvas(ctx, [...strokePaths, newPath]);
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (currentStroke.length > 0) {
      const updated = [...strokePaths, currentStroke];
      setStrokePaths(updated);
      setCurrentStroke([]);
    }
  };

  const clearCanvas = () => {
    setStrokePaths([]);
    setCurrentStroke([]);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  const undoLastStroke = () => {
    if (strokePaths.length === 0) return;
    const updated = strokePaths.slice(0, strokePaths.length - 1);
    setStrokePaths(updated);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) redrawCanvas(ctx, updated);
    }
  };

  // Confirm character selection -> Fetch open source dictionary details
  const handleConfirmChar = async (candidate: CandidateItem) => {
    setConfirmedChar(candidate);
    setLoadingDict(true);
    setAddedStatus(false);

    speakChinese(candidate.char);

    try {
      const res = await fetch('/api/generate-sentence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ char: candidate.char }),
      });
      const data = await res.json();
      setDictDetail(data);
    } catch (e) {
      console.error('Failed to load dict detail:', e);
    } finally {
      setLoadingDict(false);
    }
  };

  // Save character to learning database
  const handleAddToStore = async () => {
    if (!confirmedChar) return;
    try {
      await fetch('/api/add-character', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          char: confirmedChar.char,
          pinyin: confirmedChar.pinyin,
          radical: confirmedChar.radical || '常用',
          strokeCount: confirmedChar.strokeCount || 0,
        }),
      });
      setAddedStatus(true);
      speakChinese(`已将汉字「${confirmedChar.char}」加入生字本！`);
      if (onCharacterAdded) onCharacterAdded();
    } catch (e) {
      console.error('Failed to add character to store:', e);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
      <div className="bg-[#FFFDF7] w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-[32px] border-4 border-[#E9E5D4] shadow-2xl flex flex-col">
        {/* Modal Header */}
        <div className="p-5 border-b-2 border-[#E9E5D4] flex items-center justify-between bg-[#FDFCF0] sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FFD23F] border border-[#F1C40F] flex items-center justify-center text-[#2D3436] font-black text-lg">
              🔍
            </div>
            <div>
              <h2 className="text-xl font-black text-[#2D3436]">汉字查找与不限顺序手写识别</h2>
              <p className="text-xs text-[#88A681] font-bold">
                支持随意划写/拼音搜索，自动匹配近似字，展示笔顺与词组造句
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#E9E5D4]/60 hover:bg-[#E9E5D4] text-[#2D3436] flex items-center justify-center transition active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-6 flex-1">
          {/* Top Search Tools: Handwriting Canvas & Text Input */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Left: Free Handwriting Board (支持不按笔划顺序写入) */}
            <div className="md:col-span-6 bg-[#F8F6EC] p-4 rounded-3xl border-2 border-[#E9E5D4] flex flex-col items-center gap-3">
              <div className="w-full flex items-center justify-between">
                <span className="text-xs font-black text-[#D35400] flex items-center gap-1.5">
                  <PenTool className="w-4 h-4" />
                  自由手写画板 (不限笔顺)
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-[#E67E22] bg-[#FFF3E0] px-2.5 py-1 rounded-full border border-[#FFE0B2] flex items-center gap-1">
                    <Cpu className="w-3 h-3 text-[#E67E22]" />
                    高精度神经网络识别 (含离线兜底)
                  </span>
                  <span className="text-[11px] font-bold text-[#88A681] bg-[#E9F7EF] px-2.5 py-1 rounded-full border border-[#D5E8D4]">
                    已画 {strokePaths.length} 笔
                  </span>
                </div>
              </div>

              {/* Tianzige Canvas Container */}
              <div className="relative rounded-2xl bg-white border-2 border-dashed border-[#F39C12]/50 shadow-inner overflow-hidden cursor-crosshair">
                <canvas
                  ref={canvasRef}
                  width={240}
                  height={240}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="touch-none block"
                />
                {strokePaths.length === 0 && (
                  <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center text-[#C4BCA8] text-xs font-bold gap-1">
                    <PenTool className="w-6 h-6 animate-bounce" />
                    <span>请在此随意划写汉字...</span>
                  </div>
                )}
              </div>

              {/* Canvas Controls */}
              <div className="flex items-center gap-2.5 w-full justify-center">
                <button
                  onClick={undoLastStroke}
                  disabled={strokePaths.length === 0}
                  className="px-3.5 py-1.5 rounded-xl bg-white border border-[#E9E5D4] text-xs font-bold text-[#2D3436] hover:bg-[#E9E5D4] transition disabled:opacity-40"
                >
                  撤销一笔
                </button>
                <button
                  onClick={clearCanvas}
                  disabled={strokePaths.length === 0}
                  className="px-3.5 py-1.5 rounded-xl bg-[#FF7675]/15 border border-[#FF7675]/30 text-xs font-black text-[#FF7675] hover:bg-[#FF7675] hover:text-white transition disabled:opacity-40"
                >
                  清空画板
                </button>
              </div>
            </div>

            {/* Right: Text Input & Instructions */}
            <div className="md:col-span-6 flex flex-col justify-between space-y-4">
              <div className="bg-[#E9F7EF] p-4 rounded-3xl border-2 border-[#D5E8D4] space-y-3">
                <label className="text-xs font-black text-[#27AE60] flex items-center gap-1.5">
                  <Search className="w-4 h-4" />
                  拼音或单字快捷搜索
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="例如：rén、shuǐ、人、水、火..."
                    className="w-full pl-4 pr-10 py-2.5 rounded-2xl bg-white border-2 border-[#27AE60]/30 font-bold text-sm focus:outline-none focus:border-[#27AE60] text-[#2D3436]"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-3 text-[#A09B8E] hover:text-[#2D3436]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#27AE60] font-medium leading-relaxed">
                  💡 提示：手写画板无需遵循标准笔顺规则，写出轮廓后下方将自动智能推荐相近汉字。
                </p>
              </div>

              {/* Candidate Options (近似汉字选项) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-[#2D3436] flex items-center gap-1.5">
                    🎯 近似/相近汉字候选 ({candidates.length})
                    <span className="text-[10px] text-[#27AE60] bg-[#E9F7EF] px-2 py-0.5 rounded-full font-bold border border-[#D5E8D4]">
                      开源离线识别引擎
                    </span>
                  </span>
                  <span className="text-[10px] text-[#A09B8E] font-bold">点击选择汉字</span>
                </div>

                <div className="grid grid-cols-5 gap-2 max-h-[140px] overflow-y-auto p-1">
                  {candidates.map((item) => (
                    <button
                      key={item.char}
                      onClick={() => handleConfirmChar(item)}
                      className={`p-2 rounded-2xl border-2 flex flex-col items-center justify-center transition active:scale-95 ${
                        confirmedChar?.char === item.char
                          ? 'bg-[#FFD23F] border-[#F1C40F] text-[#2D3436] shadow-xs scale-105'
                          : 'bg-white border-[#E9E5D4] text-[#2D3436] hover:border-[#88A681]'
                      }`}
                    >
                      <span className="text-xl font-black">{item.char}</span>
                      <span className="text-[10px] font-mono text-[#88A681] font-bold">{item.pinyin}</span>
                      <span className="text-[9px] text-[#A09B8E]">{item.strokeCount}画</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Confirmed Details Section (确认后给出笔顺演示读音和词组造句) */}
          {confirmedChar && (
            <div className="bg-[#FFFDF7] border-4 border-[#FFD23F] rounded-[32px] p-5 shadow-sm space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#E9E5D4] pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#FFEAA7] border border-[#F1C40F] flex items-center justify-center text-[#D35400] text-3xl font-black">
                    {confirmedChar.char}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-black text-[#2D3436]">{confirmedChar.char}</span>
                      <span className="text-sm font-mono text-[#D35400] font-black bg-[#FFEAA7] px-2.5 py-0.5 rounded-lg border border-[#F1C40F]">
                        {confirmedChar.pinyin}
                      </span>
                      <button
                        onClick={() => speakChinese(confirmedChar.char)}
                        className="p-2 rounded-xl bg-[#E9F7EF] text-[#27AE60] hover:bg-[#D5E8D4] transition"
                        title="朗读发音"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-[#88A681] font-bold mt-0.5">
                      偏旁: {confirmedChar.radical || '常用'} | 笔画数: {confirmedChar.strokeCount}画
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleAddToStore}
                  disabled={addedStatus}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl font-black text-xs shadow-xs active:scale-95 transition ${
                    addedStatus
                      ? 'bg-[#E9F7EF] text-[#27AE60] border border-[#27AE60]'
                      : 'bg-[#27AE60] hover:bg-[#219653] text-white'
                  }`}
                >
                  {addedStatus ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {addedStatus ? '已加入生字本' : '加入每日学习本'}
                </button>
              </div>

              {/* Detailed Bento Cards: Stroke Demo + Dictionary Words & Sentences */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                {/* 1. 笔顺演示板 (HanziWriter Animation) */}
                <div className="md:col-span-6 bg-[#F8F6EC] p-4 rounded-3xl border-2 border-[#E9E5D4] flex flex-col items-center justify-center">
                  <div className="text-xs font-black text-[#D35400] mb-2 flex items-center gap-1.5">
                    <Play className="w-4 h-4" />
                    规范笔顺演示与虚字临描
                  </div>
                  <HanziBoard
                    char={confirmedChar.char}
                    mode="learn"
                    width={220}
                    height={220}
                  />
                </div>

                {/* 2. 开源词典词组造句 (Open Source Dictionary Compound Word, Meaning & Sentence) */}
                <div className="md:col-span-6 bg-[#E9F7EF] p-5 rounded-3xl border-2 border-[#D5E8D4] flex flex-col justify-between space-y-4">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-[#27AE60]" />
                    <h4 className="font-black text-[#2D3436] text-base">开源词典解析 (词组、字义与造句)</h4>
                  </div>

                  {loadingDict ? (
                    <div className="py-8 text-center text-[#27AE60] text-xs font-bold animate-pulse flex items-center justify-center gap-2">
                      <Sparkles className="w-4 h-4 animate-spin" />
                      正在检索开源词典字义与造句...
                    </div>
                  ) : dictDetail ? (
                    <div className="space-y-2.5">
                      {/* Compound Word */}
                      <div className="bg-white p-3 rounded-2xl border border-[#D5E8D4] flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-black text-[#27AE60] uppercase tracking-wider">词组组词</p>
                          <p className="text-lg font-black text-[#2D3436]">{dictDetail.word}</p>
                          <p className="text-xs font-mono text-[#27AE60] font-bold">{dictDetail.wordPinyin}</p>
                        </div>
                        <button
                          onClick={() => speakChinese(`${dictDetail.word}`)}
                          className="p-2 rounded-xl bg-[#E9F7EF] text-[#27AE60] hover:bg-[#D5E8D4] transition"
                          title="朗读词组"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Character Meaning */}
                      {dictDetail.meaning && (
                        <div className="bg-white p-3 rounded-2xl border border-[#D5E8D4] flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[10px] font-black text-[#27AE60] uppercase tracking-wider mb-0.5">字义解释</p>
                            <p className="text-xs font-bold text-[#2D3436] leading-relaxed">
                              {dictDetail.meaning}
                            </p>
                            {dictDetail.meaningPinyin && (
                              <p className="text-[11px] font-mono text-[#A09B8E] mt-0.5 font-semibold">
                                {dictDetail.meaningPinyin}
                              </p>
                            )}
                          </div>
                          <button
                            onClick={() => speakChinese(`${dictDetail.meaning}`)}
                            className="p-2 rounded-xl bg-[#E9F7EF] text-[#27AE60] hover:bg-[#D5E8D4] transition shrink-0 mt-0.5"
                            title="朗读字义解释"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      {/* Sentence */}
                      <div className="bg-white p-3 rounded-2xl border border-[#D5E8D4] flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-black text-[#27AE60] uppercase tracking-wider mb-0.5">典范造句</p>
                          <p className="text-xs font-bold text-[#2D3436] leading-relaxed">
                            “{dictDetail.sentence}”
                          </p>
                          <p className="text-[11px] font-mono text-[#A09B8E] mt-0.5 font-semibold">{dictDetail.sentencePinyin}</p>
                        </div>
                        <button
                          onClick={() => speakChinese(`${dictDetail.sentence}`)}
                          className="p-2 rounded-xl bg-[#E9F7EF] text-[#27AE60] hover:bg-[#D5E8D4] transition shrink-0 mt-0.5"
                          title="朗读造句"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
