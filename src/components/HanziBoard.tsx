import React, { useEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { Play, RotateCcw, Eye, Sparkles, AlertCircle, CheckCircle2 } from 'lucide-react';

interface HanziBoardProps {
  char: string;
  mode: 'learn' | 'dictation';
  width?: number;
  height?: number;
  onQuizSuccess?: (mistakes: number) => void;
  onQuizFail?: (mistakes: number) => void;
  gridType?: 'tian' | 'mi' | 'blank';
}

export const HanziBoard: React.FC<HanziBoardProps> = ({
  char,
  mode,
  width = 280,
  height = 280,
  onQuizSuccess,
  onQuizFail,
  gridType = 'tian',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const writerRef = useRef<HanziWriter | null>(null);

  const [isAnimating, setIsAnimating] = useState(false);
  const [isTracing, setIsTracing] = useState(false);
  const [mistakesCount, setMistakesCount] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [quizStatus, setQuizStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [showTemporaryHint, setShowTemporaryHint] = useState(false);

  // Helper to start tracing over 虚字 (guided faint outline)
  const startTracingMode = (writer: HanziWriter) => {
    setIsTracing(true);
    setIsAnimating(false);
    writer.hideCharacter(); // Hide solid character strokes, leaving soft outline (虚字)
    
    let localMistakes = 0;
    writer.quiz({
      onMistake: () => {
        localMistakes += 1;
        setMistakesCount(localMistakes);
      },
      onComplete: (summary) => {
        setQuizFinished(true);
        const totalErrs = summary.totalMistakes ?? localMistakes;
        setMistakesCount(totalErrs);
        setQuizStatus('correct');
        if (onQuizSuccess) onQuizSuccess(totalErrs);
      },
    });
  };

  useEffect(() => {
    if (!containerRef.current || !char) return;

    // Clear existing SVG/Canvas in container
    containerRef.current.innerHTML = '';
    setMistakesCount(0);
    setQuizFinished(false);
    setQuizStatus('idle');
    setShowTemporaryHint(false);
    setIsTracing(false);

    try {
      if (mode === 'learn') {
        const writer = HanziWriter.create(containerRef.current, char, {
          width,
          height,
          padding: 16,
          showOutline: true,
          showCharacter: true, // Visible during demonstration
          strokeColor: '#D35400', // Terracotta stroke during demo
          outlineColor: '#C4BCA8', // Soft distinct faint outline for 虚字
          drawingColor: '#27AE60', // Emerald ink while tracing
          drawingWidth: 14,
          strokeAnimationSpeed: 1.2,
          delayBetweenStrokes: 200,
          showHintAfterMisses: 1, // Friendly hint for tracing
          highlightOnComplete: true,
          highlightColor: '#27AE60',
        });

        writerRef.current = writer;

        // Auto play stroke order animation ONCE, then switch to 虚字临描 (tracing over outline)
        setIsAnimating(true);
        writer.animateCharacter({
          onComplete: () => {
            startTracingMode(writer);
          },
        });
      } else {
        // Dictation Quiz Mode (听写测验模式)
        // CRITICAL CONFIG: showOutline: false to hide the target outline!
        const writer = HanziWriter.create(containerRef.current, char, {
          width,
          height,
          padding: 16,
          showOutline: false, // False by default for real dictation!
          showCharacter: false,
          strokeColor: '#2D3436', // Rich ink dark gray when finished
          drawingColor: '#27AE60', // Green ink while drawing
          drawingWidth: 14,
          outlineColor: '#C4BCA8',
          showHintAfterMisses: 3, // Flashes correct stroke after 3 misses
          highlightOnComplete: true,
          highlightColor: '#27AE60',
        });

        writerRef.current = writer;

        // Start Quiz Engine
        let localMistakes = 0;
        writer.quiz({
          onMistake: () => {
            localMistakes += 1;
            setMistakesCount(localMistakes);
          },
          onCorrectStroke: () => {},
          onComplete: (summary) => {
            setQuizFinished(true);
            const totalErrs = summary.totalMistakes ?? localMistakes;
            setMistakesCount(totalErrs);

            if (totalErrs <= 2) {
              setQuizStatus('correct');
              if (onQuizSuccess) onQuizSuccess(totalErrs);
            } else {
              setQuizStatus('wrong');
              if (onQuizFail) onQuizFail(totalErrs);
            }
          },
        });
      }
    } catch (e) {
      console.error('Failed to initialize HanziWriter:', e);
    }

    return () => {
      if (writerRef.current) {
        try {
          if (typeof (writerRef.current as any).cancelQuiz === 'function') {
            (writerRef.current as any).cancelQuiz();
          }
          if (typeof (writerRef.current as any).pauseAnimation === 'function') {
            (writerRef.current as any).pauseAnimation();
          }
        } catch (e) {
          // ignore cleanup errors on unmount
        }
      }
    };
  }, [char, mode, width, height]);

  // Handle re-demonstrating stroke animation
  const handleAnimate = () => {
    if (!writerRef.current || mode !== 'learn') return;
    try {
      (writerRef.current as any).cancelQuiz();
    } catch (e) {}
    
    setQuizFinished(false);
    setIsTracing(false);
    setIsAnimating(true);
    writerRef.current.showCharacter();
    writerRef.current.animateCharacter({
      onComplete: () => {
        if (writerRef.current) {
          startTracingMode(writerRef.current);
        }
      },
    });
  };

  // Reset dictation quiz
  const handleResetQuiz = () => {
    if (!writerRef.current || mode !== 'dictation') return;
    setMistakesCount(0);
    setQuizFinished(false);
    setQuizStatus('idle');
    setShowTemporaryHint(false);
    writerRef.current.hideOutline();
    writerRef.current.quiz();
  };

  // Toggle temporary hint for dictation
  const handleToggleHint = () => {
    if (!writerRef.current || mode !== 'dictation') return;
    if (showTemporaryHint) {
      writerRef.current.hideOutline();
      setShowTemporaryHint(false);
    } else {
      writerRef.current.showOutline();
      setShowTemporaryHint(true);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4 select-none w-full">
      {/* Target Grid Area with Bento border */}
      <div className="relative group">
        {/* Background Tianzige Paper Styling with Bento Grid Theme */}
        <div
          className="relative rounded-[28px] bg-[#FFFDF7] border-4 border-[#D35400] shadow-sm flex items-center justify-center overflow-hidden"
          style={{ width: width + 20, height: height + 20 }}
        >
          {/* Inner Grid Lines */}
          <div className="absolute inset-2 border border-dashed border-[#F39C12]/40 rounded-2xl pointer-events-none">
            {/* Tianzige Lines */}
            {gridType !== 'blank' && (
              <>
                {/* Horizontal Center Line */}
                <div className="absolute top-1/2 left-0 right-0 border-t-2 border-dashed border-[#F39C12]/40" />
                {/* Vertical Center Line */}
                <div className="absolute left-1/2 top-0 bottom-0 border-l-2 border-dashed border-[#F39C12]/40" />
              </>
            )}

            {/* Mizege Diagonal Lines */}
            {gridType === 'mi' && (
              <>
                <svg className="absolute inset-0 w-full h-full text-[#F39C12]/30" strokeWidth="1" strokeDasharray="4 4">
                  <line x1="0" y1="0" x2="100%" y2="100%" stroke="currentColor" />
                  <line x1="100%" y1="0" x2="0" y2="100%" stroke="currentColor" />
                </svg>
              </>
            )}

            {/* Top Left Label watermark */}
            <span className="absolute top-1.5 left-2.5 text-[10px] font-extrabold text-[#E67E22] tracking-wider">
              {mode === 'dictation' ? '听写田字格' : isTracing ? '虚字临描区' : '笔顺演示区'}
            </span>
          </div>

          {/* Hanzi Writer Render Target Container */}
          <div ref={containerRef} className="z-10 relative cursor-crosshair" />

          {/* Learn Tracing Complete Badge Overlay */}
          {mode === 'learn' && quizFinished && (
            <div className="absolute inset-0 z-20 bg-[#FFFDF7]/95 backdrop-blur-xs flex flex-col items-center justify-center p-4 animate-in fade-in zoom-in duration-300">
              <div className="flex flex-col items-center gap-2 text-center text-[#27AE60]">
                <div className="w-16 h-16 rounded-full bg-[#E9F7EF] border-2 border-[#27AE60] flex items-center justify-center text-[#27AE60] shadow-sm animate-bounce">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <h4 className="text-xl font-black">虚字临描完成！</h4>
                <p className="text-xs text-[#27AE60] font-bold">手感非常棒，写得真规整！ 🎉</p>
              </div>
            </div>
          )}

          {/* Dictation Quiz Complete Badge Overlay */}
          {mode === 'dictation' && quizFinished && (
            <div className="absolute inset-0 z-20 bg-[#FFFDF7]/95 backdrop-blur-xs flex flex-col items-center justify-center p-4 animate-in fade-in zoom-in duration-300">
              {quizStatus === 'correct' ? (
                <div className="flex flex-col items-center gap-2 text-center text-[#27AE60]">
                  <div className="w-16 h-16 rounded-full bg-[#E9F7EF] border-2 border-[#27AE60] flex items-center justify-center text-[#27AE60] shadow-sm animate-bounce">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>
                  <h4 className="text-xl font-black">听写完全正确！</h4>
                  <p className="text-xs text-[#27AE60] font-bold">笔顺规范，完美通关！ 🎉</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-center text-[#D35400]">
                  <div className="w-16 h-16 rounded-full bg-[#FFEAA7] border-2 border-[#F1C40F] flex items-center justify-center text-[#D35400] shadow-sm">
                    <AlertCircle className="w-10 h-10" />
                  </div>
                  <h4 className="text-xl font-black">再接再厉哦！</h4>
                  <p className="text-xs text-[#D35400] font-bold">错误笔画 {mistakesCount} 次，已存入待复习卡</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Control Buttons with Bento Aesthetic */}
      <div className="flex items-center gap-3 mt-1">
        {mode === 'learn' ? (
          <div className="flex items-center gap-3">
            <button
              onClick={handleAnimate}
              disabled={isAnimating}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#88A681] hover:bg-[#72926b] text-white font-extrabold rounded-2xl shadow-sm active:scale-95 transition disabled:opacity-50 text-sm"
            >
              {isAnimating ? <Sparkles className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
              {isAnimating ? '演示笔顺中...' : '重新演示笔顺'}
            </button>
            {isTracing && !quizFinished && (
              <span className="text-xs font-black text-[#27AE60] bg-[#E9F7EF] px-3.5 py-2 rounded-2xl border border-[#27AE60]/30 animate-pulse">
                ✍️ 演示完毕，请在虚字上临描
              </span>
            )}
          </div>
        ) : (
          <>
            <button
              onClick={handleResetQuiz}
              className="flex items-center gap-1.5 px-4 py-2 bg-[#FF7675] hover:bg-[#e05655] text-white font-bold rounded-2xl shadow-sm active:scale-95 transition text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重写
            </button>

            <button
              onClick={handleToggleHint}
              className={`flex items-center gap-1.5 px-4 py-2 font-bold rounded-2xl border shadow-2xs active:scale-95 transition text-xs ${
                showTemporaryHint
                  ? 'bg-[#FFEAA7] text-[#D35400] border-[#F1C40F]'
                  : 'bg-white text-[#2D3436] border-[#E9E5D4] hover:bg-[#F0EEE2]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              {showTemporaryHint ? '藏轮廓' : '偷看轮廓'}
            </button>

            {mistakesCount > 0 && (
              <span className="text-xs px-3 py-1 rounded-full bg-[#FF7675]/15 text-[#FF7675] font-black border border-[#FF7675]/30">
                错笔: {mistakesCount}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );

};
