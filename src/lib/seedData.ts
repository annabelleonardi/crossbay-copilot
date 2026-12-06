import type {
  CrossBayAnalysisResult,
  DirectionType,
  RoleType,
} from "@/types/crossbay";

// 生成真实可检索的知乎搜索链接（避免指向死链 question/000000000）。
function zhihuSearchUrl(query: string): string {
  return `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(query)}`;
}

export interface SeedScenario {
  id: string;
  title: string;
  chipLabel: string;
  direction: DirectionType;
  role: RoleType;
  sampleText: string;
  region: string;
  result: CrossBayAnalysisResult;
}

export const seedScenarios: SeedScenario[] = [
  {
    id: "jakarta-kpi",
    title: "出海印尼 · 催办周五死线与 KPI",
    chipLabel: "催办印尼同事怕伤面子",
    direction: "cn_to_id",
    role: "manager",
    sampleText:
      "周五前必须把 Q4 印尼业务 KPI 报表交上来，麻烦 Budi 团队务必准时完成，不要再拖到最后了。",
    region: "印尼（雅加达）",
    result: {
      searchQueriesUsed: {
        zhihuQuery: "印尼 出海 团队 管理 催办 deadline 面子 文化 怎么催",
        webQuery:
          "Indonesia workplace communication malu face culture power distance deadline management",
      },
      realityGapScore: 74,
      gapSummary:
        "官方跨文化指南把印尼职场概括为「高权力距离 + 间接沟通」，但知乎一线出海者普遍反映：印尼同事口头承诺（'Noted Pak'）不等于行动，当众催办会触发 'malu'（丢面子）导致沉默性失联，而非公开冲突。",
      officialGlobalView: {
        summary:
          "国际商务礼仪资料将印尼描述为高语境、关系导向的社会，职场沟通强调面子（malu）、和谐与对上级的尊重，直接公开催办被视为失礼。",
        keyPoints: [
          { text: "印尼职场权力距离高，下属倾向于避免公开反驳或拒绝上级", citationId: "WEB-1" },
          { text: "'malu'（丢面子）文化下，公开点名/施压会造成关系损伤", citationId: "WEB-2" },
          { text: "间接沟通与关系维护优先于任务截止时间", citationId: "WEB-1" },
          { text: "本地规范建议私下、一对一、以协助口吻沟通", citationId: "WEB-2" },
        ],
        citationIds: ["WEB-1", "WEB-2"],
      },
      zhihuLivedReality: {
        summary:
          "知乎出海从业者的实操帖普遍警告：'对方说 Noted / yes 不代表会做'，公开催办会让对方在全组面前下不来台，结果是周五前突然失联、临时甩出未披露的 blocker，导致 KPI 报表开天窗。",
        keyPoints: [
          { text: "'Noted Pak' 是礼貌接收信号，不代表承诺完成", citationId: "ZH-1" },
          { text: "当众催办等于让对方在全组面前丢面子，容易触发消极抵抗", citationId: "ZH-2" },
          { text: "真正的阻塞往往拖到死线当天才暴露", citationId: "ZH-1" },
          { text: "老手会提前私聊确认 blocker，而非在群里施压", citationId: "ZH-2" },
        ],
        citationIds: ["ZH-1", "ZH-2"],
      },
      hiddenFrictions: [
        {
          title: "公开点名 vs 私下确认",
          explanation:
            "在群聊/会议里当众催办会让对方在全组面前丢面子（malu），触发的是消极回避而非拒绝。",
          severity: "high",
          citationIds: ["ZH-1", "WEB-1"],
        },
        {
          title: "Noted 不等于交付承诺",
          explanation:
            "'Noted Pak, we will try our best' 是维持和谐的话术，实际进度可能停滞，需用'我先帮你看下还有什么卡点'替代'你什么时候给我'。",
          severity: "high",
          citationIds: ["ZH-2"],
        },
        {
          title: "死线前的沉默失联",
          explanation:
            "高压催办会让对方隐藏 blocker 直到周五，把 KPI 风险后置；提前 1-2 天私下对齐可提前暴露风险。",
          severity: "medium",
          citationIds: ["ZH-1", "WEB-2"],
        },
      ],
      calibratedOutput: {
        targetLanguageLabel: "印尼商务英语（含敬称 Pak）",
        finalMessage:
          "Hi [Name], hope the Q4 data collection is going smoothly. For the Friday report, I'd love to align early — could we have a quick private catch-up today or tomorrow to walk through any blockers together? If anything needs more time or resources on my side, just flag it and we'll sort it out. No pressure to have everything perfect — I'm here to support. Terima kasih banyak.",
        diffHighlights: [
          {
            originalPhrase: "周五前必须把 Q4 印尼业务 KPI 报表交上来",
            calibratedPhrase:
              "For the Friday report, I'd love to align early and walk through any blockers together.",
            culturalReason:
              "把命令式死线改为「提前对齐 + 共同排查卡点」，避免公开施压触发 malu。",
          },
          {
            originalPhrase: "麻烦 Budi 团队务必准时完成",
            calibratedPhrase:
              "If anything needs more time or resources on my side, just flag it and we'll sort it out.",
            culturalReason:
              "用「我先提供支持」的协助口吻替代质问，维护对方面子并诱导主动暴露 blocker。",
          },
          {
            originalPhrase: "不要再拖到最后了",
            calibratedPhrase:
              "No pressure to have everything perfect — I'm here to support. Terima kasih banyak.",
            culturalReason:
              "加入印尼语致谢与「不要求完美」的缓和，降低防御并维系关系。",
          },
        ],
        actionChecklist: [
          "提前 1-2 天私下 1:1 对齐，而非周五当天催办",
          "把「催结果」改成「问卡点 + 我能帮什么」",
          "在正式群聊之外建立单独沟通通道",
          "用「Pak + 名字」的敬称，结尾加印尼语致谢",
          "预留周五下午的兜底方案（提前要 draft）",
        ],
      },
      recipientSimulation: {
        personaName: "Budi Santoso",
        personaRole: "雅加达本地运营负责人（Ops Lead）",
        surfaceReply:
          "Noted Pak, we will try our best to align with the Friday deadline.",
        hiddenSubtext:
          "在同事面前被点名，觉得很没面子；其实本地数据接口这周一直报错，但他不好意思现在说，打算拖到周五再解释。",
        alignmentStatus: "polite_resistance",
        nextStepTip:
          "别在群里继续追问「能不能完成」，改约一次 1:1，开场问「这周最卡你的是什么」，先把 blocker 拉出来。",
      },
      zhihuEcosystemDraft: {
        postType: "question",
        suggestedTitle: "出海印尼：怎么催周五死线，才不会让本地团队觉得被打脸？",
        bodyDraft:
          "最近带雅加达本地团队，每到季度 KPI 死线就头疼。印尼同事口头都说 'Noted Pak'，但实际进度经常到周五才暴露一堆 blocker，当众催又怕触发 'malu'（丢面子）。\n\n想请教在印尼带过团队的前辈：死线前 1-2 天到底该怎么私聊对齐？用什么样的开场才既保住 KPI 又不得罪人？欢迎分享你们踩过的坑。",
        targetTopicTags: ["出海", "印尼", "跨境电商", "团队管理"],
      },
      citations: [
        {
          id: "WEB-1",
          sourceType: "web",
          title: "Indonesia Business Culture: High Power Distance & Malu",
          authorOrDomain: "Commisceo Global",
          snippet:
            "Indonesian workplace communication is indirect and relationship-driven; public criticism causes 'malu' (loss of face) and damages trust.",
          url: "https://www.commisceo-global.com/resources/country-guides/indonesia-guide",
        },
        {
          id: "WEB-2",
          sourceType: "web",
          title: "Doing Business in Indonesia: Communication & Hierarchy",
          authorOrDomain: "Hofstede Insights",
          snippet:
            "Indonesia scores high on power distance; subordinates avoid contradicting superiors and prefer private, supportive guidance.",
          url: "https://www.hofstede-insights.com/country-comparison-tool",
        },
        {
          id: "ZH-1",
          sourceType: "zhihu",
          title: "出海印尼带团队，为什么同事总说 'Noted' 但事情推不动？",
          authorOrDomain: "知乎 · 东南亚出海老炮",
          snippet:
            "印尼同事说 'Noted Pak' 只是收到信号，不代表会做。当众催一次，接下来一周都在「装忙」，最后死线当天才给你甩一堆问题。",
          url: zhihuSearchUrl("印尼 出海 团队 催办 deadline 面子 文化"),
        },
        {
          id: "ZH-2",
          sourceType: "zhihu",
          title: "在印尼做业务，如何既保住 KPI 又不得罪本地团队？",
          authorOrDomain: "知乎 · 跨境运营手记",
          snippet:
            "催办最忌讳在群里点名，等于当众打脸。老手的做法是提前两天私聊，开场先问「哪里卡住了」，blocker 会提前浮出来。",
          url: zhihuSearchUrl("印尼 做业务 KPI 本地团队 沟通"),
        },
      ],
    },
  },
  {
    id: "hk-compliance",
    title: "深港协作 · 敏捷灰度 vs 合规流程",
    chipLabel: "灰度上线怕合规不批",
    direction: "sz_to_hk",
    role: "product_ops",
    sampleText:
      "跟香港合规合作方 Sarah 说：我们想快速灰度上线一个新 MVP，边跑边改，先把用户反馈跑出来再补流程。",
    region: "香港",
    result: {
      searchQueriesUsed: {
        zhihuQuery: "香港 合规 敏捷 灰度 上线 审批 流程 沟通 踩坑",
        webQuery:
          "Hong Kong financial institution compliance change management MVP rollout approval process",
      },
      realityGapScore: 68,
      gapSummary:
        "面向香港机构/合规伙伴时，深圳团队的「快速灰度、边跑边改」叙事会被解读为「流程失控、风险敞口不明」；而知乎实操者强调，香港同事更看重书面依据、风险清单与阶段化承诺，而非速度本身。",
      officialGlobalView: {
        summary:
          "香港金融与机构环境以强监管、书面留痕、风控优先著称；合作方（尤其合规条线）期望任何上线都有明确的审批、回滚与责任界定。",
        keyPoints: [
          { text: "香港机构强调合规、审计留痕与风险问责", citationId: "WEB-1" },
          { text: "变更上线需经过正式审批与阶段化 sign-off", citationId: "WEB-2" },
          { text: "口头「快速迭代」不被视作优点，反而增加风险敞口", citationId: "WEB-1" },
          { text: "合作沟通偏好书面、结构化、可追溯", citationId: "WEB-2" },
        ],
        citationIds: ["WEB-1", "WEB-2"],
      },
      zhihuLivedReality: {
        summary:
          "知乎大湾区/深港协作话题下，一线产品同学反复提醒：对香港合规伙伴说「先灰度跑一下再说」是最容易踩雷的一句话，对方会立刻转入防御；正确姿势是「灰度方案 + 风险清单 + 回滚预案 + 分阶段审批」打包呈现。",
        keyPoints: [
          { text: "「快速灰度/边跑边改」会被香港合规方读作「流程失控」", citationId: "ZH-1" },
          { text: "合规方关心的是「出事谁负责、怎么回滚」，而非上线速度", citationId: "ZH-2" },
          { text: "先给书面风险清单，再谈节奏，信任才能建立", citationId: "ZH-1" },
          { text: "分阶段小步灰度 + 每阶段 sign-off 是双方都能接受的折中", citationId: "ZH-2" },
        ],
        citationIds: ["ZH-1", "ZH-2"],
      },
      hiddenFrictions: [
        {
          title: "「快速迭代」被读作「风险失控」",
          explanation:
            "对合规方强调速度，反而触发其对风险敞口与问责的担忧，进入防御姿态。",
          severity: "high",
          citationIds: ["ZH-1", "WEB-1"],
        },
        {
          title: "口头承诺 vs 书面留痕",
          explanation:
            "香港机构需要可审计的书面依据，口头「没问题」无法作为合规依据，需提前准备风险与回滚文档。",
          severity: "high",
          citationIds: ["WEB-2"],
        },
        {
          title: "灰度范围界定模糊",
          explanation:
            "若不说清灰度的人群、数据、时长与回滚触发条件，对方会默认「全量风险」，直接拒绝。",
          severity: "medium",
          citationIds: ["ZH-2"],
        },
      ],
      calibratedOutput: {
        targetLanguageLabel: "香港职场专业英语（书面、结构化）",
        finalMessage:
          "Hi [Name], following our call, I've prepared a phased rollout proposal for your review. Stage 1 covers a controlled gray-release limited to X users for 48 hours, with a documented risk register, rollback criteria, and success metrics attached. We'd like to schedule a compliance sign-off at each stage before proceeding. Could you let us know the review turnaround so we can plan the timeline accordingly? Happy to walk through the details with your risk team.",
        diffHighlights: [
          {
            originalPhrase: "我们想快速灰度上线一个新 MVP",
            calibratedPhrase:
              "Stage 1 covers a controlled gray-release limited to X users for 48 hours, with a documented risk register and rollback criteria.",
            culturalReason:
              "用「分阶段 + 受控灰度 + 风险与回滚清单」替代「边跑边改」，把风险敞口显性化。",
          },
          {
            originalPhrase: "边跑边改",
            calibratedPhrase:
              "We'd like to schedule a compliance sign-off at each stage before proceeding.",
            culturalReason:
              "把「事后修补」改为「阶段化审批 sign-off」，满足香港机构对流程与问责的要求。",
          },
          {
            originalPhrase: "先把用户反馈跑出来再补流程",
            calibratedPhrase: "Happy to walk through the details with your risk team.",
            culturalReason:
              "用「主动邀请风控共同评审」替代主观背书，建立可审计的信任。",
          },
        ],
        actionChecklist: [
          "上线前先交付书面风险清单与回滚预案",
          "把方案拆成「受控灰度 + 分阶段 sign-off」",
          "明确灰度的人群/数据/时长/回滚触发条件",
          "主动邀请合规/风控团队共同评审",
          "邮件/文档留痕，避免纯口头承诺",
        ],
      },
      recipientSimulation: {
        personaName: "Sarah Chan",
        personaRole: "香港机构合规与合作伙伴负责人",
        surfaceReply:
          "Thanks for the proposal. We'll need to review this with our risk and compliance team before we can proceed.",
        hiddenSubtext:
          "她对你「快速上线」的表述高度警惕，脑子里全是监管与审计风险；如果你能主动给出一份可回滚、可追责的书面方案，她其实愿意推进。",
        alignmentStatus: "cautious_openness",
        nextStepTip:
          "补一份一页纸的灰度风险清单（含回滚标准），并主动提出「先由风控团队评审」，把她的担忧变成可执行的分工。",
      },
      zhihuEcosystemDraft: {
        postType: "experience_pin",
        suggestedTitle: "踩坑复盘：和香港合规团队推「灰度上线」，一句话差点谈崩",
        bodyDraft:
          "背景：深圳产品团队想快速灰度一个 MVP，香港合规合作方却极看重流程。\n\n踩坑：开口就说「边跑边改」→ 对方立刻切防御，会议直接僵住。\n\n转机：把方案重写成「受控灰度 + 风险清单 + 回滚预案 + 分阶段 sign-off」，并主动邀请风控团队一起评审。\n\n心得：对香港机构，速度从来不是卖点；可回滚、可追责的书面方案，才是建立信任的入场券。",
        targetTopicTags: ["深港协作", "合规", "产品出海", "大湾区"],
      },
      citations: [
        {
          id: "WEB-1",
          sourceType: "web",
          title: "Regulatory Compliance in Hong Kong Financial Services",
          authorOrDomain: "HKMA",
          snippet:
            "Hong Kong's financial institutions operate under a strong supervisory regime; changes require documented approval, audit trails and clear accountability.",
          url: "https://www.hkma.gov.hk/",
        },
        {
          id: "WEB-2",
          sourceType: "web",
          title: "Change Management Best Practices in Regulated Firms",
          authorOrDomain: "Deloitte Insights",
          snippet:
            "Regulated firms favour phased rollouts with risk registers, rollback plans, and stage-gate sign-offs over high-velocity 'ship and iterate' approaches.",
          url: "https://www2.deloitte.com/",
        },
        {
          id: "ZH-1",
          sourceType: "zhihu",
          title: "和香港合规团队对接产品，有哪些一踩就爆的雷？",
          authorOrDomain: "知乎 · 深港产品圈",
          snippet:
            "对香港合规方说「先灰度跑一下再说」是最危险的一句话，对方立刻切到防御模式。正确姿势是「灰度方案 + 风险清单 + 回滚预案 + 分阶段审批」一起给。",
          url: zhihuSearchUrl("香港 合规 敏捷 灰度 上线 踩坑"),
        },
        {
          id: "ZH-2",
          sourceType: "zhihu",
          title: "大湾区深港协作，敏捷团队怎么和香港机构打配合？",
          authorOrDomain: "知乎 · 湾区协作笔记",
          snippet:
            "香港合作方最在意「出事谁负责、怎么回滚」。先交书面风险清单再谈节奏，信任才建得起来；纯口头承诺在审计面前一文不值。",
          url: zhihuSearchUrl("大湾区 深港协作 敏捷 香港机构 配合"),
        },
      ],
    },
  },
  {
    id: "gba-onboarding",
    title: "湾区双城 · 深港实习与跨文化入职",
    chipLabel: "香港实习怕说错话",
    direction: "gba_ops",
    role: "intern_talent",
    sampleText:
      "我刚从深圳来香港实习，第一次和团队开会，不知道该说粤语还是普通话，也不太懂香港办公室的规矩。",
    region: "香港（大湾区）",
    result: {
      searchQueriesUsed: {
        zhihuQuery: "香港 实习 职场 新人 沟通 粤语 英语 潜规则 大湾区",
        webQuery:
          "Hong Kong workplace etiquette Cantonese English code-switching intern onboarding unwritten rules",
      },
      realityGapScore: 58,
      gapSummary:
        "表面看深港同城化、语言互通，但知乎与本地职场帖提醒：香港办公室有大量「不成文规矩」——粤语开场、中英夹杂的称呼与层级感、准时不等于准时下班、以及「把活做细」比「表现主动」更被看重，新人最怕踩的是这些隐性线。",
      officialGlobalView: {
        summary:
          "香港职场以专业、高效、尊重层级著称，商务沟通普遍使用粤语/英语，书面以英文为主；守时、得体和「做好本分」是基本预期。",
        keyPoints: [
          { text: "香港职场沟通以粤语/英语为主，书面多英文", citationId: "WEB-1" },
          { text: "尊重层级与正式称呼，注意中英夹杂的职场语感", citationId: "WEB-2" },
          { text: "守时与得体是被高度重视的职业素养", citationId: "WEB-1" },
          { text: "新人应先「做好本分」再谈主动表现", citationId: "WEB-2" },
        ],
        citationIds: ["WEB-1", "WEB-2"],
      },
      zhihuLivedReality: {
        summary:
          "知乎大湾区实习/求职帖反复提到：香港办公室里没人会专门教你「潜规则」——开会默认粤语、邮件突然切英文、同事之间用英文名/职衔、下班时间不等于可以走——这些「不成文规矩」才是新人最容易翻车的地方。",
        keyPoints: [
          { text: "开会默认粤语，普通话新人需提前确认沟通语言", citationId: "ZH-1" },
          { text: "邮件/文档以英文为主，中英夹杂的称呼要注意分寸", citationId: "ZH-2" },
          { text: "香港职场重「把活做细」，夸夸其谈不如交付细节", citationId: "ZH-1" },
          { text: "下班时间≠可以走，注意观察团队的实际节奏", citationId: "ZH-2" },
        ],
        citationIds: ["ZH-1", "ZH-2"],
      },
      hiddenFrictions: [
        {
          title: "语言切换的隐性门槛",
          explanation:
            "粤语/英语/普通话三语切换中，新人若在正式场合突然切普通话或语气过随意，会被认为「不够专业」。",
          severity: "high",
          citationIds: ["ZH-1", "WEB-1"],
        },
        {
          title: "称呼与层级的失当",
          explanation:
            "中英夹杂的称呼（英文名 vs 职衔 vs 哥/姐）分寸拿捏不当，容易显得冒犯或生分。",
          severity: "medium",
          citationIds: ["ZH-2"],
        },
        {
          title: "「做好本分」被误读为「不积极」",
          explanation:
            "香港职场更看重交付细节与靠谱，过度表现反而被视为浮躁；新人需平衡主动与稳妥。",
          severity: "medium",
          citationIds: ["ZH-1", "WEB-2"],
        },
      ],
      calibratedOutput: {
        targetLanguageLabel: "香港职场英语（新人入职沟通）",
        finalMessage:
          "Hi [Name], thank you again for the onboarding walkthrough this morning. I've noted the key responsibilities and will prioritise getting the first task done accurately. Just to confirm the working language for team meetings — is Cantonese fine, and should written communication default to English? I'll follow the team's usual practice. Please let me know if there's anything I should prepare before tomorrow.",
        diffHighlights: [
          {
            originalPhrase: "不知道该说粤语还是普通话",
            calibratedPhrase:
              "Thank you for the onboarding walkthrough. I've noted the key responsibilities.",
            culturalReason:
              "用克制的感谢替代过度热情开场，符合香港职场「得体、不喧宾夺主」的语感。",
          },
          {
            originalPhrase: "第一次和团队开会",
            calibratedPhrase:
              "Just to confirm the working language for team meetings — is Cantonese fine, and should written communication default to English?",
            culturalReason:
              "主动询问并表态「跟随团队惯例」，避免让对方为语言迁就而尴尬。",
          },
          {
            originalPhrase: "不太懂香港办公室的规矩",
            calibratedPhrase:
              "I'll prioritise getting the first task done accurately.",
            culturalReason:
              "强调「做得准」而非「做得快」，契合香港职场重交付细节的取向。",
          },
        ],
        actionChecklist: [
          "入职前确认团队的正式沟通语言（粤语/英语/普通话）",
          "邮件与文档默认英文，口语先观察再跟随",
          "注意称呼分寸：英文名 + 职衔，慎用哥/姐",
          "先把手头任务做细做准，再逐步展现实力",
          "观察团队实际下班节奏，不贸然早退",
        ],
      },
      recipientSimulation: {
        personaName: "Kevin Leung",
        personaRole: "香港团队直属主管（Line Manager）",
        surfaceReply:
          "Welcome aboard. For meetings we usually speak Cantonese, but I can switch to English or Mandarin if needed. Written comms default to English.",
        hiddenSubtext:
          "他欣赏你主动问清楚沟通语言的做法，觉得你「懂事」；但也在观察你第一个任务能不能做得细致靠谱，而不是急着表现。",
        alignmentStatus: "cautious_openness",
        nextStepTip:
          "回一句「明白，我跟随团队惯例，遇到不懂的会提前问」，并把第一个任务做成一份细致的清单，主动交付可复核的细节。",
      },
      zhihuEcosystemDraft: {
        postType: "question",
        suggestedTitle: "深港双城：新人入职香港团队，粤语/英语/普通话到底怎么切换？",
        bodyDraft:
          "刚从深圳到香港实习，第一次开会就懵了：大家默认粤语，邮件突然切英文，同事之间用英文名 + 职衔。\n\n想请教港漂前辈：新人到底该怎么处理三语切换？书面沟通是不是一律英文？还有哪些没人明说的办公室潜规则最容易踩雷？",
        targetTopicTags: ["深港双城", "香港职场", "实习", "大湾区"],
      },
      citations: [
        {
          id: "WEB-1",
          sourceType: "web",
          title: "Hong Kong Business Etiquette & Communication",
          authorOrDomain: "Commisceo Global",
          snippet:
            "Cantonese and English are the main business languages in Hong Kong; written communication often defaults to English, and formality/punctuality are highly valued.",
          url: "https://www.commisceo-global.com/resources/country-guides/hong-kong-guide",
        },
        {
          id: "WEB-2",
          sourceType: "web",
          title: "Working Culture in Hong Kong: Hierarchy & Work Ethic",
          authorOrDomain: "Hofstede Insights",
          snippet:
            "Hong Kong workplaces balance strong hierarchy with a merit-based work ethic; doing your role well is valued over overt self-promotion.",
          url: "https://www.hofstede-insights.com/",
        },
        {
          id: "ZH-1",
          sourceType: "zhihu",
          title: "在香港实习/工作，有哪些没人明说但新人必踩的潜规则？",
          authorOrDomain: "知乎 · 港漂职场记",
          snippet:
            "开会默认粤语、邮件突然切英文、同事用英文名 + 职衔……这些「不成文规矩」没人专门教，新人一上来就翻车。",
          url: zhihuSearchUrl("香港 实习 职场 潜规则"),
        },
        {
          id: "ZH-2",
          sourceType: "zhihu",
          title: "深港双城实习，普通话新人怎么快速融入香港团队？",
          authorOrDomain: "知乎 · 湾区求职指南",
          snippet:
            "别急着表现，先把活做细做准。香港职场更认交付细节，夸夸其谈不如一份可复核的清单。",
          url: zhihuSearchUrl("深港双城 实习 普通话 融入 香港团队"),
        },
      ],
    },
  },
];

