import React from 'react';
import { BookOpen, LayoutDashboard, Flame, Search } from 'lucide-react';
import { speakChinese } from '../utils/speech';

interface HeaderProps {
  activeTab: 'daily' | 'dictation' | 'kanban';
  setActiveTab: (tab: 'daily' | 'dictation' | 'kanban') => void;
  reviewCount: number;
  memorizedCount: number;
  onOpenSearch?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  reviewCount,
  memorizedCount,
  onOpenSearch,
}) => {
  return (
    <header className="bg-[#FDFCF0]/90 backdrop-blur-md border-b-2 border-[#E9E5D4] sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Logo and Branded Title */}
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 bg-[#FFD23F] rounded-2xl flex items-center justify-center shadow-xs border border-[#F1C40F] text-2xl font-black text-[#2D3436]">
            🦁
          </div>
          <div>
            <h1 className="text-xl font-black text-[#2D3436] tracking-tight flex items-center gap-2">
              儿童 AI 中文家教
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#88A681] text-white">
                Bento 听写版
              </span>
            </h1>
            <p className="text-xs text-[#88A681] font-bold">
              笔顺动画 · 开源词典造句 · 隐形轮廓听写 · 随意手写查找
            </p>
          </div>
        </div>

        {/* Status Pills & Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Search Button */}
          {onOpenSearch && (
            <button
              onClick={() => {
                onOpenSearch();
                speakChinese('开启汉字查找与手写识别');
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFD23F] hover:bg-[#F1C40F] text-[#2D3436] font-black text-xs shadow-xs active:scale-95 transition border border-[#F1C40F]"
            >
              <Search className="w-4 h-4 text-[#D35400]" />
              <span>查找汉字</span>
            </button>
          )}

          {/* Streak pill */}
          <div className="hidden md:flex bg-[#FFEAA7] px-3 py-2 rounded-2xl shadow-2xs border border-[#F1C40F] items-center gap-1.5 text-xs font-bold text-[#D35400]">
            <Flame className="w-4 h-4 text-[#E67E22] fill-current" />
            <span>连续学习 7 天</span>
          </div>

          {/* Nav Tabs */}
          <nav className="flex items-center bg-[#E9E5D4]/60 p-1.5 rounded-2xl border border-[#E9E5D4]">
            <button
              onClick={() => {
                setActiveTab('daily');
                speakChinese('开启每日学习流');
              }}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black transition ${
                activeTab === 'daily'
                  ? 'bg-white text-[#2D3436] shadow-xs'
                  : 'text-[#88A681] hover:text-[#2D3436]'
              }`}
            >
              <BookOpen className="w-4 h-4 text-[#88A681]" />
              每日学习流
              {reviewCount > 0 && (
                <span className="w-4.5 h-4.5 rounded-full bg-[#FF7675] text-white text-[10px] flex items-center justify-center font-black">
                  {reviewCount}
                </span>
              )}
            </button>

            <button
              onClick={() => {
                setActiveTab('kanban');
                speakChinese('查看分类看板');
              }}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black transition ${
                activeTab === 'kanban'
                  ? 'bg-white text-[#2D3436] shadow-xs'
                  : 'text-[#88A681] hover:text-[#2D3436]'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 text-[#27AE60]" />
              分类看板
              <span className="text-[10px] text-[#27AE60] bg-[#E9F7EF] px-2 py-0.5 rounded-md font-black border border-[#D5E8D4]">
                {memorizedCount} 牢记
              </span>
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
};

