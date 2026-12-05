# CrossBay Copilot · 跨文化棱镜

面向粤港澳大湾区与跨境出海场景的**AI 职场沟通诊断引擎**。用户粘贴一段要发出的跨境消息（或描述一个跨境协作难题），工具会并行检索**知乎社区一手踩坑现实**与**全网官方规范**，用大模型合成一份「可直接复制发送」的校准话术，并给出对方的潜台词预演、隐藏摩擦点预警，以及一条可以一键沉淀回知乎社区的 UGC 内容（提问 / 踩坑复盘）。

> 本项目为知乎开放平台 Hackathon 参赛作品，核心依赖知乎开放平台的 `zhihu_search`、`global_search` 与 `zhida`（直答）能力。

## 功能亮点

- **实时双路检索**：每次分析都真实调用知乎开放平台 `zhihu_search`（社区）与 `global_search`（全网），每条引用都带真实 URL、作者（`AuthorName`）、赞同数（`VoteUpCount`）与评论数（`CommentCount`）。
- **Answer-First 布局**：把「校准后可直接发送的话术 + 一键复制」放在最前，次之是对方潜台词与知乎一手证据，最后是可交互的追问模拟与知乎内容沉淀。
- **真实 AI 追问模拟器**：`/api/followup` 用大模型/直答根据「原始草稿 + 校准话术 + 场景 + 对方画像 + 用户追问」动态生成对方的表面回复、真实潜台词、对齐状态与下一步建议（仅在网络失败时才回退关键词规则）。
- **知乎直答一手研判**：当直答返回自然语言而非结构化 JSON 时，原文会被原样呈现在「知乎直答一手研判」卡片，而不是被 mock 文案顶替。
- **越界保护**：空输入会禁用提交按钮；完全无关输入会返回礼貌的越界引导，而不是伪造诊断。

## 架构

```
用户输入 (page.tsx)
   │  POST /api/analyze
   ├─ 越界/空输入检测 → 返回引导
   ├─ zhihu_search + global_search（知乎开放平台，实时）
   ├─ 大模型合成（LLM_API_KEY → DeepSeek / 回退 Zhida 直答）
   ├─ 引用重映射（按位置修正 [ZH-x]/[WEB-x]）
   └─ 返回完整 CrossBayAnalysisResult
   │
   └─ POST /api/followup（真实 AI 追问模拟，关键词仅兜底）
```

关键目录：

| 路径 | 职责 |
| --- | --- |
| `src/app/page.tsx` | 前端交互与结果渲染（Answer-First + 双 Tab） |
| `src/app/api/analyze/route.ts` | 实时检索 + LLM 合成 + 引用重映射 |
| `src/app/api/followup/route.ts` | AI 追问模拟器 |
| `src/lib/seedData.ts` | 三个种子场景（印尼催办 / 香港合规 / 深港实习） |
| `src/types/crossbay.ts` | 全量结果类型定义 |

## 知乎开放平台接口

| 接口 | 方法 | 说明 |
| --- | --- | --- |
| `https://developer.zhihu.com/api/v1/content/zhihu_search?Query=...&Count=5` | GET | 知乎社区检索 |
| `https://developer.zhihu.com/api/v1/content/global_search?Query=...&Count=5` | GET | 全网检索 |
| `https://developer.zhihu.com/v1/chat/completions` | POST | 知乎直答（`zhida-fast-1p5` 等） |

鉴权统一使用请求头：

```
Authorization: Bearer <ZHIHU_ACCESS_SECRET>
X-Request-Timestamp: <10 位 Unix 秒级时间戳>
Content-Type: application/json
```

## 本地启动

1. 安装依赖：

```bash
npm install
```

2. 配置环境变量（`.env.local`，已被 `.gitignore` 忽略，不会提交）：

```bash
# 知乎开放平台 Access Secret（个人中心新建）
ZHIHU_ACCESS_SECRET=

# 结构化 JSON 合成（DeepSeek，OpenAI 兼容）
LLM_API_KEY=
LLM_BASE_URL=https://api.deepseek.com
LLM_MODEL=deepseek-chat

# 知乎直答模型（LLM_API_KEY 为空时回退）
ZHIHU_ZHIDA_MODEL=zhida-fast-1p5
```

> 也可以只用 `ZHIHU_ACCESS_SECRET`（不设 `LLM_API_KEY`），工具会回退到知乎直答 `zhida-fast-1p5` 完成合成，纯靠知乎 API 即可运行。

3. 启动开发服务器：

```bash
npm run dev
```

4. 构建验证：

```bash
npm run build
```

浏览器打开 http://localhost:3000 即可使用。

## 部署到 Cloudflare Workers

本项目使用 [OpenNext Cloudflare 适配器](https://github.com/opennextjs/opennextjs-cloudflare)（`@opennextjs/cloudflare` + `wrangler`）部署到 Cloudflare Workers。

### 方式一：GitHub 导入

1. 把本仓库推送到 GitHub。
2. 打开 Cloudflare 控制台 → **Workers & Pages → Create → 连接到 GitHub**，选择本仓库并关联。
3. 在 **Settings → Variables and Secrets** 配置下方环境变量。

### 环境变量（Cloudflare 控制台）

在 Workers & Pages → `crossbay-copilot` → **Settings → Variables and Secrets** 中添加：

| 变量 | 类型 | 说明 |
| --- | --- | --- |
| `ZHIHU_ACCESS_SECRET` | Secret（加密） | 知乎开放平台 Access Secret |
| `ZHIHU_ZHIDA_MODEL` | Variable | 直答模型，默认 `zhida-fast-1p5` |

> 可选：若希望合成走 DeepSeek 而非直答，再加 Secret `LLM_API_KEY`，以及 Variable `LLM_BASE_URL=https://api.deepseek.com`、`LLM_MODEL=deepseek-chat`。

### 免费套餐 CPU 时间限制（重要）

Cloudflare Workers **免费套餐的 CPU 时间上限为 10ms，且无法调高**。`/api/analyze`、`/api/followup` 需要等待外部 API 返回（等待 I/O 不计入 CPU 时间），但 JSON 解析、Prompt 拼接、引用重映射等实际计算很容易超过 10ms，会触发 `CPU time limit exceeded`。

- 若要稳定运行，请升级到 **Workers Paid（$5/月）**，CPU 时间上限提升到 **30 秒（默认，最高 5 分钟）**，无需改动任何配置。
- 升级后无需修改 `wrangler.jsonc`。

### 命令行部署

```bash
npx wrangler login        # 1. 登录 Cloudflare（打开浏览器授权）
npm run deploy            # 2. 构建 + 部署（等价于 opennextjs-cloudflare build && deploy）
```

部署完成后，公开访问地址会显示在 `wrangler deploy` 输出中，形如：

```
https://crossbay-copilot.<你的账户子域>.workers.dev
```

也可在控制台 **Workers & Pages → crossbay-copilot** 页面顶部找到该 URL。
