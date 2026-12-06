import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type {
  CitationItem,
  CrossBayAnalysisResult,
  DirectionType,
  RoleType,
} from "@/types/crossbay";
import { getScenario } from "@/lib/seedData";
import { enqueueLlm } from "@/lib/llmQueue";

export const maxDuration = 60;

interface AnalyzeBody {
  text?: string;
  direction?: DirectionType;
  role?: RoleType;
  presetId?: string;
  regionContext?: string;
}

const ROLE_LABEL: Record<RoleType, string> = {
  manager: "出海管理者",
  intern_talent: "跨境求职/实习生",
  product_ops: "产品与本地化运营",
};

// 对方（counterpart）的角色标签，避免镜像成用户自己的角色。
const COUNTERPART_ROLE: Record<RoleType, string> = {
  manager: "海外/本地团队负责人",
  intern_talent: "海外/港澳面试官或带教主管",
  product_ops: "本地化/合规对接人",
};

// --- 安全解析（永不因未知/空字符串抛错，也绝不拿原始用户字符串去索引枚举） ---

const DIRECTION_KEYS: DirectionType[] = ["cn_to_id", "sz_to_hk", "gba_ops"];
const ROLE_KEYS: RoleType[] = ["manager", "intern_talent", "product_ops"];

function safeDirection(v: unknown): DirectionType {
  return DIRECTION_KEYS.includes(v as DirectionType) ? (v as DirectionType) : "cn_to_id";
}

function safeRole(v: unknown): RoleType {
  return ROLE_KEYS.includes(v as RoleType) ? (v as RoleType) : "manager";
}

// 从消息文本里尽量推断对方地区（常见国家/地区关键词）。
const REGION_HINTS: Array<[RegExp, string]> = [
  [/新加坡|singapore/i, "新加坡"],
  [/日方|日企|日本|东京|japan|tokyo/i, "日本"],
  [/德方|德国|柏林|german|germany|berlin/i, "德国"],
  [/法国|巴黎|france|paris/i, "法国"],
  [/英国|伦敦|uk\b|united\s?kingdom|britain|london/i, "英国"],
  [/美国|美方|硅谷|america|usa|us\b/i, "美国"],
  [/巴西|圣保罗|brazil/i, "巴西"],
  [/印尼|雅加达|indonesia|jakarta/i, "印尼/东南亚"],
  [/迪拜|阿联酋|中东|沙特|dubai|uae|middle\s?east/i, "阿联酋/中东"],
  [/香港|hong\s?kong|\bhk\b/i, "香港"],
  [/澳门|macau|macao/i, "澳门"],
  [/台湾|台北|taiwan/i, "台湾"],
  [/韩国|首尔|korea|seoul/i, "韩国"],
  [/印度|india/i, "印度"],
  [/越南|vietnam/i, "越南"],
  [/泰国|曼谷|thailand|bangkok/i, "泰国"],
  [/马来|吉隆坡|malaysia/i, "马来西亚"],
  [/非洲|南非|尼日利亚|肯尼亚|africa|nigeria|kenya/i, "非洲"],
];

function inferRegionFromText(text: string): string | null {
  for (const [re, label] of REGION_HINTS) {
    if (re.test(text)) return label;
  }
  return null;
}

// 未指定地区时的兜底标签（不再静默默认到印尼）。
const UNSPECIFIED_REGION = "未指定地区 · 按通用跨境场景分析";

// 地区英文名查找表（用于构建英文检索词），命中不到则回退到用户原文。
const REGION_EN: Record<string, string> = {
  新加坡: "Singapore",
  日本: "Japan",
  德国: "Germany",
  法国: "France",
  英国: "United Kingdom",
  美国: "United States",
  巴西: "Brazil",
  "印尼/东南亚": "Indonesia / Southeast Asia",
  "阿联酋/中东": "UAE / Middle East",
  香港: "Hong Kong",
  澳门: "Macau",
  台湾: "Taiwan",
  韩国: "South Korea",
  印度: "India",
  越南: "Vietnam",
  泰国: "Thailand",
  马来西亚: "Malaysia",
  非洲: "Africa",
};

// 校验用户填写的地区：去空格、截断 30 字符、忽略不含任何字母的输入。
function validateRegion(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const capped = trimmed.slice(0, 30);
  if (!/\p{L}/u.test(capped)) return null;
  return capped;
}

// 对方地区/文化背景：优先用户输入（校验后），为空则从消息推断，再无则返回通用标签。
function resolveRegion(regionContext: string | undefined, text: string): string {
  const validated = validateRegion(regionContext ?? "");
  if (validated) return validated;
  const inferred = inferRegionFromText(text);
  if (inferred) return inferred;
  return UNSPECIFIED_REGION;
}

// 检索词用的中文地区名（未指定时用通用「跨境」）。
function regionZhName(region: string): string {
  return region === UNSPECIFIED_REGION ? "跨境" : region;
}

// 检索词用的英文地区名。
function regionEnName(region: string): string {
  if (region === UNSPECIFIED_REGION) return "cross-border";
  return REGION_EN[region] ?? region;
}

