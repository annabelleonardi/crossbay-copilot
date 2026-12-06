import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type {
  CrossBayAnalysisResult,
  DirectionType,
  RoleType,
} from "@/types/crossbay";
import { enqueueLlm } from "@/lib/llmQueue";

export const maxDuration = 60;

type AlignmentStatus = CrossBayAnalysisResult["recipientSimulation"]["alignmentStatus"];
type RecipientSimulation = CrossBayAnalysisResult["recipientSimulation"];

interface FollowupBody {
  currentResult?: CrossBayAnalysisResult;
  followupMessage?: string;
  originalDraft?: string;
  direction?: DirectionType;
  role?: RoleType;
  counterpartPersona?: string;
  regionContext?: string;
}

const ORDER: AlignmentStatus[] = [
  "polite_resistance",
  "cautious_openness",
  "genuine_alignment",
];

const ROLE_LABEL: Record<RoleType, string> = {
  manager: "出海管理者",
  intern_talent: "跨境求职/实习生",
  product_ops: "产品与本地化运营",
};

// --- 安全解析（永不因未知/空字符串抛错） ---

const DIRECTION_KEYS: DirectionType[] = ["cn_to_id", "sz_to_hk", "gba_ops"];
const ROLE_KEYS: RoleType[] = ["manager", "intern_talent", "product_ops"];

function safeDirection(v: unknown): DirectionType {
  return DIRECTION_KEYS.includes(v as DirectionType) ? (v as DirectionType) : "cn_to_id";
}

function safeRole(v: unknown): RoleType {
  return ROLE_KEYS.includes(v as RoleType) ? (v as RoleType) : "manager";
}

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

// 未指定地区时的兜底标签。
const UNSPECIFIED_REGION = "未指定地区 · 按通用跨境场景分析";

function validateRegion(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const capped = trimmed.slice(0, 30);
  if (!/\p{L}/u.test(capped)) return null;
  return capped;
}

function resolveRegion(regionContext: string | undefined, text: string): string {
  const validated = validateRegion(regionContext ?? "");
  if (validated) return validated;
  for (const [re, label] of REGION_HINTS) {
    if (re.test(text)) return label;
  }
  return UNSPECIFIED_REGION;
}

function inferRelationship(text: string, role: RoleType): string {
  const arrow = text.match(/([^，。；;\n]{2,24})\s*(?:→|->|=>|—>)\s*([^，。；;\n]{2,24})/);
  if (arrow) return `${arrow[1].trim()} → ${arrow[2].trim()}`;
  const t = text.toLowerCase();
  if (/老板|上级|主管|领导|汇报|boss|manager|supervisor/.test(t)) return "下属 → 上级";
  if (/客户|client|customer/.test(t)) return "服务方 → 客户";
  if (/面试|求职|实习|入职|interview|intern|onboard/.test(t)) return "求职者 → 面试官/带教";
  if (/团队|同事|合作|team|colleague/.test(t)) return "同事/合作伙伴";
  return `${ROLE_LABEL[role]} → 本地对接人`;
}

// --- LLM（OpenAI 兼容 / 知乎直答）合成 ---

interface LlmProvider {
  key: string;
  baseUrl: string;
  model: string;
  needsTimestamp?: boolean;
}

function llmConfig(): LlmProvider | null {
  if (process.env.LLM_API_KEY) {
    return {
      key: process.env.LLM_API_KEY,
      baseUrl: process.env.LLM_BASE_URL || "https://api.openai.com/v1",
      model: process.env.LLM_MODEL || "gpt-4o-mini",
    };
  }
  if (process.env.ZHIHU_ACCESS_SECRET) {
    return {
      key: process.env.ZHIHU_ACCESS_SECRET,
      baseUrl: "https://developer.zhihu.com/v1",
      model: process.env.ZHIHU_ZHIDA_MODEL || "zhida-fast-1p5",
      needsTimestamp: true,
    };
  }
  if (process.env.OPENAI_API_KEY) {
    return {
      key: process.env.OPENAI_API_KEY,
      baseUrl: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    };
  }
  return null;
}

