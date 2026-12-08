"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardCopy,
  ExternalLink,
  Globe,
  Languages,
  Loader2,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  X,
} from "lucide-react";
import type {
  CitationItem,
  CrossBayAnalysisResult,
  DirectionType,
  RecipientSimulation,
  RoleType,
} from "@/types/crossbay";
import { startPoints, type StartPoint } from "@/lib/seedData";

const STATUS_LABEL: Record<RecipientSimulation["alignmentStatus"], string> = {
  polite_resistance: "礼貌防御",
  cautious_openness: "谨慎开放",
  genuine_alignment: "真诚对齐",
};

const STATUS_STYLE: Record<RecipientSimulation["alignmentStatus"], string> = {
  polite_resistance: "border-amber-200 bg-amber-50 text-amber-700",
  cautious_openness: "border-indigo-200 bg-indigo-50 text-indigo-700",
  genuine_alignment: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

function gapColor(score: number): string {
  if (score >= 66) return "bg-amber-500";
  if (score >= 40) return "bg-indigo-500";
  return "bg-emerald-500";
}

const PROGRESS_STEPS = [
  "正在解析地区、关系与检索词...",
  "正在并行检索知乎社区与全网规范…",
  "正在合并去重、按赞数排序一手命中...",
  "正在合成校准话术与对方潜台词沙盘...",
];

function CitationBadge({
  id,
  onOpen,
}: {
  id: string;
  onOpen: (id: string) => void;
}) {
  const isWeb = id.toUpperCase().startsWith("WEB");
  return (
    <button
      type="button"
      onClick={() => onOpen(id)}
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
        isWeb
          ? "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
          : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
      }`}
    >
      [{id}]
    </button>
  );
}

const ACCENT_STYLE: Record<string, { icon: string; border: string }> = {
  indigo: { icon: "text-indigo-500", border: "border-l-indigo-500" },
  emerald: { icon: "text-emerald-600", border: "border-l-emerald-500" },
  amber: { icon: "text-amber-500", border: "border-l-amber-500" },
};

function SectionTitle({
  icon,
  title,
  subtitle,
  accent,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  accent?: "indigo" | "emerald" | "amber";
}) {
  const a = accent ? ACCENT_STYLE[accent] : null;
  return (
    <div className="mb-3 flex items-start gap-2">
      <div className={`mt-0.5 ${a ? a.icon : "text-zinc-400"}`}>{icon}</div>
      <div>
        {/* 彩色左边框必须落在 h3 本身，包裹 div 不会让边框出现在标题上 */}
        <h3
          className={`text-lg font-semibold tracking-tight text-zinc-900 ${
            a ? `border-l-4 pl-2 ${a.border}` : ""
          }`}
        >
          {title}
        </h3>
        {subtitle ? (
          <p className="text-xs text-zinc-500">{subtitle}</p>
        ) : null}
      </div>
    </div>
  );
}

export default function Home() {
  const [direction, setDirection] = useState<DirectionType>("cn_to_id");
  const [role, setRole] = useState<RoleType>("manager");
  const [text, setText] = useState("");
  const [region, setRegion] = useState("");
  const [presetId, setPresetId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CrossBayAnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeCitationId, setActiveCitationId] = useState<string | null>(null);
  const [followupInput, setFollowupInput] = useState("");
  const [followupLoading, setFollowupLoading] = useState(false);
  const [followupError, setFollowupError] = useState<string | null>(null);
  const [prevAlignment, setPrevAlignment] = useState<RecipientSimulation["alignmentStatus"] | null>(null);
  const [copied, setCopied] = useState(false);
  const [outOfScope, setOutOfScope] = useState<string | null>(null);
  const [retryState, setRetryState] = useState<{ message: string } | null>(null);
  const [source, setSource] = useState<"preset" | "llm" | "mock" | null>(null);
  const [hasLiveResult, setHasLiveResult] = useState(false);
  const [progressStep, setProgressStep] = useState(0);
  const [followupStep, setFollowupStep] = useState(0);
  const [followupFlash, setFollowupFlash] = useState(0);
  const [queryOpen, setQueryOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollOnResult = useRef(false);
  const reactionRef = useRef<HTMLElement | null>(null);
  const shouldScrollOnReaction = useRef(false);

  // 结果返回后，滚动到结果面板，让答案成为第一眼看到的内容。
  // 仅在「开始排练」主分析完成后滚动；追问更新不会触发回跳。
  useEffect(() => {
    if (result && !loading && shouldScrollOnResult.current) {
      shouldScrollOnResult.current = false;
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [result, loading]);

  // 追问完成后，滚动到「对方会怎么回应」卡片，让用户看到更新的回复/潜台词。
  useEffect(() => {
    if (!followupLoading && shouldScrollOnReaction.current) {
      shouldScrollOnReaction.current = false;
      reactionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [followupLoading]);

  // 分析进行中时，每 ~2.6s 推进一步的多步进度指示器。
  useEffect(() => {
    if (!loading) {
      setProgressStep(0);
      return;
    }
    setProgressStep(0);
    const timer = setInterval(() => {
      setProgressStep((s) => (s >= PROGRESS_STEPS.length - 1 ? s : s + 1));
    }, 2600);
    return () => clearInterval(timer);
  }, [loading]);

  // 追问分析进行中时，同样推进四步进度文案。
  useEffect(() => {
    if (!followupLoading) {
      setFollowupStep(0);
      return;
    }
    setFollowupStep(0);
    const timer = setInterval(() => {
      setFollowupStep((s) => (s >= PROGRESS_STEPS.length - 1 ? s : s + 1));
    }, 1500);
    return () => clearInterval(timer);
  }, [followupLoading]);

  async function runAnalysis(
    t = text,
    d = direction,
    r = role,
    p = presetId,
    rc = region,
  ) {
    setLoading(true);
    shouldScrollOnResult.current = true;
    setError(null);
    setOutOfScope(null);
    setRetryState(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: t, direction: d, role: r, presetId: p, regionContext: rc }),
      });
      if (!res.ok) throw new Error("诊断失败，请稍后重试");
      const data = (await res.json()) as {
        result?: CrossBayAnalysisResult;
        outOfScope?: boolean;
        guidance?: string;
        source?: "preset" | "llm" | "mock";
        failed?: boolean;
        message?: string;
      };
      if (data.failed) {
        setResult(null);
        setRetryState({ message: data.message ?? "实时研判暂时失败，请稍后重试。" });
        return;
      }
      if (data.outOfScope) {
        setResult(null);
        setOutOfScope(data.guidance ?? "请提供一段跨境/湾区职场沟通相关的内容。");
        return;
      }
      if (!data.result) throw new Error("诊断失败，请稍后重试");
      setResult(data.result);
      setSource(data.source ?? null);
      setHasLiveResult(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "诊断失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  function applyStartPoint(sp: StartPoint) {
    setDirection(sp.direction);
    setRole(sp.role);
    setText(sp.message);
    setRegion(sp.region);
    setPresetId(undefined);
    void runAnalysis(sp.message, sp.direction, sp.role, undefined, sp.region);
  }

  function handleTextChange(e: ChangeEvent<HTMLTextAreaElement>) {
    setText(e.target.value);
    setPresetId(undefined);
  }

  function openCitation(id: string) {
    setActiveCitationId(id);
    setDrawerOpen(true);
  }

  function openLibrary() {
    setActiveCitationId(null);
    setDrawerOpen(true);
  }

  async function copyMessage() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.calibratedOutput.finalMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable; ignore
    }
  }

  async function runFollowup(preset?: string) {
    const msg = (preset ?? followupInput).trim();
    if (!result || !msg) return;
    setPrevAlignment(result.recipientSimulation?.alignmentStatus ?? null);
    setFollowupLoading(true);
    setFollowupError(null);
    try {
      const res = await fetch("/api/followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentResult: result,
          followupMessage: msg,
          originalDraft: text,
          direction,
          role,
          counterpartPersona: result.recipientSimulation
            ? `${result.recipientSimulation.personaName} · ${result.recipientSimulation.personaRole}`
            : "本地对接人",
          regionContext: region,
        }),
      });
      if (!res.ok) throw new Error("追问失败，请稍后重试");
      const data = (await res.json()) as {
        recipientSimulation: NonNullable<CrossBayAnalysisResult["recipientSimulation"]>;
      };
      if (data.recipientSimulation) {
        shouldScrollOnReaction.current = true;
        setFollowupFlash((n) => n + 1);
        setResult((prev) =>
          prev ? { ...prev, recipientSimulation: data.recipientSimulation } : prev,
        );
        setFollowupInput("");
      }
    } catch (err) {
      setFollowupError(err instanceof Error ? err.message : "追问失败，请稍后重试");
    } finally {
      setFollowupLoading(false);
    }
  }

  const citations = result?.citations ?? [];
  const zhihuCount = citations.filter((c) => c.sourceType === "zhihu").length;
  const webCount = citations.filter((c) => c.sourceType === "web").length;
  const activeCitation = activeCitationId
    ? citations.find((c) => c.id === activeCitationId) ?? null
    : null;

  // 各区块是否真实存在内容（模型未产出的区块一律隐藏，不用 mock/模板顶替）。
  const sim = result?.recipientSimulation;
  const asking = !!result?.asking;
  const directAnswerText = (result?.directAnswer ?? "").trim();
  const counterpartReadText = (result?.counterpartRead ?? "").trim();
  const hasGap = !!result?.gapSummary?.trim();
  const hasDiff = !asking && (result?.calibratedOutput?.diffHighlights?.length ?? 0) > 0;
  const hasChecklist = (result?.calibratedOutput?.actionChecklist?.length ?? 0) > 0;
  const hasOfficial = !!result?.officialGlobalView?.summary?.trim();
  const hasZhihu = !!result?.zhihuLivedReality?.summary?.trim();
  const hasFrictions = (result?.hiddenFrictions?.length ?? 0) > 0;
  const hasFinalMessage = !!result?.calibratedOutput?.finalMessage?.trim();
  // 低风险：模型判定「可直接发送」，或没有任何「高危」摩擦点 → 隐藏评分/落差计/摩擦卡。
  const lowRisk =
    result?.lowRisk === true ||
    !!(result && result.hiddenFrictions.every((f) => f.severity !== "high"));
  const lowRiskTip = lowRisk
    ? (result?.hiddenFrictions[0]?.explanation ?? result?.gapSummary ?? "").trim()
    : "";

  const findCitation = (id: string): CitationItem | undefined =>
    citations.find((c) => c.id === id);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight text-zinc-900">
                CrossBay Copilot
              </div>
              <div className="text-[11px] text-zinc-500">
                发送前，先排练一次这场对话
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-[11px] font-medium text-zinc-600 md:inline-flex">
              <Languages className="h-3.5 w-3.5 text-indigo-500" />
              知乎开放平台 API × 直答大模型驱动
            </span>
            <button
              type="button"
              onClick={openLibrary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
            >
              <BookOpen className="h-3.5 w-3.5" />
              溯源引用库
              {citations.length > 0 ? (
                <span className="rounded-full bg-zinc-100 px-1.5 text-[10px] font-semibold text-zinc-500">
                  {citations.length}
                </span>
              ) : null}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* 起点场景卡片 */}
        <section className="mb-6">
          <div className="mb-2 text-sm font-semibold text-zinc-700">
            从一个场景开始
          </div>
          <div className="grid auto-rows-fr gap-3 sm:grid-cols-2">
            {startPoints.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => applyStartPoint(sp)}
                className="h-full rounded-2xl border border-zinc-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <div className="text-sm font-semibold text-zinc-900">{sp.title}</div>
                <div className="mt-1 text-xs text-zinc-500">{sp.description}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Input & Scenario Control Bar */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-3xl font-semibold tracking-tight text-zinc-900">
            发送前，先排练一次这场对话
          </h2>
          <p className="mb-4 mt-1 text-sm text-zinc-500">
            粘贴你的消息，先排练一次——看看对方会怎么回应，再决定这句话怎么改。
          </p>
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
            <span className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-semibold text-indigo-700">1</span>
              选一个示例
            </span>
            <span className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-semibold text-indigo-700">2</span>
              粘贴你的消息
            </span>
            <span className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-semibold text-indigo-700">3</span>
              试一句追问
            </span>
          </div>
          <div className="mb-4">
            <div className="mb-1.5 text-xs font-medium text-zinc-500">
              对方地区 / 文化背景{" "}
              <span className="text-zinc-400">（可选，留空自动从消息推断）</span>
            </div>
            <input
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="例如：新加坡、日本、德国…"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <textarea
            value={text}
            onChange={handleTextChange}
            placeholder="粘贴你要发出的跨境消息，或描述一个跨境协作/沟通难题…"
            rows={4}
            className="w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />

          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="hidden text-xs text-zinc-400 sm:block">
              实时调用知乎全网与社区检索 · 无持久化留存
            </p>
            <button
              type="button"
              onClick={() => runAnalysis()}
              disabled={loading || !text.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              开始排练
            </button>
          </div>
        </section>

        {error ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4" />
            {error}
          </div>
        ) : null}

        {outOfScope ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{outOfScope}</span>
          </div>
        ) : null}

        {retryState ? (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{retryState.message}</span>
            </div>
            <button
              type="button"
              onClick={() => runAnalysis()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-100"
            >
              重试
            </button>
          </div>
        ) : null}

        {/* Loading: multi-step live pipeline */}
        {loading ? (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white px-6 py-12">
            <div className="mx-auto max-w-md space-y-3">
              {PROGRESS_STEPS.map((label, i) => {
                const state =
                  i < progressStep ? "done" : i === progressStep ? "active" : "pending";
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        state === "done"
                          ? "bg-emerald-100 text-emerald-700"
                          : state === "active"
                            ? "bg-indigo-600 text-white"
                            : "bg-zinc-100 text-zinc-400"
                      }`}
                    >
                      {state === "done" ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : state === "active" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        i + 1
                      )}
                    </span>
                    <span
                      className={`text-sm ${
                        state === "done"
                          ? "text-emerald-700"
                          : state === "active"
                            ? "font-medium text-zinc-800"
                            : "text-zinc-400"
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Diagnostic Dashboard */}
        {result && !loading ? (
          <div ref={resultRef} className="result-prose mt-6 scroll-mt-20 space-y-6">
            {/* Data source badge */}
            {hasLiveResult ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-2.5 text-xs text-emerald-800">
                <ThumbsUp className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                实时命中 {zhihuCount} 条知乎社区讨论 + {webCount} 条全网规范
                <span className="text-emerald-600">· 数据来自知乎开放平台实时检索</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs text-zinc-600">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                内置典型场景示例 · 点击「开始排练」或修改文本以触发知乎实时检索
              </div>
            )}

            {/* 提问 → 先回答；草稿 → 这句话对方会怎么读（二者取一，内容为空则不渲染） */}
            {asking && directAnswerText ? (
              <section className="rounded-2xl border border-violet-200 bg-violet-50/40 p-5">
                <SectionTitle
                  icon={<Sparkles className="h-4 w-4" />}
                  title="先回答你的问题"
                  subtitle="基于实时检索事实的直接研判，再往下是可发送的草稿话术"
                  accent="indigo"
                />
                <p className="whitespace-pre-wrap text-base leading-relaxed text-zinc-700">
                  {directAnswerText}
                </p>
                {zhihuCount < 3 ? (
                  <p className="mt-2 text-[15px] text-zinc-400">
                    知乎上关于这个话题的讨论较少，部分建议来自通用经验。
                  </p>
                ) : null}
              </section>
            ) : counterpartReadText ? (
              <section className="rounded-2xl border border-violet-200 bg-violet-50/40 p-5">
                <SectionTitle
                  icon={<Sparkles className="h-4 w-4" />}
                  title="这句话对方会怎么读"
                  subtitle="先看对方可能的解读与潜台词，再决定怎么改"
                  accent="indigo"
                />
                <p className="whitespace-pre-wrap text-base leading-relaxed text-zinc-700">
                  {counterpartReadText}
                </p>
                {zhihuCount < 3 ? (
                  <p className="mt-2 text-[15px] text-zinc-400">
                    知乎上关于这个话题的讨论较少，部分建议来自通用经验。
                  </p>
                ) : null}
              </section>
            ) : null}

            {/* 低风险：可直接发送 */}
            {lowRisk ? (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <div className="text-sm font-semibold text-emerald-800">
                    {asking ? "开场话术可直接使用" : "这句话可以直接发"}
                  </div>
                  {lowRiskTip ? (
                    <p className="mt-0.5 text-[15px] leading-relaxed text-emerald-700">
                      {lowRiskTip}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* (a) 对方会怎么回应 */}
            {sim ? (
              <section
                ref={reactionRef}
                className="scroll-mt-20 rounded-2xl border-2 border-indigo-200 bg-indigo-50 p-5 shadow-sm"
              >
                <SectionTitle
                  icon={<MessageSquare className="h-4 w-4" />}
                  title="对方会怎么回应"
                  subtitle="表面回复 vs 真实潜台词"
                  accent="indigo"
                />
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-zinc-900">
                      {sim.personaName}
                    </span>
                    <span className="text-xs text-zinc-500">{sim.personaRole}</span>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      STATUS_STYLE[sim.alignmentStatus]
                    }`}
                  >
                    {STATUS_LABEL[sim.alignmentStatus]}
                  </span>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div
                    key={`surface-${followupFlash}`}
                    className={`rounded-xl border border-zinc-200 bg-zinc-50 p-4 ${
                      followupFlash > 0 ? "followup-flash" : ""
                    }`}
                  >
                    <div className="mb-2 text-[11px] font-medium text-zinc-500">
                      表面回复
                    </div>
                    <p className="text-sm leading-relaxed text-zinc-800">
                      {sim.surfaceReply}
                    </p>
                  </div>
                  <div
                    key={`subtext-${followupFlash}`}
                    className={`rounded-xl border border-amber-200 bg-amber-50/50 p-4 ${
                      followupFlash > 0 ? "followup-flash" : ""
                    }`}
                  >
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      真实潜台词解码
                    </div>
                    <p className="text-sm leading-relaxed text-zinc-700">
                      {sim.hiddenSubtext}
                    </p>
                  </div>
                </div>

                {sim.nextStepTip ? (
                  <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3 text-sm text-indigo-800">
                    <span className="font-medium">下一步建议：</span>
                    {sim.nextStepTip}
                  </div>
                ) : null}
              </section>
            ) : null}

            {/* (b) 改写后的消息 */}
            {hasFinalMessage ? (
            <section className="rounded-2xl border-2 border-indigo-200 bg-white p-5 shadow-sm">
              <SectionTitle
                icon={<ClipboardCopy className="h-4 w-4" />}
                title={asking ? "可以这样告诉对方" : "改写后的消息"}
                subtitle={`目标语言：${result.calibratedOutput.targetLanguageLabel}`}
                accent="emerald"
              />
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-500">
                    一键复制，直接发给对方
                  </span>
                  <button
                    type="button"
                    onClick={copyMessage}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    )}
                    {copied ? "已复制" : "复制话术"}
                  </button>
                </div>
                <p className="whitespace-pre-wrap text-base leading-relaxed text-zinc-800">
                  {result.calibratedOutput.finalMessage}
                </p>
              </div>
            </section>
            ) : null}

            {/* (c) 知乎证据 */}
            {(hasZhihu || zhihuCount > 0) ? (
              <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
                <SectionTitle
                  icon={<MessageSquare className="h-4 w-4" />}
                  title="知乎社区一手踩坑现实"
                  subtitle="知乎搜索"
                  accent="amber"
                />
                {zhihuCount < 2 ? (
                  <p className="text-sm leading-relaxed text-zinc-500">
                    知乎相关讨论较少，本次主要参考全网规范与公开资料。
                  </p>
                ) : (
                  <>
                <p className="mb-3 text-sm leading-relaxed text-zinc-700">
                  {result.zhihuLivedReality.summary}
                </p>
                <ul className="mb-4 space-y-1.5">
                  {result.zhihuLivedReality.keyPoints
                    .filter((p) => p.citationId && findCitation(p.citationId))
                    .map((p, i) => {
                      const c = findCitation(p.citationId!)!;
                      return (
                        <li key={i} className="flex gap-2 text-sm text-zinc-600">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400" />
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <CitationBadge id={p.citationId!} onOpen={openCitation} />
                              <a
                                href={c.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="hover:underline"
                              >
                                {p.text}
                              </a>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                              {p.quote ? (
                                <span className="text-zinc-400">“{p.quote}”</span>
                              ) : (
                                <span className="text-zinc-400">
                                  该要点来自综合归纳，未逐字引用原帖
                                </span>
                              )}
                              <span className="text-emerald-600">
                                — {c.authorName || c.authorOrDomain}
                              </span>
                              {typeof c.voteUpCount === "number" ? (
                                <span className="text-emerald-500"> · 赞 {c.voteUpCount}</span>
                              ) : null}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                </ul>
                <div className="flex flex-wrap gap-1.5">
                  {result.zhihuLivedReality.citationIds
                    .filter((id) => findCitation(id))
                    .map((id) => (
                      <CitationBadge key={id} id={id} onOpen={openCitation} />
                    ))}
                </div>

                {citations.filter((c) => c.sourceType === "zhihu").slice(0, 2).length > 0 ? (
                  <div className="mt-4 space-y-2">
                    <div className="text-[11px] font-medium text-emerald-700">
                      知乎一手证据 · 直接阅读
                    </div>
                    {citations
                      .filter((c) => c.sourceType === "zhihu")
                      .slice(0, 2)
                      .map((c) => (
                        <a
                          key={c.id}
                          href={c.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block rounded-lg border border-emerald-200 bg-white p-3 transition-colors hover:border-emerald-300"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[13px] font-semibold leading-snug text-zinc-800">
                              {c.title}
                            </span>
                            <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-emerald-600">
                            <span>{c.authorName || c.authorOrDomain}</span>
                            {typeof c.voteUpCount === "number" ? (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                <ThumbsUp className="h-3 w-3" />
                                {c.voteUpCount}
                              </span>
                            ) : null}
                            {typeof c.commentCount === "number" ? (
                              <span className="text-emerald-500">
                                {c.commentCount} 评论
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                            {c.snippet}
                          </p>
                        </a>
                      ))}
                  </div>
                ) : null}
                  </>
                )}
              </section>
            ) : null}

            {/* Bottom tabbed card: follow-up simulator + ecosystem draft */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <SectionTitle
                icon={<MessageSquare className="h-4 w-4" />}
                title="模拟对方追问"
                accent="indigo"
              />

                {followupLoading ? (
                  <div className="mb-4 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                    {PROGRESS_STEPS.map((label, i) => {
                      const state =
                        i < followupStep ? "done" : i === followupStep ? "active" : "pending";
                      return (
                        <div key={i} className="flex items-center gap-2.5 text-xs">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                              state === "done"
                                ? "bg-emerald-100 text-emerald-700"
                                : state === "active"
                                  ? "bg-indigo-600 text-white"
                                  : "bg-zinc-100 text-zinc-400"
                            }`}
                          >
                            {state === "done" ? (
                              <Check className="h-3 w-3" />
                            ) : state === "active" ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              i + 1
                            )}
                          </span>
                          <span
                            className={
                              state === "done"
                                ? "text-emerald-700"
                                : state === "active"
                                  ? "text-zinc-900"
                                  : "text-zinc-400"
                            }
                          >
                            {label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                <div>
                  <p className="mb-2 text-xs text-zinc-500">
                    发送一句追问，看看能否把对方状态从「礼貌防御」推向「真诚对齐」
                  </p>
                  <div className="mb-3 grid gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() =>
                        runFollowup("这个时间点真的很关键，希望你们能给出一个明确的时间承诺。")
                      }
                      disabled={followupLoading}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50"
                    >
                      <span className="font-semibold">继续施压</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runFollowup("抱歉，可能是我之前催得太紧了，我们先放慢节奏，你告诉我什么节奏更合适。")
                      }
                      disabled={followupLoading}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-xs text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50"
                    >
                      <span className="font-semibold">道歉并让步</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runFollowup("方便的话，想听听你真实的顾虑是什么？有什么我可以帮你解决的？")
                      }
                      disabled={followupLoading}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-left text-xs text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <span className="font-semibold">直接问没说出口的顾虑</span>
                    </button>
                  </div>
                  {prevAlignment && result.recipientSimulation ? (
                    <div className="mb-2 flex items-center gap-2 text-xs text-zinc-600">
                      <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 font-semibold">
                        {STATUS_LABEL[prevAlignment]}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                        {STATUS_LABEL[result.recipientSimulation.alignmentStatus]}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex gap-2">
                    <input
                      value={followupInput}
                      onChange={(e) => setFollowupInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void runFollowup();
                      }}
                      placeholder="例如：这周最卡你们的是什么？我这边可以协调资源支持…"
                      className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                    />
                    <button
                      type="button"
                      onClick={() => runFollowup()}
                      disabled={followupLoading || !followupInput.trim()}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {followupLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      发送追问测试
                    </button>
                  </div>
                  {followupError ? (
                    <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {followupError}
                    </div>
                  ) : null}
                </div>
            </section>

            {/* 查看详细分析（折叠） */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <button
                type="button"
                onClick={() => setDetailsOpen((v) => !v)}
                className="flex w-full items-center justify-between"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                  <ChevronDown
                    className={`h-4 w-4 text-zinc-400 transition-transform ${
                      detailsOpen ? "rotate-180" : ""
                    }`}
                  />
                  查看详细分析
                </span>
                <span className="text-xs text-zinc-400">
                  {detailsOpen ? "收起" : "展开"}
                </span>
              </button>
              {detailsOpen ? (
                <div className="mt-4 space-y-4">
            {/* 逐句改写对照 */}
            {hasDiff ? (
              <div className="space-y-2.5">
                {result.calibratedOutput.diffHighlights.map((d, i) => (
                  <div key={i} className="rounded-xl border border-zinc-200 bg-white p-4">
                    <div className="flex items-start gap-2 text-sm">
                      <span className="shrink-0 text-zinc-400">
                        {d.isExample ? "常见直译说法（示意）" : "原句"}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 ${
                          d.isExample
                            ? "bg-amber-50 text-amber-700"
                            : "bg-red-50 text-red-700 line-through decoration-red-300"
                        }`}
                      >
                        {d.originalPhrase}
                      </span>
                    </div>
                    <div className="my-2 flex items-center gap-2 text-zinc-300">
                      <ArrowRight className="h-4 w-4" />
                    </div>
                    <div className="flex items-start gap-2 text-sm">
                      <span className="shrink-0 text-zinc-400">校准</span>
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-800">
                        {d.calibratedPhrase}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-indigo-50/60 px-3 py-2 text-xs text-indigo-700">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{d.culturalReason}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {/* 行动清单 */}
            {hasChecklist ? (
              <div>
                <div className="mb-2 text-xs font-medium text-zinc-500">行动清单</div>
                <ul className="space-y-1.5">
                  {result.calibratedOutput.actionChecklist.map((item, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-zinc-700">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                        <Check className="h-3 w-3" />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* 知乎直答一手研判 */}
            {result.zhidaInsight ? (
              <section className="rounded-2xl border border-violet-200 bg-violet-50/40 p-5">
                <SectionTitle
                  icon={<Sparkles className="h-4 w-4" />}
                  title="知乎直答一手研判"
                  subtitle="由直答大模型基于实时检索给出的真实研判原文"
                />
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">
                  {result.zhidaInsight}
                </p>
              </section>
            ) : null}

            {/* Reality Gap Meter（仅当模型产出了 gapSummary 且非低风险时展示） */}
            {hasGap && !lowRisk ? (
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <div className="mt-0.5 text-zinc-400">
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold tracking-tight text-zinc-900">
                        现实落差计
                      </h3>
                      <p className="text-xs text-zinc-500">
                        官方规范 vs 一线踩坑现实之间的差距，越高越需要校准
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQueryOpen((v) => !v)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-indigo-200 hover:bg-indigo-50/50"
                  >
                    <Search className="h-3.5 w-3.5" />
                    检索词拆解
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        queryOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-3xl font-semibold tabular-nums text-zinc-900">
                    {result.realityGapScore}
                    <span className="ml-1 text-sm font-normal text-zinc-400">/ 100</span>
                  </div>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className={`h-full rounded-full transition-all ${gapColor(
                        result.realityGapScore,
                      )}`}
                      style={{ width: `${result.realityGapScore}%` }}
                    />
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-zinc-600">
                  {result.gapSummary}
                </p>
                <p className="mt-1.5 text-xs text-zinc-400">
                  分值随识别到的高风险摩擦点数量增加。
                </p>

                {queryOpen ? (
                  <div className="mt-4 space-y-2 border-t border-zinc-100 pt-4">
                    {result.regionLabel ? (
                      <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                        <Globe className="h-3.5 w-3.5 text-zinc-400" />
                        对方地区：{result.regionLabel}
                      </div>
                    ) : null}
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="flex-1 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
                        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                          <MessageSquare className="h-3.5 w-3.5" />
                          知乎检索词
                        </div>
                        <div className="text-sm text-zinc-800">
                          {result.searchQueriesUsed.zhihuQuery}
                        </div>
                      </div>
                      <div className="flex-1 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3">
                        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-indigo-700">
                          <Globe className="h-3.5 w-3.5" />
                          全网检索词
                        </div>
                        <div className="text-sm text-zinc-800">
                          {result.searchQueriesUsed.webQuery}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            {/* 官方规则与本地规范（全网） */}
            {hasOfficial ? (
              <section className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5">
                <SectionTitle
                  icon={<Globe className="h-4 w-4" />}
                  title="官方规则与本地规范"
                  subtitle="全网搜索"
                />
                <p className="mb-3 text-sm leading-relaxed text-zinc-700">
                  {result.officialGlobalView.summary}
                </p>
                <ul className="mb-4 space-y-1.5">
                  {result.officialGlobalView.keyPoints
                    .filter((p) => p.citationId && findCitation(p.citationId))
                    .map((p, i) => {
                      const c = findCitation(p.citationId!)!;
                      return (
                        <li key={i} className="flex gap-2 text-sm text-zinc-600">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-indigo-400" />
                          <a
                            href={c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:underline"
                          >
                            {p.text}
                          </a>
                        </li>
                      );
                    })}
                </ul>
                <div className="flex flex-wrap gap-1.5">
                  {result.officialGlobalView.citationIds
                    .filter((id) => findCitation(id))
                    .map((id) => (
                      <CitationBadge key={id} id={id} onOpen={openCitation} />
                    ))}
                </div>
              </section>
            ) : null}

            {/* Hidden Friction Alerts */}
            {hasFrictions && !lowRisk ? (
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <SectionTitle
                  icon={<ShieldCheck className="h-4 w-4" />}
                  title="隐藏摩擦点预警"
                  subtitle="容易被官方指南忽略、但实操里最容易翻车的隐性雷区"
                />
                <div className="grid gap-3 md:grid-cols-3">
                  {result.hiddenFrictions.map((f, i) => (
                    <div
                      key={i}
                      className={`rounded-xl border p-4 ${
                        f.severity === "high"
                          ? "border-amber-200 bg-amber-50/50"
                          : "border-zinc-200 bg-zinc-50"
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-zinc-900">
                          {f.title}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            f.severity === "high"
                              ? "border-amber-200 bg-amber-100 text-amber-700"
                              : "border-zinc-200 bg-white text-zinc-500"
                          }`}
                        >
                          {f.severity === "high" ? "高风险" : "中风险"}
                        </span>
                      </div>
                      <p className="mb-3 text-[15px] leading-relaxed text-zinc-600">
                        {f.explanation}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {f.citationIds.map((id) => {
                          const c = findCitation(id);
                          if (!c) return null;
                          return (
                            <a
                              key={id}
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] text-zinc-500 transition-colors hover:border-indigo-300 hover:text-indigo-700"
                            >
                              {id} · {c.authorName || c.authorOrDomain}
                              {typeof c.voteUpCount === "number"
                                ? ` · 赞 ${c.voteUpCount}`
                                : ""}
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
                </div>
              ) : null}
            </section>
          </div>
        ) : null}

        {/* Empty state */}
        {!result && !loading && !outOfScope ? (
          <div className="mt-6 rounded-2xl border border-dashed border-zinc-300 bg-white/50 px-6 py-14 text-center">
            <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
              <Sparkles className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-zinc-700">
              粘贴一条跨境消息，看看它该怎么说得体
            </p>
            <div className="mx-auto mt-5 flex max-w-2xl flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-center">
              {[
                "粘贴消息 / 选示例",
                "实时检索知乎社区 + 全网规范",
                "生成校准话术 + 对方潜台词",
              ].map((step, i) => (
                <div key={step} className="flex items-center gap-2 sm:gap-0">
                  <div className="flex flex-1 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                      {i + 1}
                    </span>
                    {step}
                  </div>
                  {i < 2 ? (
                    <span className="hidden px-1 text-zinc-300 sm:inline">→</span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </main>

      {/* Citations Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-zinc-900/30"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-indigo-500" />
                <span className="text-sm font-semibold text-zinc-900">
                  溯源引用库
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {activeCitation ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setActiveCitationId(null)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    ← 返回全部引用
                  </button>
                  <CitationDetail citation={activeCitation} />
                </div>
              ) : (
                <div className="space-y-3">
                  {citations.length === 0 ? (
                    <p className="py-8 text-center text-sm text-zinc-400">
                      暂无引用，请先运行一次诊断。
                    </p>
                  ) : (
                    citations.map((c) => (
                      <CitationDetail key={c.id} citation={c} />
                    ))
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

function CitationDetail({ citation }: { citation: CitationItem }) {
  const isWeb = citation.sourceType === "web";
  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span
          className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
            isWeb
              ? "border-indigo-200 bg-indigo-50 text-indigo-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          [{citation.id}] · {isWeb ? "全网" : "知乎"}
        </span>
        <a
          href={citation.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-indigo-600"
        >
          查看原文
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
      <h4 className="text-sm font-semibold leading-snug text-zinc-900">
        {citation.title}
      </h4>
      <div className="mt-1 text-[11px] text-zinc-500">{citation.authorOrDomain}</div>
      <p className="mt-2 text-xs leading-relaxed text-zinc-600">
        {citation.snippet}
      </p>
    </div>
  );
}
