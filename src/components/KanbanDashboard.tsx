import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Plus,
  Volume2,
  Sparkles,
  Trash2,
  RotateCcw,
  Search,
  Filter,
} from 'lucide-react';
import { DashboardDataResponse, HanziItem, MemorizedStatus } from '../types';
import { speakChinese } from '../utils/speech';

interface KanbanDashboardProps {
  data: DashboardDataResponse;
  onRefresh: () => void;
  onSelectCharacterForPractice?: (char: string) => void;
}

export const KanbanDashboard: React.FC<KanbanDashboardProps> = ({
  data,
  onRefresh,
  onSelectCharacterForPractice,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChar, setSelectedChar] = useState<HanziItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // New character form state
  const [newCharInput, setNewCharInput] = useState('');
  const [newPinyinInput, setNewPinyinInput] = useState('');
  const [newRadicalInput, setNewRadicalInput] = useState('');
  const [addingLoading, setAddingLoading] = useState(false);

  const { memorized, unmemorized, newWords, stats, currentPlanId, planProgress } = data;

  const handleSelectPlan = async (planId: number) => {
    try {
      await fetch('/api/select-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      });
      onRefresh();
    } catch (e) {
      console.error('Failed to select plan:', e);
    }
  };

  const planProgressList = planProgress || [];

  const filterItems = (list: HanziItem[]) => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.trim().toLowerCase();
    return list.filter(
      (item) =>
        item.char.includes(q) ||
        item.pinyin.toLowerCase().includes(q) ||
        (item.aiWord && item.aiWord.includes(q))
    );
  };

  const handleUpdateStatus = async (char: string, newStatus: MemorizedStatus) => {
    try {
      await fetch('/api/update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ char, status: newStatus }),
      });
      onRefresh();
      if (selectedChar && selectedChar.char === char) {
        setSelectedChar({ ...selectedChar, memorizedStatus: newStatus });
      }
    } catch (e) {
      console.error('Failed to update status:', e);
    }
  };

  const handleAddCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCharInput.trim()) return;

    setAddingLoading(true);
    try {
      const res = await fetch('/api/add-character', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          char: newCharInput.trim(),
          pinyin: newPinyinInput.trim(),
          radical: newRadicalInput.trim() || '常用',
        }),
      });
      const result = await res.json();
      if (result.success) {
        setShowAddModal(false);
        setNewCharInput('');
        setNewPinyinInput('');
        setNewRadicalInput('');
        onRefresh();
      }
    } catch (err) {
      console.error('Failed to add character:', err);
    } finally {
      setAddingLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Top Metrics Cards (Bento Style) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Metric 1: Total */}
        <div className="bg-white rounded-[24px] p-5 border-2 border-[#E9E5D4] shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F0EEE2] text-[#2D3436] flex items-center justify-center font-black">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-[#A09B8E] font-bold">字库总数</div>
            <div className="text-2xl font-black text-[#2D3436]">{stats.total} 字</div>
          </div>
        </div>

        {/* Metric 2: Memorized */}
        <div className="bg-[#E9F7EF] rounded-[24px] p-5 border-2 border-[#D5E8D4] shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#27AE60] text-white flex items-center justify-center font-black shadow-xs">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-[#27AE60] font-bold">已记住 (听写全对)</div>
            <div className="text-2xl font-black text-[#27AE60]">
              {stats.memorizedCount} 字 <span className="text-xs font-black text-[#27AE60]/80">({stats.memorizedRate}%)</span>
            </div>
          </div>
        </div>

        {/* Metric 3: Unmemorized */}
        <div className="bg-[#FFF5F5] rounded-[24px] p-5 border-2 border-[#FFD8D8] shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FF7675] text-white flex items-center justify-center font-black shadow-xs">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-[#FF7675] font-bold">没记住 (待巩固)</div>
            <div className="text-2xl font-black text-[#FF7675]">{stats.unmemorizedCount} 字</div>
          </div>
        </div>

        {/* Metric 4: New Words */}
        <div className="bg-[#FFF9E6] rounded-[24px] p-5 border-2 border-[#F3E1A0] shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F1C40F] text-white flex items-center justify-center font-black shadow-xs">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-[#E67E22] font-bold">生字池 (待解锁)</div>
            <div className="text-2xl font-black text-[#D35400]">{stats.newCount} 字</div>
          </div>
        </div>
      </div>

      {/* 100 Study Plans Progress Dashboard */}
      <div className="bg-white rounded-[28px] p-6 border-4 border-[#E9E5D4] shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#FFD23F] flex items-center justify-center text-lg shadow-2xs">📅</span>
            <div>
              <h3 className="text-base font-black text-[#2D3436]">汉字学习计划进度看板 (2000 常用字分为 100 个计划)</h3>
              <p className="text-xs text-[#A09B8E] font-medium">点击任意计划切换当前学习内容，每个计划包含 20 个汉字</p>
            </div>
          </div>
          <span className="bg-[#E9F7EF] text-[#27AE60] font-black text-xs px-3 py-1.5 rounded-xl border border-[#D5E8D4] self-start sm:self-auto">
            当前选中：计划 {currentPlanId || 1}
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-10 gap-2 max-h-[220px] overflow-y-auto pr-2 custom-scrollbar">
          {planProgressList.map((plan) => {
            const isCurrent = plan.planId === currentPlanId;
            const isCompleted = plan.completedCount === plan.totalCount;
            const hasStarted = plan.completedCount > 0;

            let bgClass = "bg-[#FDFCF0] hover:bg-[#F0EEE2] text-[#2D3436] border-[#E9E5D4]";
            if (isCompleted) {
              bgClass = "bg-[#E9F7EF] hover:bg-[#D5E8D4] text-[#27AE60] border-[#D5E8D4]";
            } else if (hasStarted) {
              bgClass = "bg-[#FFF9E6] hover:bg-[#F3E1A0]/60 text-[#D35400] border-[#F3E1A0]";
            }

            return (
              <button
                key={plan.planId}
                onClick={() => handleSelectPlan(plan.planId)}
                className={`relative p-2.5 rounded-xl border flex flex-col items-center justify-center transition active:scale-95 text-center ${bgClass} ${
                  isCurrent ? 'ring-4 ring-[#FFD23F] border-transparent shadow-xs scale-98' : ''
                }`}
                title={`计划 ${plan.planId}: ${plan.completedCount}/${plan.totalCount} 掌握`}
              >
                <span className="text-[10px] font-black leading-none">P{plan.planId}</span>
                <span className="text-[9px] font-bold mt-1 text-opacity-80">
                  {plan.completedCount}/{plan.totalCount}
                </span>
                
                {/* Progress bar inside button */}
                <div className="w-full h-1 bg-black/5 rounded-full overflow-hidden mt-1.5">
                  <div
                    className={`h-full rounded-full ${
                      isCompleted ? 'bg-[#27AE60]' : hasStarted ? 'bg-[#E67E22]' : 'bg-[#A09B8E]'
                    }`}
                    style={{
                      width: `${(plan.completedCount / plan.totalCount) * 100}%`
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Control Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white rounded-2xl p-4 border-2 border-[#E9E5D4] shadow-2xs">
        {/* Search */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A09B8E]" />
          <input
            type="text"
            placeholder="搜索汉字或拼音..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FDFCF0] border border-[#E9E5D4] text-xs font-bold text-[#2D3436] focus:outline-none focus:ring-2 focus:ring-[#F1C40F]"
          />
        </div>

        {/* Add Character button */}
        <button
          onClick={() => setShowAddModal(true)}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#F1C40F] hover:bg-[#e0b60d] text-white font-extrabold text-xs shadow-xs active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          录入生字 / 自定义字表
        </button>
      </div>

      {/* 3-Column Kanban Board (Bento Columns) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Column 1: 已记住 (Memorized) */}
        <div className="bg-[#E9F7EF] rounded-[28px] p-5 border-2 border-[#D5E8D4] flex flex-col space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#D5E8D4]">
            <h3 className="font-black text-[#27AE60] flex items-center gap-2 text-base">
              <CheckCircle2 className="w-5 h-5 text-[#27AE60]" />
              已记住 ({filterItems(memorized).length})
            </h3>
            <span className="text-[11px] font-black text-[#27AE60] bg-white px-3 py-1 rounded-full border border-[#D5E8D4]">
              听写合格
            </span>
          </div>

          <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
            {filterItems(memorized).length === 0 ? (
              <p className="text-center text-xs text-[#A09B8E] py-8 font-bold">暂无已记牢的汉字，快去完成听写吧！</p>
            ) : (
              filterItems(memorized).map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedChar(item)}
                  className="bg-white rounded-2xl p-3.5 border border-[#D5E8D4] shadow-2xs hover:shadow-xs transition cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#E9F7EF] border border-[#27AE60]/30 text-[#27AE60] font-black text-2xl flex items-center justify-center">
                      {item.char}
                    </div>
                    <div>
                      <div className="font-mono text-xs font-black text-[#2D3436]">{item.pinyin}</div>
                      <div className="text-[11px] text-[#88A681] font-bold">词: {item.aiWord || `${item.char}字`}</div>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleUpdateStatus(item.char, 'unmemorized');
                    }}
                    className="opacity-0 group-hover:opacity-100 text-[11px] font-black text-[#FF7675] hover:underline px-2.5 py-1 rounded-lg bg-[#FF7675]/10 border border-[#FF7675]/20"
                  >
                    重置为未记住
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Column 2: 没记住 (Unmemorized) */}
        <div className="bg-[#FFF5F5] rounded-[28px] p-5 border-2 border-[#FFD8D8] flex flex-col space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#FFD8D8]">
            <h3 className="font-black text-[#FF7675] flex items-center gap-2 text-base">
              <AlertCircle className="w-5 h-5 text-[#FF7675]" />
              没记住 / 待巩固 ({filterItems(unmemorized).length})
            </h3>
            <span className="text-[11px] font-black text-[#FF7675] bg-white px-3 py-1 rounded-full border border-[#FFD8D8]">
              听写优先
            </span>
          </div>

          <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
            {filterItems(unmemorized).length === 0 ? (
              <p className="text-center text-xs text-[#A09B8E] py-8 font-bold">真棒！当前待复习池为空 🎉</p>
            ) : (
              filterItems(unmemorized).map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedChar(item)}
                  className="bg-white rounded-2xl p-3.5 border border-[#FFD8D8] shadow-2xs hover:shadow-xs transition cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#FFF5F5] border border-[#FF7675]/30 text-[#FF7675] font-black text-2xl flex items-center justify-center">
                      {item.char}
                    </div>
                    <div>
                      <div className="font-mono text-xs font-black text-[#2D3436]">{item.pinyin}</div>
                      <div className="text-[11px] text-[#FF7675] font-bold">错笔: {item.mistakeCount}次</div>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleUpdateStatus(item.char, 'memorized');
                    }}
                    className="opacity-0 group-hover:opacity-100 text-[11px] font-black text-[#27AE60] hover:underline px-2.5 py-1 rounded-lg bg-[#27AE60]/10 border border-[#27AE60]/20"
                  >
                    标记为已记住
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Column 3: 生字 (New Words) */}
        <div className="bg-[#FFF9E6] rounded-[28px] p-5 border-2 border-[#F3E1A0] flex flex-col space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#F3E1A0]">
            <h3 className="font-black text-[#D35400] flex items-center gap-2 text-base">
              <Sparkles className="w-5 h-5 text-[#F1C40F]" />
              生字池 ({filterItems(newWords).length})
            </h3>
            <span className="text-[11px] font-black text-[#D35400] bg-white px-3 py-1 rounded-full border border-[#F3E1A0]">
              待解锁
            </span>
          </div>

          <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
            {filterItems(newWords).length === 0 ? (
              <p className="text-center text-xs text-[#A09B8E] py-8 font-bold">生字池已学完，可点击上方录入新字！</p>
            ) : (
              filterItems(newWords).map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedChar(item)}
                  className="bg-white rounded-2xl p-3.5 border border-[#F3E1A0] shadow-2xs hover:shadow-xs transition cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#FFF9E6] border border-[#F1C40F]/40 text-[#D35400] font-black text-2xl flex items-center justify-center">
                      {item.char}
                    </div>
                    <div>
                      <div className="font-mono text-xs font-black text-[#2D3436]">{item.pinyin}</div>
                      <div className="text-[11px] text-[#A09B8E] font-bold">词: {item.aiWord || `${item.char}字`}</div>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleUpdateStatus(item.char, 'unmemorized');
                    }}
                    className="opacity-0 group-hover:opacity-100 text-[11px] font-black text-[#FF7675] hover:underline px-2.5 py-1 rounded-lg bg-[#FF7675]/10 border border-[#FF7675]/20"
                  >
                    加入复习
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Modal: Add Custom Character */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-[#2D3436]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] p-6 max-w-md w-full shadow-xl space-y-4 border-4 border-[#E9E5D4] animate-in fade-in zoom-in duration-200">
            <h3 className="text-xl font-black text-[#2D3436] flex items-center gap-2">
              <Plus className="w-5 h-5 text-[#F1C40F]" />
              录入新的生字
            </h3>
            <p className="text-xs text-[#A09B8E] font-bold">
              录入汉字后，系统将自动生成拼音并利用 AI 结合生字生成儿童例句。
            </p>

            <form onSubmit={handleAddCharacter} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#2D3436] mb-1">汉字 (单个字)</label>
                <input
                  type="text"
                  maxLength={1}
                  required
                  placeholder="例如: 猫"
                  value={newCharInput}
                  onChange={(e) => setNewCharInput(e.target.value)}
                  className="w-full text-center text-3xl font-black p-3 bg-[#FFF9E6] border-2 border-[#F3E1A0] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F1C40F] text-[#2D3436]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#2D3436] mb-1">拼音 (选填)</label>
                  <input
                    type="text"
                    placeholder="māo"
                    value={newPinyinInput}
                    onChange={(e) => setNewPinyinInput(e.target.value)}
                    className="w-full p-2.5 bg-[#FDFCF0] border border-[#E9E5D4] rounded-xl text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#F1C40F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#2D3436] mb-1">偏旁/标签 (选填)</label>
                  <input
                    type="text"
                    placeholder="犭"
                    value={newRadicalInput}
                    onChange={(e) => setNewRadicalInput(e.target.value)}
                    className="w-full p-2.5 bg-[#FDFCF0] border border-[#E9E5D4] rounded-xl text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#F1C40F]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-extrabold text-[#A09B8E] hover:bg-[#F0EEE2] rounded-xl transition"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={addingLoading}
                  className="px-5 py-2.5 bg-[#F1C40F] hover:bg-[#e0b60d] text-white font-extrabold text-xs rounded-xl shadow-xs transition disabled:opacity-50"
                >
                  {addingLoading ? '添加中...' : '确认添加生字'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: View Character Detail */}
      {selectedChar && (
        <div className="fixed inset-0 z-50 bg-[#2D3436]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] p-6 max-w-lg w-full shadow-xl space-y-4 border-4 border-[#E9E5D4] relative animate-in fade-in zoom-in duration-200">
            <button
              onClick={() => setSelectedChar(null)}
              className="absolute top-4 right-4 text-[#A09B8E] hover:text-[#2D3436] p-1 font-black text-lg"
            >
              ✕
            </button>

            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#FFF9E6] text-[#D35400] border-2 border-[#F3E1A0] font-black text-4xl flex items-center justify-center">
                {selectedChar.char}
              </div>
              <div>
                <div className="text-xl font-black text-[#2D3436] font-mono">
                  {selectedChar.pinyin}
                </div>
                <div className="text-xs text-[#A09B8E] mt-0.5 font-bold">
                  状态:{' '}
                  <span className="font-extrabold text-[#D35400]">
                    {selectedChar.memorizedStatus === 'memorized'
                      ? '已记住'
                      : selectedChar.memorizedStatus === 'unmemorized'
                      ? '没记住/待巩固'
                      : '生字'}
                  </span>
                </div>
              </div>
            </div>

            {/* AI Word, Meaning and Sentence */}
            <div className="bg-[#E9F7EF] p-4 rounded-2xl border border-[#D5E8D4] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#27AE60]">AI 词组: {selectedChar.aiWord || `${selectedChar.char}字`}</span>
                <button
                  onClick={() => speakChinese(`${selectedChar.char}，${selectedChar.aiWord || ''}`)}
                  className="p-1.5 rounded-lg bg-white text-[#27AE60] shadow-2xs hover:bg-[#D5E8D4] transition"
                  title="朗读词组"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>

              {selectedChar.aiMeaning && (
                <div className="flex items-start justify-between gap-2 pt-2 border-t border-[#D5E8D4]/60">
                  <div className="text-xs text-[#2D3436]">
                    <span className="font-extrabold text-[#27AE60] block mb-0.5">字义解释:</span>
                    <p className="font-bold leading-relaxed">{selectedChar.aiMeaning}</p>
                  </div>
                  <button
                    onClick={() => speakChinese(selectedChar.aiMeaning!)}
                    className="p-1.5 rounded-lg bg-white text-[#27AE60] shadow-2xs hover:bg-[#D5E8D4] transition shrink-0 mt-0.5"
                    title="朗读字义"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="flex items-start justify-between gap-2 pt-2 border-t border-[#D5E8D4]/60">
                <div className="text-xs text-[#2D3436]">
                  <span className="font-extrabold text-[#27AE60] block mb-0.5">儿童造句:</span>
                  <p className="font-bold leading-relaxed">“{selectedChar.aiSentence || '暂无例句'}”</p>
                </div>
                {selectedChar.aiSentence && (
                  <button
                    onClick={() => speakChinese(selectedChar.aiSentence!)}
                    className="p-1.5 rounded-lg bg-white text-[#27AE60] shadow-2xs hover:bg-[#D5E8D4] transition shrink-0 mt-0.5"
                    title="朗读例句"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E9E5D4]">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleUpdateStatus(selectedChar.char, 'memorized')}
                  className="px-3.5 py-2 bg-[#E9F7EF] text-[#27AE60] border border-[#D5E8D4] rounded-xl text-xs font-black hover:bg-[#D5E8D4]"
                >
                  设为已记住
                </button>
                <button
                  onClick={() => handleUpdateStatus(selectedChar.char, 'unmemorized')}
                  className="px-3.5 py-2 bg-[#FFF5F5] text-[#FF7675] border border-[#FFD8D8] rounded-xl text-xs font-black hover:bg-[#FFD8D8]"
                >
                  设为没记住
                </button>
              </div>

              <button
                onClick={() => setSelectedChar(null)}
                className="px-4 py-2 bg-[#F0EEE2] text-[#2D3436] rounded-xl text-xs font-black hover:bg-[#E9E5D4]"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

};
