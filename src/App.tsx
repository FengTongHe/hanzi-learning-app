import React, { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { DailyWorkflow } from './components/DailyWorkflow';
import { KanbanDashboard } from './components/KanbanDashboard';
import { HanziSearchModal } from './components/HanziSearchModal';
import { DashboardDataResponse, DailyTasksResponse } from './types';
import { RefreshCw } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<'daily' | 'kanban'>('daily');
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const [dailyData, setDailyData] = useState<DailyTasksResponse | null>(null);
  const [dashboardData, setDashboardData] = useState<DashboardDataResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Load all daily tasks & dashboard metrics from server API
  const loadData = async () => {
    try {
      const [dailyRes, dashRes] = await Promise.all([
        fetch('/api/daily-tasks'),
        fetch('/api/dashboard'),
      ]);

      const dailyJson = await dailyRes.json();
      const dashJson = await dashRes.json();

      setDailyData(dailyJson);
      setDashboardData(dashJson);
    } catch (e) {
      console.error('Failed to load application data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="min-h-screen bg-[#FDFCF0] text-[#2D3436] flex flex-col font-sans selection:bg-[#FFEAA7]">
      {/* Navigation Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        reviewCount={dailyData?.reviewQueue?.length || 0}
        memorizedCount={dashboardData?.stats?.memorizedCount || 0}
        onOpenSearch={() => setIsSearchOpen(true)}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 my-2">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-[#A09B8E]">
            <RefreshCw className="w-8 h-8 animate-spin text-[#88A681]" />
            <p className="text-sm font-black text-[#2D3436]">正在加载小狮子中文课...</p>
          </div>
        ) : (
          <>
            {activeTab === 'daily' && dailyData && (
              <DailyWorkflow
                reviewQueue={dailyData.reviewQueue || []}
                newQueue={dailyData.newQueue || []}
                stats={dailyData.stats}
                onTaskCompleted={loadData}
                currentPlanId={dailyData.currentPlanId}
              />
            )}

            {activeTab === 'kanban' && dashboardData && (
              <KanbanDashboard
                data={dashboardData}
                onRefresh={loadData}
              />
            )}
          </>
        )}
      </main>

      {/* Hanzi Search Modal */}
      <HanziSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onCharacterAdded={loadData}
      />

      {/* Footer */}
      <footer className="mt-auto border-t border-[#E9E5D4] py-4 bg-[#FDFCF0] text-center text-xs font-bold text-[#A09B8E]">
        <p>
          小狮子中文课 · Bento Grid 听写学习版 · 基于 Hanzi Writer & 开源词典词库
        </p>
      </footer>
    </div>
  );
}