// 地区 → 目标语言（在给出/推断出地区时，用它替代方向默认语言）。
const REGION_LANG: Record<string, string> = {
  新加坡: "英语（Singapore English）",
  日本: "日语或商务英语",
  德国: "德语或商务英语",
  法国: "法语或商务英语",
  英国: "英语",
  美国: "英语",
  巴西: "葡萄牙语或英语",
  "印尼/东南亚": "英语（含本地敬称）",
  "阿联酋/中东": "英语（国际商务英语）",
  香港: "粤语或英语",
  澳门: "粤语或英语",
  台湾: "繁体中文/国语",
  韩国: "韩语或英语",
  印度: "英语",
  越南: "越南语或英语",
  泰国: "泰语或英语",
  马来西亚: "马来语或英语",
  非洲: "英语或法语",
};

function regionLanguage(region: string): string {
  return REGION_LANG[region] ?? "英语（通用商务英语）";
}

// 从消息文本推断双方关系（带方向箭头、上下级、客户、面试等）。
function inferRelationship(text: string, role: RoleType): string {
  const arrow = text.match(/([^，。；;\n]{2,24})\s*(?:→|->|=>|—>)\s*([^，。；;\n]{2,24})/);
  if (arrow) return `${arrow[1].trim()} → ${arrow[2].trim()}`;
  const t = text.toLowerCase();
  if (/老板|上级|主管|领导|汇报|boss|manager|supervisor/.test(t)) return "下属 → 上级";
  if (/客户|client|customer/.test(t)) return "服务方 → 客户";
  if (/面试|求职|实习|入职|interview|intern|onboard/.test(t)) return "求职者 → 面试官/带教";
  if (/团队|同事|合作|team|colleague/.test(t)) return "同事/合作伙伴";
  return `${ROLE_LABEL[role]} → ${COUNTERPART_ROLE[role]}`;
}

// 双语主题关键词对 [中文, 英文]，用于从整段消息中抽取「话题关键词」（而非从开头截断）。
const TOPIC_PAIRS: Array<[string, string]> = [
  ["死线", "deadline"],
  ["催办", "follow-up"],
  ["加薪", "raise"],
  ["涨薪", "raise"],
  ["谈薪", "salary"],
  ["薪资", "salary"],
  ["绩效", "performance"],
  ["考核", "review"],
  ["汇报", "reporting"],
  ["邮件", "email"],
  ["合同", "contract"],
  ["灰度", "canary rollout"],
  ["合规", "compliance"],
  ["审批", "approval"],
  ["上线", "launch"],
  ["需求", "requirements"],
  ["反馈", "feedback"],
  ["面试", "interview"],
  ["实习", "internship"],
  ["入职", "onboarding"],
  ["离职", "resignation"],
  ["谈判", "negotiation"],
  ["报价", "pricing"],
  ["分销", "distribution"],
  ["经销商", "distributor"],
  ["付款", "payment"],
  ["账期", "payment terms"],
  ["物流", "logistics"],
  ["清关", "customs clearance"],
  ["团队", "team"],
  ["对齐", "alignment"],
  ["排期", "schedule"],
  ["进度", "progress"],
  ["阻塞", "blocker"],
  ["卡点", "blocker"],
  ["协作", "collaboration"],
  ["沟通", "communication"],
  ["跨文化", "cross-cultural"],
  ["会议", "meeting"],
  ["礼物", "gift"],
  ["道歉", "apology"],
  ["上报", "escalation"],
  ["升职", "promotion"],
  ["外派", "expat assignment"],
  ["安排", "scheduling"],
];

