export type DirectionType = "cn_to_id" | "sz_to_hk" | "gba_ops";

export type RoleType = "manager" | "intern_talent" | "product_ops";

export interface CitationItem {
  id: string;
  sourceType: "zhihu" | "web";
  title: string;
  authorOrDomain: string;
  snippet: string;
  url: string;
  authorName?: string;
  voteUpCount?: number;
  commentCount?: number;
  authorityLevel?: string;
}

export interface GroundedPoint {
  text: string;
  // 支撑该观点的来源 id（ZH-1..ZH-5 / WEB-1..WEB-5）；无来源时省略。
  citationId?: string;
  // 来自该来源的一手引言（≤60 字）。
  quote?: string;
}

export interface FrictionPoint {
  title: string;
  explanation: string;
  severity: "high" | "medium";
  citationIds: string[];
}

export interface DiffHighlight {
  originalPhrase: string;
  calibratedPhrase: string;
  culturalReason: string;
  // true 表示 originalPhrase 不是用户原文的逐字子串，仅作常见直译示意。
  isExample?: boolean;
}

export interface ZhihuEcosystemDraft {
  postType: "question" | "experience_pin";
  suggestedTitle: string;
  bodyDraft: string;
  targetTopicTags: string[];
}

export interface RecipientSimulation {
  personaName: string;
  personaRole: string;
  surfaceReply: string;
  hiddenSubtext: string;
  alignmentStatus: "polite_resistance" | "cautious_openness" | "genuine_alignment";
  nextStepTip: string;
}

export interface CrossBayAnalysisResult {
  searchQueriesUsed: {
    zhihuQuery: string;
    webQuery: string;
  };
  realityGapScore: number;
  gapSummary: string;
  officialGlobalView: {
    summary: string;
    keyPoints: GroundedPoint[];
    citationIds: string[];
  };
  zhihuLivedReality: {
    summary: string;
    keyPoints: GroundedPoint[];
    citationIds: string[];
  };
  hiddenFrictions: FrictionPoint[];
  calibratedOutput: {
    targetLanguageLabel: string;
    finalMessage: string;
    diffHighlights: DiffHighlight[];
    actionChecklist: string[];
  };
  recipientSimulation?: RecipientSimulation;
  zhihuEcosystemDraft?: ZhihuEcosystemDraft;
  citations: CitationItem[];
  zhidaInsight?: string;
  regionLabel?: string;
  // 当用户输入是「提问/求助」而非草稿时，先给出的、基于检索事实的直接回答。
  directAnswer?: string;
  // 当用户输入是「待发送草稿」而非提问时，先给出的一句话「对方会怎么读」的解读。
  counterpartRead?: string;
  // 输入是否为「提问/求助」（而非待发送草稿），用于前端区分展示。
  asking?: boolean;
  // 模型判定：这句话是否已得体、可直接发送（无实质性风险）。
  lowRisk?: boolean;
}
