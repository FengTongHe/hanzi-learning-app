export type MemorizedStatus = 'memorized' | 'unmemorized' | 'new';

export interface HanziItem {
  id: string;
  char: string;
  pinyin: string;
  definition?: string;
  radical?: string;
  strokeCount?: number;
  memorizedStatus: MemorizedStatus;
  intervalDays: number;
  reviewCount: number;
  mistakeCount: number;
  lastReviewed?: string; // ISO String
  aiWord?: string;
  aiWordPinyin?: string;
  aiMeaning?: string;
  aiMeaningPinyin?: string;
  aiSentence?: string;
  aiSentencePinyin?: string;
  categoryTags?: string[];
  createdAt: string;
}

export interface DailyTasksResponse {
  reviewQueue: HanziItem[];
  newQueue: HanziItem[];
  stats: {
    total: number;
    memorized: number;
    unmemorized: number;
    new: number;
    todayReviewed: number;
  };
  currentPlanId?: number;
}

export interface GenerateSentenceRequest {
  char: string;
}

export interface GenerateSentenceResponse {
  word: string;
  wordPinyin: string;
  meaning?: string;
  meaningPinyin?: string;
  sentence: string;
  sentencePinyin: string;
}

export interface SubmitResultRequest {
  char: string;
  result: 'correct' | 'wrong';
  mistakesInQuiz?: number;
}

export interface SubmitResultResponse {
  success: boolean;
  item: HanziItem;
  stats: {
    total: number;
    memorized: number;
    unmemorized: number;
    new: number;
    todayReviewed: number;
  };
}

export interface PlanProgressInfo {
  planId: number;
  completedCount: number;
  totalCount: number;
}

export interface DashboardDataResponse {
  memorized: HanziItem[];
  unmemorized: HanziItem[];
  newWords: HanziItem[];
  stats: {
    total: number;
    memorizedCount: number;
    unmemorizedCount: number;
    newCount: number;
    memorizedRate: number;
  };
  currentPlanId?: number;
  planProgress?: PlanProgressInfo[];
}