// 抽取 3-5 个主题关键词，分别返回中文（用于知乎检索）与英文（用于全网检索）。
function extractKeywords(text: string, max = 5): { zh: string; en: string } {
  const lower = text.toLowerCase();
  const zh: string[] = [];
  const en: string[] = [];
  const seenZh = new Set<string>();
  const seenEn = new Set<string>();
  for (const [z, e] of TOPIC_PAIRS) {
    if (lower.includes(z) || lower.includes(e)) {
      if (!seenZh.has(z)) {
        seenZh.add(z);
        zh.push(z);
      }
      if (!seenEn.has(e)) {
        seenEn.add(e);
        en.push(e);
      }
      if (zh.length >= max && en.length >= max) break;
    }
  }
  return { zh: zh.slice(0, max).join(" "), en: en.slice(0, max).join(" ") };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- 相关性判定（越界/无关输入直接给出引导，而非伪造诊断） ---

function isOutOfScope(text: string): boolean {
  const t = text.toLowerCase();
  // 若输入主要是英文字母（拉丁字符），跳过中文场景判断，默认视为职场相关。
  const latin = (t.match(/[a-z]/g) || []).length;
  const total = t.replace(/\s/g, "").length;
  if (total > 0 && latin / total > 0.5) return false;
  const relevant = [
    "跨境", "出海", "香港", "印尼", "东南亚", "湾区", "深港", "深圳", "港澳", "海外",
    "同事", "团队", "老板", "主管", "领导", "客户", "合作", "沟通", "会议", "邮件",
    "汇报", "催", "死线", "deadline", "上线", "合规", "面试", "实习", "入职", "求职",
    "职场", "跨文化", "考核", "kpi", "灰度", "审批", "谈判", "对接", "外派", "涨薪", "加薪",
    "boss", "team", "colleague", "manager", "meeting", "email", "interview", "intern",
    "cross-border", "oversea", "onboard", "compliance", "workplace", "counterpart",
    "schedule", "client", "confirm", "escalate", "escalation", "feedback", "apology",
    "apologize", "request", "raise", "salary", "gift", "draft", "follow-up", "follow up",
    "deadline", "project", "delivery", "stakeholder", "review", "approval", "budget",
    "report", "vendor", "supplier", "negotiation",
  ];
  return !relevant.some((k) => t.includes(k));
}

// 从 "[ZH-2]" / "WEB-3" 里取出数字序号，用于按位置重映射引用 ID。
function citationIndex(id: string): number {
  const m = id.match(/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : 1;
}

// --- LLM synthesis (OpenAI-compatible) ---

function extractJson(raw: string): unknown | null {
  let s = raw.trim();
  // 去掉 Markdown 代码块围栏（```json ... ```）。
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    return null;
  }
}

// 判断输入是「提问/求助」还是「待发送的草稿」。
function isQuestion(text: string): boolean {
  const t = text.trim();
  // 疑问句尾：？/ ? / 吗 / 呢 / 么
  if (/[？?]$/.test(t)) return true;
  if (/(吗|呢|么)[！!。.]?$/.test(t)) return true;
  // 疑问词（中文 + 英文），位置不限于句首。
  return /(怎么|如何|为什么|为何|什么|怎样|怎么办|该不该|要不要|能不能|是否|咋|多少|哪些|有没有|求教|请教|请问|how|what|why|should|can|could|would|does|is\s+it|do\s+i)/i.test(t);
}

interface LlmProvider {
  key: string;
  baseUrl: string;
  model: string;
  // 知乎直答需要在请求头附加 X-Request-Timestamp。
  needsTimestamp?: boolean;
}

function llmConfig(): LlmProvider | null {
  // 1) 明确配置的 LLM_API_KEY（OpenAI 兼容）。
  if (process.env.LLM_API_KEY) {
    return {
      key: process.env.LLM_API_KEY,
      baseUrl: process.env.LLM_BASE_URL || "https://api.openai.com/v1",
      model: process.env.LLM_MODEL || "gpt-4o-mini",
    };
  }

  // 2) 知乎直答（Zhida）——纯知乎 API，无需额外 LLM Key。
  // 可选模型：zhida-fast-1p5 / zhida-thinking-1p5 / zhida-agent。
  if (process.env.ZHIHU_ACCESS_SECRET) {
    return {
      key: process.env.ZHIHU_ACCESS_SECRET,
      baseUrl: "https://developer.zhihu.com/v1",
      model: process.env.ZHIHU_ZHIDA_MODEL || "zhida-fast-1p5",
      needsTimestamp: true,
    };
  }

  // 3) 兼容历史环境变量（OpenAI / DeepSeek / Gemini）。
  if (process.env.OPENAI_API_KEY) {
    return {
      key: process.env.OPENAI_API_KEY,
      baseUrl: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    };
  }
  if (process.env.GEMINI_API_KEY) {
    return {
      key: process.env.GEMINI_API_KEY,
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      model: process.env.GEMINI_MODEL || "gemini-2.0-flash",
    };
  }

  return null;
}

// 一次 chat/completions 调用：只返回模型文本或 null，失败时把 Zhihu 返回的错误体打到日志。
async function callChatCompletions(
  config: LlmProvider,
  messages: Array<{ role: string; content: string }>,
  temperature: number,
  timeoutMs: number,
): Promise<string | null> {
  const { key, baseUrl, model, needsTimestamp } = config;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${key}`,
  };
  if (needsTimestamp) {
    headers["X-Request-Timestamp"] = Math.floor(Date.now() / 1000).toString();
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages,
        temperature,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error(
        `[zhihu:${model}] non-ok ${res.status} ${errBody.slice(0, 600)}`,
      );
      return null;
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      console.error(`[zhihu:${model}] empty content`, JSON.stringify(data).slice(0, 300));
      return null;
    }
    return content;
  } catch (err) {
    clearTimeout(timeout);
    console.error(`[zhihu:${model}] call error`, err);
    return null;
  }
}

function formatSearchHits(hits: CitationItem[], label: string): string {
  if (!hits.length) return `${label}：无（未接入或未命中）。`;
  return `${label}：\n${hits
    .map((h, i) => {
      const meta = [
        h.authorName ?? h.authorOrDomain,
        h.voteUpCount != null ? `赞同 ${h.voteUpCount}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      return `${i + 1}. [${h.sourceType === "zhihu" ? "ZH" : "WEB"}] ${h.title}${
        meta ? `（${meta}）` : ""
      } — ${h.snippet}`;
    })
    .join("\n")}`;
}

interface PreprocessResult {
  regionZh: string;
  regionEn: string;
  relationship: string;
  zhihuQuery: string;
  webQuery: string;
  inScope: boolean;
}

// 检索前的一次「意图解析」快调用：一次拿到地区、关系、检索词与相关性判定（6s 超时）。
async function preprocessWithLLM(
  text: string,
  regionContext: string | undefined,
): Promise<PreprocessResult | null> {
  const config = llmConfig();
  if (!config) return null;

  const system =
    "你是跨文化沟通意图解析器。根据用户消息与可选地区，输出严格 JSON（不要 Markdown、不要额外文字），字段：regionZh（对方地区中文名；未指定则返回「未指定地区 · 按通用跨境场景分析」）、regionEn（英文名；未指定则返回 cross-border）、relationship（双方关系，如「下属 → 上级」「服务方 → 客户」）、zhihuQuery（简短中文检索词，3-5 个关键词）、webQuery（简短英文检索词，3-5 个关键词）、inScope（布尔，是否属于跨境/职场沟通话题）。";

  const user = `用户填写的地区（可空）：${regionContext ?? ""}\n用户消息：\n${text}\n\n请输出 JSON。`;

  try {
    const content = await enqueueLlm(() =>
      callChatCompletions(
        config,
        [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        0.2,
        6_000,
      ),
    );
    if (!content) return null;
    const parsed = extractJson(content);
    if (!parsed || typeof parsed !== "object") return null;
    const p = parsed as Record<string, unknown>;
    const fallbackQ = deriveQueries(text, UNSPECIFIED_REGION);
    return {
      regionZh:
        typeof p.regionZh === "string" && p.regionZh ? p.regionZh : UNSPECIFIED_REGION,
      regionEn:
        typeof p.regionEn === "string" && p.regionEn ? p.regionEn : "cross-border",
      relationship:
        typeof p.relationship === "string" && p.relationship
          ? p.relationship
          : "本地对接人",
      zhihuQuery:
        typeof p.zhihuQuery === "string" && p.zhihuQuery
          ? p.zhihuQuery
          : fallbackQ.zhihuQuery,
      webQuery:
        typeof p.webQuery === "string" && p.webQuery ? p.webQuery : fallbackQ.webQuery,
      inScope: typeof p.inScope === "boolean" ? p.inScope : true,
    };
  } catch {
    return null;
  }
}

// 快调用失败时，用本地规则兜底复现同样的字段。
function preprocessFallback(
  text: string,
  regionContext: string | undefined,
  role: RoleType,
): PreprocessResult {
  const regionZh = resolveRegion(regionContext, text);
  const q = deriveQueries(text, regionZh);
  return {
    regionZh,
    regionEn:
      regionZh === UNSPECIFIED_REGION ? "cross-border" : REGION_EN[regionZh] ?? regionZh,
    relationship: inferRelationship(text, role),
    zhihuQuery: q.zhihuQuery,
    webQuery: q.webQuery,
    inScope: !isOutOfScope(text),
  };
}

async function synthesizeWithLLM(
  text: string,
  role: RoleType,
  regionLabel: string,
  relationship: string,
  webHits: CitationItem[] = [],
  zhihuHits: CitationItem[] = [],
): Promise<CrossBayAnalysisResult | null> {
  const config = llmConfig();
  if (!config) return null;

  const hasRegion = regionLabel !== UNSPECIFIED_REGION;
  const targetLang = hasRegion ? regionLanguage(regionLabel) : "英语（由模型按对方地区判断）";
  const asking = isQuestion(text);

  const system =
    "你是一名跨文化职场沟通诊断引擎。请把用户输入分解为「知乎检索词」和「全网检索词」，并输出一个严格的 JSON 对象（不要 Markdown、不要额外文字）。字段必须包含：directAnswer, searchQueriesUsed{zhihuQuery,webQuery}, realityGapScore(0-100), gapSummary, officialGlobalView{summary,keyPoints[],citationIds[]}, zhihuLivedReality{summary,keyPoints[],citationIds[]}, hiddenFrictions[{title,explanation,severity,citationIds[]}], calibratedOutput{targetLanguageLabel,finalMessage,diffHighlights[{originalPhrase,calibratedPhrase,culturalReason}],actionChecklist[]}, recipientSimulation{personaName,personaRole,surfaceReply,hiddenSubtext,alignmentStatus}, zhihuEcosystemDraft{postType,suggestedTitle,bodyDraft,targetTopicTags[]}, citations[{id,sourceType,title,authorOrDomain,snippet,url}]。alignmentStatus 取值仅限 polite_resistance | cautious_openness | genuine_alignment；severity 取值仅限 high | medium；postType 取值仅限 question | experience_pin；citationIds 使用 [WEB-1]/[ZH-1] 之类的占位符并同步放入 citations 数组；zhihuEcosystemDraft 要生成一篇真实可发的知乎内容（提问或踩坑复盘 Pin），targetTopicTags 给 3-5 个真实话题标签。diffHighlights 里的 originalPhrase 必须逐字引用用户原文中的短语；若原文没有对应说法，就写一个常见直译说法并自行判断该条目为示意。calibratedOutput.finalMessage 的开头称谓使用「Hi [Name],」或「Dear [Name],」占位符，不要填入具体的对方人名。若用户输入是「提问/求助」而非一段待发送的草稿，先把直接回答写进 directAnswer（基于检索命中事实、简洁有用），再在 calibratedOutput.finalMessage 给出一段可直接发送的草稿；若输入本身是草稿，directAnswer 返回空字符串。";

  const searchContext = [
    formatSearchHits(webHits, "【全网搜索实时命中】"),
    formatSearchHits(zhihuHits, "【知乎搜索实时命中】"),
  ].join("\n\n");

  const user = `用户角色：${ROLE_LABEL[role]}；对方地区/文化背景：${regionLabel}；双方关系：${relationship}；目标语言：${targetLang}。${hasRegion ? "" : "对方地区未指定：请使用中性的对接人称呼（如「本地对接人 / Local Counterpart」），不要假设具体国家、人名或口音。"}${
    asking
      ? "这是一条提问/求助：请先用 directAnswer 基于检索事实直接回答（要正面回答对方真正问的问题，不要套话），再在 calibratedOutput.finalMessage 给出一段可直接发送的草稿；因为输入是问题而非原文草稿，diffHighlights 请返回空数组 []。"
      : "这是一段待发送的草稿：请直接输出校准话术，directAnswer 留空。"
  }用户草稿/问题：\n${text}\n\n${searchContext}\n\n请综合上述实时命中事实与用户诉求，输出完整 JSON。`;

  // 最多尝试两次（自动重试一次），避免一次抖动就退回 mock。
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const content = await enqueueLlm(() =>
      callChatCompletions(
        config,
        [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        0.4,
        30_000,
      ),
    );
    if (!content) continue;

    const parsed = extractJson(content);
    if (parsed && typeof parsed === "object") {
      return coerceResult(parsed as Partial<CrossBayAnalysisResult>, text, role, regionLabel);
    }
    // 非 JSON：视为失败（绝不输出原始模型文本），继续重试。
    console.error(`[synthesize] attempt ${attempt}: non-JSON output`);
  }

  return null;
}

// Best-effort merge so a partial LLM payload never crashes the UI.
function coerceResult(
  raw: Partial<CrossBayAnalysisResult>,
  text: string,
  role: RoleType,
  regionZh: string,
): CrossBayAnalysisResult {
  const fallback = buildDynamicMock(text, role, regionZh);
  return {
    searchQueriesUsed: raw.searchQueriesUsed ?? fallback.searchQueriesUsed,
    realityGapScore:
      typeof raw.realityGapScore === "number"
        ? Math.max(0, Math.min(100, Math.round(raw.realityGapScore)))
        : fallback.realityGapScore,
    gapSummary: raw.gapSummary ?? fallback.gapSummary,
    officialGlobalView: {
      summary: raw.officialGlobalView?.summary ?? fallback.officialGlobalView.summary,
      keyPoints: raw.officialGlobalView?.keyPoints ?? fallback.officialGlobalView.keyPoints,
      citationIds: raw.officialGlobalView?.citationIds ?? fallback.officialGlobalView.citationIds,
    },
    zhihuLivedReality: {
      summary: raw.zhihuLivedReality?.summary ?? fallback.zhihuLivedReality.summary,
      keyPoints: raw.zhihuLivedReality?.keyPoints ?? fallback.zhihuLivedReality.keyPoints,
      citationIds: raw.zhihuLivedReality?.citationIds ?? fallback.zhihuLivedReality.citationIds,
    },
    hiddenFrictions: raw.hiddenFrictions?.length
      ? raw.hiddenFrictions
      : fallback.hiddenFrictions,
    calibratedOutput: {
      targetLanguageLabel:
        raw.calibratedOutput?.targetLanguageLabel ??
        fallback.calibratedOutput.targetLanguageLabel,
      finalMessage:
        raw.calibratedOutput?.finalMessage ?? fallback.calibratedOutput.finalMessage,
      diffHighlights: raw.calibratedOutput?.diffHighlights?.length
        ? raw.calibratedOutput.diffHighlights
        : fallback.calibratedOutput.diffHighlights,
      actionChecklist:
        raw.calibratedOutput?.actionChecklist ?? fallback.calibratedOutput.actionChecklist,
    },
    recipientSimulation: {
      personaName:
        raw.recipientSimulation?.personaName ?? fallback.recipientSimulation.personaName,
      personaRole:
        raw.recipientSimulation?.personaRole ?? fallback.recipientSimulation.personaRole,
      surfaceReply:
        raw.recipientSimulation?.surfaceReply ?? fallback.recipientSimulation.surfaceReply,
      hiddenSubtext:
        raw.recipientSimulation?.hiddenSubtext ?? fallback.recipientSimulation.hiddenSubtext,
      alignmentStatus:
        raw.recipientSimulation?.alignmentStatus ?? fallback.recipientSimulation.alignmentStatus,
      nextStepTip:
        raw.recipientSimulation?.nextStepTip ?? fallback.recipientSimulation.nextStepTip,
    },
    zhihuEcosystemDraft: {
      postType:
        raw.zhihuEcosystemDraft?.postType === "experience_pin"
          ? "experience_pin"
          : "question",
      suggestedTitle:
        raw.zhihuEcosystemDraft?.suggestedTitle ||
        fallback.zhihuEcosystemDraft.suggestedTitle,
      bodyDraft:
        raw.zhihuEcosystemDraft?.bodyDraft || fallback.zhihuEcosystemDraft.bodyDraft,
      targetTopicTags: raw.zhihuEcosystemDraft?.targetTopicTags?.length
        ? raw.zhihuEcosystemDraft.targetTopicTags
        : fallback.zhihuEcosystemDraft.targetTopicTags,
    },
    citations: raw.citations?.length ? raw.citations : fallback.citations,
    directAnswer: typeof raw.directAnswer === "string" ? raw.directAnswer : undefined,
  };
}

// --- Zhihu Data Open Platform（实时检索，可选接入，失败则优雅降级） ---

const ZHIHU_BASE = "https://developer.zhihu.com/api/v1/content";

function zhihuHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${process.env.ZHIHU_ACCESS_SECRET ?? ""}`,
    // 10 位 Unix 秒级时间戳（不是毫秒）。
    "X-Request-Timestamp": Math.floor(Date.now() / 1000).toString(),
    "Content-Type": "application/json",
  };
}

interface ZhihuApiResponse {
  Code?: number;
  Message?: string;
  Data?: {
    HasMore?: boolean;
    Items?: ZhihuSearchItem[];
  };
}

interface ZhihuSearchItem {
  Title?: string;
  Headline?: string;
  ContentText?: string;
  Url?: string;
  AuthorName?: string;
  AuthorSignature?: string;
  VoteUpCount?: number;
  CommentCount?: number;
  AuthorityLevel?: string;
}

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

// 官方返回结构：{ Code, Message, Data: { HasMore, Items: [{ Title, ContentText, Url, AuthorName, ... }] } }
// 注意：查询参数名为 `Query`（大写 Q）、`Count`（大写 C）。
async function fetchZhihu(
  sourceType: "zhihu" | "web",
  query: string,
): Promise<CitationItem[]> {
  const secret = process.env.ZHIHU_ACCESS_SECRET;
  if (!secret || !query) return [];
  const endpoint = sourceType === "zhihu" ? "zhihu_search" : "global_search";
  try {
    const res = await fetch(
      `${ZHIHU_BASE}/${endpoint}?Query=${encodeURIComponent(query)}&Count=5`,
      { headers: zhihuHeaders(), signal: AbortSignal.timeout(10_000) },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as ZhihuApiResponse;
    if (data.Code !== 0 || !data.Data?.Items?.length) return [];
    return data.Data.Items.slice(0, 5).map((it, i) => ({
      id: `${sourceType === "zhihu" ? "ZH" : "WEB"}-${i + 1}`,
      sourceType,
      title: it.Title || it.Headline || query,
      authorOrDomain:
        it.AuthorName ||
        it.AuthorSignature ||
        (sourceType === "zhihu" ? "知乎搜索" : "全网搜索"),
      authorName: it.AuthorName,
      voteUpCount: typeof it.VoteUpCount === "number" ? it.VoteUpCount : undefined,
      commentCount: typeof it.CommentCount === "number" ? it.CommentCount : undefined,
      authorityLevel: it.AuthorityLevel,
      snippet: truncate(
        it.ContentText || it.Headline || "来自知乎开放平台的实时命中。",
        300,
      ),
      url:
        it.Url ||
        `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(query)}`,
    }));
  } catch {
    return [];
  }
}

async function zhihuSearch(query: string): Promise<CitationItem[]> {
  return fetchZhihu("zhihu", query);
}

async function globalSearch(query: string): Promise<CitationItem[]> {
  return fetchZhihu("web", query);
}

function deriveQueries(
  text: string,
  regionLabel: string,
): { zhihuQuery: string; webQuery: string } {
  const kw = extractKeywords(text);
  return {
    zhihuQuery: `${regionZhName(regionLabel)} ${kw.zh || "跨境沟通"} 职场 沟通 跨文化`,
    webQuery: `${regionEnName(regionLabel)} ${kw.en || "cross-cultural communication"} workplace communication culture`,
  };
}

// 用实时命中替换占位引用，并同步修正各处 citationIds，避免悬空引用。
function mergeLiveCitations(
  result: CrossBayAnalysisResult,
  webHits: CitationItem[],
  zhihuHits: CitationItem[],
): CrossBayAnalysisResult {
  if (!webHits.length && !zhihuHits.length) return result;

  const liveWeb = webHits.map((c, i) => ({ ...c, id: `WEB-${i + 1}` }));
  const liveZhihu = zhihuHits.map((c, i) => ({ ...c, id: `ZH-${i + 1}` }));

  const finalCitations: CitationItem[] = [
    ...(liveWeb.length
      ? liveWeb
      : result.citations.filter((c) => c.sourceType === "web")),
    ...(liveZhihu.length
      ? liveZhihu
      : result.citations.filter((c) => c.sourceType === "zhihu")),
  ];

  // 按原始序号重映射（ZH-1→ZH-1、ZH-2→ZH-2、WEB-1→WEB-1 …），
  // 避免把每处引用都塌缩成 [ZH-1]/[WEB-1]。
  const remap = (ids: string[]): string[] =>
    ids.map((id) => {
      const isWeb = id.toUpperCase().startsWith("WEB");
      const pool = isWeb ? liveWeb : liveZhihu;
      if (!pool.length) return id;
      const idx = citationIndex(id);
      const target = pool[idx - 1] ?? pool[0];
      return target.id;
    });

  return {
    ...result,
    citations: finalCitations,
    officialGlobalView: {
      ...result.officialGlobalView,
      citationIds: liveWeb.length
        ? liveWeb.map((c) => c.id)
        : result.officialGlobalView.citationIds,
    },
    zhihuLivedReality: {
      ...result.zhihuLivedReality,
      citationIds: liveZhihu.length
        ? liveZhihu.map((c) => c.id)
        : result.zhihuLivedReality.citationIds,
    },
    hiddenFrictions: result.hiddenFrictions.map((f) => ({
      ...f,
      citationIds: remap(f.citationIds),
    })),
  };
}

// --- Smart dynamic mock fallback (never crashes) ---

function buildDynamicMock(
  text: string,
  role: RoleType,
  regionZh: string,
): CrossBayAnalysisResult {
  const trimmed = text.trim();
  const keyword = trimmed.slice(0, 24) || "跨境沟通";
  const regionDisplay = regionZh === UNSPECIFIED_REGION ? "对方地区" : regionZh;
  const targetLang =
    regionZh === UNSPECIFIED_REGION ? "英语（由模型按对方地区判断）" : regionLanguage(regionZh);
  const { zhihuQuery, webQuery } = deriveQueries(text, regionZh);

  return {
    searchQueriesUsed: { zhihuQuery, webQuery },
    realityGapScore: 0,
    gapSummary: `针对「${keyword}」这一诉求，官方规范与一线实操之间存在明显落差：官方强调流程与得体，实操中更需要先化解面子、潜规则与隐性阻塞，避免把「要求」直接砸向对方。`,
    officialGlobalView: {
      summary: `国际商务礼仪资料将${regionDisplay}职场描述为高语境、关系导向，强调得体、层级与和谐，公开施压或纯口头承诺都被视为风险。`,
      keyPoints: [
        "重视层级、面子与关系维护",
        "沟通偏好间接、书面、可追溯",
        "公开质疑或催办容易损伤信任",
        "本地规范建议私下、以协助口吻对齐",
      ],
      citationIds: [],
    },
    zhihuLivedReality: {
      summary: `知乎一线从业者反复提醒：对方口头「收到/Noted」不等于会执行，真正的阻塞往往拖到死线才暴露，关键是把「要求」转化为「对齐 + 支持」。`,
      keyPoints: [
        "「收到」是礼貌信号，不代表交付承诺",
        "当众施压容易触发消极回避",
        "真正的 blocker 往往后置暴露",
        "提前私下对齐可提前化解风险",
      ],
      citationIds: [],
    },
    hiddenFrictions: [
      {
        title: "公开施压触发面子防御",
        explanation: "当众提出要求会让对方下不来台，进而转入消极回避而非正面沟通。",
        severity: "high",
        citationIds: [],
      },
      {
        title: "「收到」与「交付」的落差",
        explanation: "礼貌应承不等于承诺完成，需要用「一起排查卡点」替代「你什么时候给我」。",
        severity: "high",
        citationIds: [],
      },
      {
        title: "风险与阻塞后置",
        explanation: "缺乏提前对齐会把问题拖到死线才暴露，需预留兜底方案。",
        severity: "medium",
        citationIds: [],
      },
    ],
    calibratedOutput: {
      targetLanguageLabel: targetLang,
      finalMessage: `Hi [Name], I'd like to align early on this: ${trimmed || "our shared goal"}. Could we have a quick catch-up to walk through any blockers together? If anything needs more time or support on my side, just flag it and we'll sort it out. No pressure — I'm here to help make it work.`,
      diffHighlights: [
        {
          originalPhrase: trimmed.slice(0, 60) || "原始诉求",
          calibratedPhrase: "Could we have a quick catch-up to walk through any blockers together?",
          culturalReason: "把命令式要求改为「提前对齐 + 共同排查卡点」，降低防御并诱导暴露真实阻塞。",
        },
      ],
      actionChecklist: [
        "提前私下 1:1 对齐，而非死线当天催办",
        "把「催结果」改成「问卡点 + 我能帮什么」",
        "把风险与阻塞显性化，预留兜底方案",
        "采用对方习惯的称呼与语言语感",
      ],
    },
    recipientSimulation: {
      personaName: "Local Counterpart",
      personaRole: COUNTERPART_ROLE[role],
      surfaceReply: "Noted, we will do our best to align.",
      hiddenSubtext:
        "礼貌应承之下仍有保留：对方担心丢面子或流程风险，真实阻塞尚未说出来。",
      alignmentStatus: "polite_resistance",
      nextStepTip:
        "不要继续追问「能不能完成」，改约 1:1 并开场问「这周最卡你的是什么」，先把阻塞拉出来。",
    },
    zhihuEcosystemDraft: {
      postType: "question",
      suggestedTitle: `${regionDisplay}职场沟通踩坑求教：${keyword}`,
      bodyDraft: `刚遇到一个${regionDisplay}跨文化沟通的难题：${trimmed || keyword}。查了官方指南总觉得隔靴搔痒，想请教一线前辈真实是怎么处理的，欢迎分享踩坑经验。`,
      targetTopicTags: ["跨境协作", regionDisplay, "职场沟通"],
    },
    citations: [],
  };
}

// 按摩擦点数量在代码里重算现实落差分，不信任模型自报的分值。
function computeRealityGap(hiddenFrictions: CrossBayAnalysisResult["hiddenFrictions"]): number {
  let score = 20;
  for (const f of hiddenFrictions) {
    score += f.severity === "high" ? 20 : 10;
  }
  return Math.min(95, score);
}

// --- Main handler ---

export async function POST(request: NextRequest) {
  let body: AnalyzeBody = {};
  try {
    body = (await request.json()) as AnalyzeBody;
  } catch {
    // ignore malformed body
  }

  const text = (body.text ?? "").trim();
  const direction = safeDirection(body.direction);
  const role = safeRole(body.role);
  const regionContext = body.regionContext;
  const presetId = body.presetId;

  if (!text) {
    return NextResponse.json({
      outOfScope: true,
      guidance: "请先粘贴一段你要发出的跨境消息，或描述一个跨境/湾区职场沟通难题。",
    });
  }

  // 仅当文本与预设完全一致时才复用精选结果；否则一律走实时检索 + LLM 合成。
  const scenario = getScenario(presetId);
  const isExactPreset =
    !!scenario &&
    text === scenario.sampleText &&
    direction === scenario.direction &&
    role === scenario.role;

  // 意图解析：地区 + 关系 + 检索词 + 相关性。优先一次快调用，失败回退本地规则。
  let regionZh: string;
  let relationship: string;
  let zhihuQuery: string;
  let webQuery: string;

  if (isExactPreset) {
    regionZh = resolveRegion(regionContext, text);
    relationship = inferRelationship(text, role);
    zhihuQuery = scenario!.result.searchQueriesUsed.zhihuQuery;
    webQuery = scenario!.result.searchQueriesUsed.webQuery;
  } else {
    const pp = await preprocessWithLLM(text, regionContext);
    const fb = preprocessFallback(text, regionContext, role);

    if ((pp?.inScope ?? fb.inScope) === false) {
      return NextResponse.json({
        outOfScope: true,
        guidance:
          "这段内容似乎与跨境/粤港澳大湾区职场沟通无关。CrossBay Copilot 专注跨境与湾区职场、跨文化沟通场景——例如出海催办、深港合规协作、跨境求职面试、跨文化团队管理等。请粘贴一段相关消息或描述一个跨境沟通难题，我会为你做实时检索与预演。",
      });
    }

    // 地区永远以「用户填写 > 消息推断 > 通用」为准，不被预处理（快调用）覆盖。
    regionZh = resolveRegion(regionContext, text);
    relationship = pp?.relationship ?? fb.relationship;

    // 检索词基于权威地区重建，保证展示地区与实际检索一致。
    const q = deriveQueries(text, regionZh);
    zhihuQuery = q.zhihuQuery;
    webQuery = q.webQuery;
  }

  // 始终并行跑实时 zhihu_search + global_search，保证每条引用都有真实 URL / 作者 / 赞数。
  const [webHits, zhihuHits] = await Promise.all([
    globalSearch(webQuery),
    zhihuSearch(zhihuQuery),
  ]);

  let result: CrossBayAnalysisResult;
  let source: "preset" | "llm";
  if (isExactPreset) {
    result = scenario!.result;
    source = "preset";
  } else {
    // 模型调用失败（网络/非 JSON）时：不做 mock 兜底，返回诚实失败提示，前端提供重试。
    const llm = await synthesizeWithLLM(text, role, regionZh, relationship, webHits, zhihuHits);
    if (!llm) {
      return NextResponse.json({
        failed: true,
        message: "实时研判暂时失败，请稍后重试。",
      });
    }
    result = llm;
    source = "llm";
  }

  // 用实时命中替换占位引用（并按位置修正 citationIds），同步写入真实检索词。
  result = mergeLiveCitations(result, webHits, zhihuHits);
  result = { ...result, searchQueriesUsed: { zhihuQuery, webQuery }, regionLabel: regionZh };

  // 不信任模型自报分值：按摩擦点数量重算现实落差（20 基础 + 20/高危 + 10/中危，上限 95）。
  if (source === "llm") {
    result = { ...result, realityGapScore: computeRealityGap(result.hiddenFrictions) };
  }

  // 诚实标记：originalPhrase 若不是用户原文的逐字子串，标记为「常见直译说法（示意）」。
  result = {
    ...result,
    calibratedOutput: {
      ...result.calibratedOutput,
      diffHighlights: result.calibratedOutput.diffHighlights.map((d) => ({
        ...d,
        isExample: !text.includes(d.originalPhrase),
      })),
    },
  };

  await sleep(300);
  return NextResponse.json({ result, source });
}