function extractJson(raw: string): unknown | null {
  let s = raw.trim();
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

interface SimulateInput {
  originalDraft: string;
  calibratedMessage: string;
  direction: DirectionType;
  role: RoleType;
  counterpartPersona: string;
  userFollowUp: string;
  regionContext?: string;
  current?: RecipientSimulation;
}

async function simulateWithLLM(input: SimulateInput): Promise<RecipientSimulation | null> {
  const config = llmConfig();
  if (!config) return null;
  const { key, baseUrl, model, needsTimestamp } = config;

  const region = resolveRegion(input.regionContext, input.originalDraft);
  const relationship = inferRelationship(input.originalDraft, input.role);

  const system =
    "你是跨文化职场沟通的「对方」模拟器。基于用户已校准的话术与用户最新发来的追问，模拟对方最可能的回复，输出严格 JSON（不要 Markdown、不要额外文字），字段：surfaceReply（对方表面回复原文，使用目标语言）、hiddenSubtext（对方未说出口的真实潜台词，中文）、alignmentStatus（polite_resistance | cautious_openness | genuine_alignment）、coachingTip（给用户的下一步沟通建议，中文）。";

  const user = `用户原始草稿：${input.originalDraft || "（无）"}\n用户校准后发送的话术：${
    input.calibratedMessage || "（无）"
  }\n用户角色：${ROLE_LABEL[input.role]}；对方：${
    input.counterpartPersona
  }\n对方地区/文化背景：${region}；双方关系：${relationship}\n用户最新追问：${
    input.userFollowUp
  }\n\n请输出 JSON。`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    };
    if (needsTimestamp) {
      headers["X-Request-Timestamp"] = Math.floor(Date.now() / 1000).toString();
    }

    const res = await enqueueLlm(() =>
      fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          temperature: 0.6,
          response_format: { type: "json_object" },
        }),
        signal: controller.signal,
      }),
    );
    clearTimeout(timeout);
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error(`[zhihu:${model}] followup non-ok ${res.status} ${errBody.slice(0, 600)}`);
      return null;
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;

    const parsed = extractJson(content) as {
      surfaceReply?: string;
      hiddenSubtext?: string;
      alignmentStatus?: AlignmentStatus;
      coachingTip?: string;
    } | null;
    if (!parsed) return null;

    const status: AlignmentStatus = ORDER.includes(parsed.alignmentStatus as AlignmentStatus)
      ? (parsed.alignmentStatus as AlignmentStatus)
      : (input.current?.alignmentStatus ?? "polite_resistance");

    return {
      personaName: input.current?.personaName ?? "Counterpart",
      personaRole: input.current?.personaRole ?? input.counterpartPersona,
      surfaceReply: parsed.surfaceReply ?? input.current?.surfaceReply ?? "",
      hiddenSubtext: parsed.hiddenSubtext ?? input.current?.hiddenSubtext ?? "",
      alignmentStatus: status,
      nextStepTip: parsed.coachingTip ?? input.current?.nextStepTip ?? "",
    };
  } catch (err) {
    console.error("[followup] llm error", err);
    return null;
  }
}

// --- 关键词兜底（仅当 LLM 调用失败/无配置时使用） ---

const POSITIVE_SIGNALS = [
  "不好意思",
  "抱歉",
  "辛苦",
  "谢谢",
  "感谢",
  "麻烦",
  "能否",
  "能不能",
  "可以吗",
  "方便吗",
  "好吗",
  "请您",
  "您看",
  "帮忙",
  "协助",
  "协调",
  "配合",
  "支持",
  "理解",
  "体谅",
  "商量",
  "讨论",
  "对齐",
  "确认",
  "建议",
  "想法",
  "意见",
  "卡点",
  "卡住",
  "卡在",
  "需要什么",
  "我们这边",
  "我先",
  "一起",
  "共同",
  "如果",
  "是否",
  "thank",
  "thanks",
  "please",
  "appreciate",
  "sorry",
  "would you",
  "could we",
  "how can i help",
  "what do you think",
  "any blockers",
  "support",
  "together",
  "understand",
  "let's align",
  "happy to",
];

const NEGATIVE_SIGNALS = [
  "必须",
  "一定",
  "马上",
  "尽快",
  "立即",
  "为什么还没",
  "怎么还没",
  "最后通牒",
  "不完成就",
  "没得商量",
  "不要拖",
  "别拖",
  "asap",
  "must",
  "immediately",
  "urgent",
  "no exception",
  "final answer",
  "you have to",
  "demand",
  "non-negotiable",
];

function scoreMessage(message: string): number {
  const lower = message.toLowerCase();
  let score = 0;
  for (const s of POSITIVE_SIGNALS) if (lower.includes(s)) score += 1;
  for (const s of NEGATIVE_SIGNALS) if (lower.includes(s)) score -= 1;
  return score;
}