export function getScenario(id: string | undefined | null): SeedScenario | undefined {
  if (!id) return undefined;
  return seedScenarios.find((s) => s.id === id);
}

// 首屏「起点场景」卡片：每个预填一条真实示例消息 + 地区。
export interface StartPoint {
  id: string;
  title: string;
  description: string;
  message: string;
  region: string;
  direction: DirectionType;
  role: RoleType;
}

export const startPoints: StartPoint[] = [
  {
    id: "hk-work",
    title: "内地人在香港工作",
    description: "语言切换、办公室潜规则、融入本地团队",
    message:
      "我刚从内地调到香港工作，第一次参加团队周会，同事都用粤语讨论、邮件也全是英文，我有点跟不上。该主动问清楚沟通语言，还是先默默观察？",
    region: "香港",
    direction: "sz_to_hk",
    role: "intern_talent",
  },
  {
    id: "expat-team",
    title: "外派管理本地团队",
    description: "催办死线、跨文化管理、不伤面子",
    message:
      "周五前必须把 Q4 印尼业务 KPI 报表交上来，麻烦 Budi 团队务必准时完成，不要再拖到最后了。",
    region: "印尼（雅加达）",
    direction: "cn_to_id",
    role: "manager",
  },
  {
    id: "global-collab",
    title: "在跨国团队和海外同事协作",
    description: "给海外同事提反馈、催进度、不显得指责",
    message:
      "给美国合作同事写反馈，想说他目前方案推进太慢、需要加快节奏，但又不想让他觉得我在指责他。",
    region: "美国",
    direction: "gba_ops",
    role: "product_ops",
  },
  {
    id: "business-trip",
    title: "出差或外派前，了解当地",
    description: "商务礼仪、见面寒暄、本地习惯",
    message:
      "下个月要去印尼雅加达出差见客户，商务场合有什么本地习惯要注意",
    region: "印尼",
    direction: "cn_to_id",
    role: "manager",
  },
];
