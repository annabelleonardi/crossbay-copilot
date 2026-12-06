# CrossBay Copilot · 跨文化棱镜

面向跨境职场场景的 **AI 跨文化沟通引擎**：发送前，先知道对方会怎么读这句话。

用户粘贴一段要发给外国同事 / 客户 / 主管的消息（或直接提问出差、外派、跨国协作中的文化问题），工具会并行检索**知乎社区一手经验**与**全网公开资料**，给出：

- **对方表面回复 vs 真实潜台词**预演（含追问后的状态变化）
- **可直接复制发送**的校准话术（语言自动匹配目标地区，如日语草稿以「田中様」开头）
- 每条建议背后的**真实知乎帖**：作者、赞同数、原文链接，点开即可验证
- 可交互的**追问模拟器**：发送前把对话先「吵」一遍

> 本项目为知乎开放平台 Hackathon（S3 · AI × 出海）参赛作品，核心依赖知乎开放平台的 `zhihu_search`、`global_search` 与 `zhida`（直答）能力。
>
> 线上体验：[主站](https://qjlrfetpjjvl.usw-1.sealos.app/) ｜ [备用站点](https://bfnsiaqgmetm.sealosbja.site/) ｜ [产品说明计划书](docs/产品说明计划书.md)

## 功能亮点

- **实时双路检索**：每次分析都真实调用知乎开放平台 `zhihu_search`（社区）与 `global_search`（全网），每条引用都带真实 URL、作者（`AuthorName`）、赞同数（`VoteUpCount`）与评论数（`CommentCount`）。
- **经验式检索**：在主查询之外自动追加「去了 X 才知道」「在 X 工作是种怎样的体验」等社区一手经验查询，命中高赞真实经验帖（如「如何优雅的用英文催促工作进度？」191 赞），并按主题相关性 + 赞同数排序、过滤招聘 / 生活类无关帖。
- **排练式结果布局**：直接回答 → 对方表面回复 vs 真实潜台词 → 可复制校准话术 → 知乎一手证据 → 追问模拟，详细分析折叠收尾。
- **地区自动识别**：从消息内容推断目标地区与语言（如 "Tanaka-san" → 日本 / 商务敬语；"河内" → 越南），无需手动选择。
- **真实 AI 追问模拟器**：`/api/followup` 用大模型根据「原始草稿 + 校准话术 + 场景 + 对方画像 + 用户追问」动态生成对方的表面回复、真实潜台词、对齐状态变化与下一步建议。
- **诚实降级**：知乎相关讨论较少时如实标注「知乎相关讨论较少」，绝不编造引用或填充模板文案；空输入禁用提交，无关输入礼貌引导。
- **稳定性设计**：Zhihu 限流（Code 30001）自动重试 + 全局串行队列，单实例并发下每个结果仍保留引用；稀薄结果不写入缓存。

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
| `src/app/page.tsx` | 前端交互与结果渲染（排练式布局 + 追问模拟） |
| `src/app/api/analyze/route.ts` | 意图识别 + 经验式查询构造 + 实时检索 + LLM 合成 + 引用溯源 |
| `src/app/api/followup/route.ts` | AI 追问模拟器 |
| `src/lib/seedData.ts` | 四个场景起点（香港工作 / 外派管理 / 跨国协作 / 出差了解当地）+ 预设示例 |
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

## 部署

### 生产环境：Sealos（Docker）

线上主站与备用站点均部署在 [Sealos](https://sealos.io/) App Launchpad，通过 GitHub Actions 构建 Docker 镜像后部署，环境变量与本地一致（`ZHIHU_ACCESS_SECRET`、`ZHIHU_ZHIDA_MODEL`，可选 `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL`）。

### 备选方案：Cloudflare Workers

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