function clampIndex(i: number): number {
  return Math.max(0, Math.min(ORDER.length - 1, i));
}

function buildSimulation(
  current: RecipientSimulation,
  status: AlignmentStatus,
): RecipientSimulation {
  const name = current?.personaName ?? "Counterpart";
  const role = current?.personaRole ?? "本地对接人";

  const variants: Record<
    AlignmentStatus,
    { surfaceReply: string; hiddenSubtext: string; nextStepTip: string }
  > = {
    polite_resistance: {
      surfaceReply: "Understood. We'll take it under consideration and get back to you.",
      hiddenSubtext:
        "仍觉得你在单方面施压，心里保留意见，准备先拖一拖、观察你的下一步再决定要不要认真回应。",
      nextStepTip:
        "别再继续施压，先释放一个「我可以让步/支持」的信号，把关系从对抗拉回合作。",
    },
    cautious_openness: {
      surfaceReply:
        "That makes sense. Could we look at the details together? I'd like to make sure we're aligned before committing.",
      hiddenSubtext:
        "戒备有所下降，愿意认真聊，但还需要看到你的诚意与可执行细节，才肯真正松口。",
      nextStepTip:
        "乘胜追击：给出一个具体、可回滚的小步骤，并主动请对方提出约束条件，把担忧变成分工。",
    },
    genuine_alignment: {
      surfaceReply:
        "Appreciate the approach — this feels much easier to move on. Let's align on the next concrete step and I'll share our constraints openly.",
      hiddenSubtext:
        "顾虑基本化解，愿意主动同步真实阻塞并一起推进，关系从「应对你」转向「共同完成」。",
      nextStepTip:
        "趁热打铁，把共识落到「下一步 + 谁负责 + 何时反馈」，别让刚建立的好感冷却。",
    },
  };

  return {
    personaName: name,
    personaRole: role,
    surfaceReply: variants[status].surfaceReply,
    hiddenSubtext: variants[status].hiddenSubtext,
    alignmentStatus: status,
    nextStepTip: variants[status].nextStepTip,
  };
}

function keywordFallback(
  current: RecipientSimulation | undefined,
  message: string,
): RecipientSimulation {
  const prevIndex = current ? ORDER.indexOf(current.alignmentStatus) : 0;
  const baseIndex = prevIndex === -1 ? 0 : prevIndex;
  const score = scoreMessage(message);

  let delta = 0;
  if (score >= 1) delta = 1;
  else if (score <= -2) delta = -1;

  const nextStatus = ORDER[clampIndex(baseIndex + delta)];
  return buildSimulation(
    current ?? {
      personaName: "Counterpart",
      personaRole: "本地对接人",
      surfaceReply: "",
      hiddenSubtext: "",
      alignmentStatus: "polite_resistance",
      nextStepTip: "",
    },
    nextStatus,
  );
}

export async function POST(request: NextRequest) {
  let body: FollowupBody = {};
  try {
    body = (await request.json()) as FollowupBody;
  } catch {
    // ignore malformed body
  }

  const current = body.currentResult?.recipientSimulation;
  const userFollowUp = (body.followupMessage ?? "").trim();

  if (!userFollowUp) {
    return NextResponse.json({ recipientSimulation: current, shifted: false });
  }

  const counterpartPersona =
    body.counterpartPersona ??
    (current ? `${current.personaName} · ${current.personaRole}` : "本地对接人");

  // 优先真实 LLM/知乎直答 模拟；仅当网络调用抛错/无配置时才回退关键词规则。
  let recipientSimulation: RecipientSimulation | null = null;
  try {
    recipientSimulation = await simulateWithLLM({
      originalDraft: body.originalDraft ?? "",
      calibratedMessage: body.currentResult?.calibratedOutput?.finalMessage ?? "",
      direction: safeDirection(body.direction),
      role: safeRole(body.role),
      counterpartPersona,
      userFollowUp,
      regionContext: body.regionContext,
      current,
    });
  } catch (err) {
    console.error("[followup] simulate error", err);
  }

  if (!recipientSimulation) {
    recipientSimulation = keywordFallback(current, userFollowUp);
  }

  return NextResponse.json({
    recipientSimulation,
    shifted: recipientSimulation.alignmentStatus !== current?.alignmentStatus,
  });
}
