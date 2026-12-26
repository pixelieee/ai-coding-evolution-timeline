import nodes from "./nodes.json" with { type: "json" };
import editorialFacts from "./nodeEditorialFacts.json" with { type: "json" };
import { getNodeResearch } from "./nodeSources.js";

export const GENEALOGY_UPDATED_AT = "2026.12";

export const TIMELINE_START_MONTH = 2017 * 12 + 5; // 2017.06
export const TIMELINE_END_MONTH = parseDateToMonth("2026-12-31");

export const ROOT_NODE = {
  id: "root-transformer",
  familyId: "root",
  familyName: "Google Brain",
  title: "Transformer (Attention Is All You Need)",
  shortTitle: "Transformer",
  subtitle: "Attention Is All You Need",
  date: "2017-06-12",
  tag: "起源论文 · 自注意力架构",
  summary:
    "Google Brain 团队发表《Attention Is All You Need》，提出完全基于自注意力机制的 Transformer 架构，奠定当代大语言模型与九大前沿模型家族的共同技术原点。",
  url: "https://arxiv.org/abs/1706.03762",
  sourceLabel: "arXiv · Vaswani et al., 2017",
  color: "#60a5fa",
};

// Piecewise chronological anchor points so 2017–2022 stays compact while the
// dense 2023–2026 frontier race expands with generous vertical breathing room.
const TIME_ANCHORS = [
  { month: 2017 * 12 + 5, u: 0.0 }, // 2017.06
  { month: 2018 * 12 + 0, u: 0.03 }, // 2018.01
  { month: 2020 * 12 + 0, u: 0.09 }, // 2020.01
  { month: 2022 * 12 + 0, u: 0.16 }, // 2022.01
  { month: 2023 * 12 + 0, u: 0.25 }, // 2023.01
  { month: 2024 * 12 + 0, u: 0.43 }, // 2024.01
  { month: 2025 * 12 + 0, u: 0.62 }, // 2025.01
  { month: 2026 * 12 + 0, u: 0.80 }, // 2026.01
  { month: TIMELINE_END_MONTH, u: 1.0 },
];

export const YEAR_TICKS = [2018, 2020, 2022, 2023, 2024, 2025, 2026];

export function parseDateToMonth(dateStr) {
  const parts = String(dateStr || "2017-06")
    .split("-")
    .map((n) => Number.parseInt(n, 10));
  const year = Number.isFinite(parts[0]) ? parts[0] : 2017;
  const month = Number.isFinite(parts[1]) ? Math.min(Math.max(parts[1], 1), 12) : 1;
  const day = Number.isFinite(parts[2]) ? Math.min(Math.max(parts[2], 1), 31) : 15;
  return year * 12 + (month - 1) + (day - 1) / 31;
}

export function formatMonthNumeric(monthVal) {
  const clamped = Math.min(Math.max(monthVal, TIMELINE_START_MONTH), TIMELINE_END_MONTH);
  const whole = Math.floor(clamped + 1e-6);
  const year = Math.floor(whole / 12);
  const month = (whole % 12) + 1;
  return `${year}.${String(month).padStart(2, "0")}`;
}

export function formatShortDate(dateStr) {
  const parts = String(dateStr || "").split("-");
  if (parts.length < 2) return dateStr || "";
  return `${parts[0].slice(2)}.${parts[1].padStart(2, "0")}`;
}

export function formatDisplayDate(dateStr) {
  return String(dateStr || "").replaceAll("-", ".");
}

export function monthToProgress(monthVal) {
  if (monthVal <= TIME_ANCHORS[0].month) return 0;
  const last = TIME_ANCHORS[TIME_ANCHORS.length - 1];
  if (monthVal >= last.month) return 1;
  for (let i = 0; i < TIME_ANCHORS.length - 1; i++) {
    const a = TIME_ANCHORS[i];
    const b = TIME_ANCHORS[i + 1];
    if (monthVal >= a.month && monthVal <= b.month) {
      const ratio = (monthVal - a.month) / (b.month - a.month);
      return a.u + ratio * (b.u - a.u);
    }
  }
  return 1;
}

export function progressToMonth(progress) {
  const u = Math.min(Math.max(progress, 0), 1);
  if (u <= 0) return TIME_ANCHORS[0].month;
  if (u >= 1) return TIME_ANCHORS[TIME_ANCHORS.length - 1].month;
  for (let i = 0; i < TIME_ANCHORS.length - 1; i++) {
    const a = TIME_ANCHORS[i];
    const b = TIME_ANCHORS[i + 1];
    if (u >= a.u && u <= b.u) {
      const ratio = (u - a.u) / (b.u - a.u);
      return a.month + ratio * (b.month - a.month);
    }
  }
  return TIMELINE_END_MONTH;
}

export function parseAtParam(atValue) {
  if (!atValue) return null;
  const match = String(atValue).match(/^(\d{4})(?:[-.](\d{1,2}))?$/);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = match[2] ? Math.min(Math.max(Number.parseInt(match[2], 10), 1), 12) : 6;
  const monthVal = year * 12 + (month - 1) + 0.5;
  return monthToProgress(Math.min(Math.max(monthVal, TIMELINE_START_MONTH), TIMELINE_END_MONTH));
}

const repoNodeById = new Map(nodes.map((item) => [item.id, item]));

function hydrateNode(raw, family) {
  const repoNode = raw.repoNodeId ? repoNodeById.get(raw.repoNodeId) : null;
  const editorial = raw.repoNodeId ? editorialFacts[raw.repoNodeId] : null;
  const research = repoNode ? getNodeResearch(repoNode) : null;

  const date = raw.date || repoNode?.date || "2024-01";
  const monthValue = parseDateToMonth(date);
  const progress = monthToProgress(monthValue);

  return {
    id: raw.id || `${family.id}-${raw.shortTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    familyId: family.id,
    familyName: family.name,
    vendor: family.vendor,
    color: family.color,
    repoNodeId: raw.repoNodeId || null,
    repoNode: repoNode || null,
    title: raw.title || repoNode?.title || raw.shortTitle,
    shortTitle: raw.shortTitle,
    date,
    monthValue,
    progress,
    isFlagship: Boolean(raw.isFlagship),
    tag: raw.tag || (raw.isFlagship ? "当前最新旗舰" : repoNode?.stage || "关键演进"),
    summary: raw.summary || editorial?.summary || repoNode?.summary || "",
    url: raw.url || research?.url || "",
    sourceLabel: raw.sourceLabel || research?.label || `${family.vendor} 官方发布`,
  };
}

const RAW_FAMILIES = [
  {
    id: "gpt",
    name: "GPT",
    vendor: "OpenAI",
    iconKey: "openai",
    color: "#10b981",
    colorBright: "#34d399",
    glowRgb: "16, 185, 129",
    pillInk: "#031610",
    milestones: [
      {
        shortTitle: "GPT-1",
        title: "GPT-1 (Generative Pre-Training)",
        date: "2018-06",
        tag: "解码器预训练起点",
        summary: "首次将无监督生成式预训练与有监督微调结合在 Decoder-only Transformer 上，验证通用语言表征迁移能力。",
        url: "https://openai.com/index/language-unsupervised/",
        sourceLabel: "OpenAI · Improving Language Understanding",
      },
      {
        shortTitle: "GPT-2",
        title: "GPT-2 (1.5B)",
        date: "2019-02",
        tag: "零样本泛化",
        summary: "1.5B 参数在 WebText 上展现跨任务零样本语言生成能力，开启大参数规模探索。",
        url: "https://openai.com/index/better-language-models/",
        sourceLabel: "OpenAI · Better Language Models",
      },
      {
        shortTitle: "GPT-3",
        title: "GPT-3 (175B)",
        date: "2020-06",
        tag: "上下文学习范式",
        summary: "175B 参数确立 In-Context Learning 与 Scaling Laws，证明少样本提示可直接驱动通用语言任务。",
        url: "https://arxiv.org/abs/2005.14165",
        sourceLabel: "arXiv · Language Models are Few-Shot Learners",
      },
      {
        shortTitle: "GPT-3.5",
        title: "GPT-3.5 / ChatGPT",
        date: "2022-11",
        repoNodeId: "node-084",
        tag: "全民对话入口",
      },
      {
        shortTitle: "GPT-4",
        title: "GPT-4",
        date: "2023-03",
        repoNodeId: "node-091",
        tag: "工程级推理跃迁",
      },
      {
        shortTitle: "GPT-4o",
        title: "GPT-4o",
        date: "2024-05",
        repoNodeId: "node-085",
        tag: "原生全模态实时",
      },
      {
        shortTitle: "o1-preview",
        title: "o1-preview",
        date: "2024-09-12",
        repoNodeId: "node-092",
        tag: "测试时推理拐点",
      },
      {
        shortTitle: "GPT-5",
        title: "GPT-5",
        date: "2025-08",
        repoNodeId: "node-094",
        tag: "统一推理与代理",
      },
      {
        shortTitle: "GPT-5.4",
        title: "GPT-5.4",
        date: "2026-03",
        repoNodeId: "node-089",
        tag: "长程电脑操作",
      },
      {
        shortTitle: "GPT-6 Astra",
        title: "GPT-6 Astra",
        date: "2026-09-03",
        repoNodeId: "node-201",
        tag: "新一代旗舰基座",
      },
      {
        shortTitle: "GPT-6.2 Astra",
        title: "GPT-6.2 Astra / Sol",
        date: "2026-11-17",
        tag: "Astra 与 Sol 双版本",
        summary: "GPT-6.2 在 ChatGPT、Codex 和 API 同步推出。Astra 面向复杂项目，Sol 侧重日常编程与写作。",
        url: "https://learn.chatgpt.com/docs/whats-new/gpt-62-astra-sol",
        sourceLabel: "OpenAI · GPT-6.2 Release Notes",
      },
      {
        shortTitle: "GPT-6.3 Astra",
        date: "2026-12-11",
        isFlagship: true,
        summary: "GPT-6.3 Astra 能直接理解音频和视频，根据演示构建并测试软件。Codex 和 Responses API 新增持续模式，允许模型在单个复杂任务上工作更久。",
        url: "https://openai.com/index/introducing-gpt-6-3-astra/",
        sourceLabel: "OpenAI · Introducing GPT-6.3 Astra",
      },
    ],
  },
  {
    id: "claude",
    name: "Claude",
    vendor: "Anthropic",
    iconKey: "claude",
    color: "#f97316",
    colorBright: "#fb923c",
    glowRgb: "249, 115, 22",
    pillInk: "#1c0a02",
    milestones: [
      {
        shortTitle: "Claude 1",
        title: "Claude 1",
        date: "2023-03",
        tag: "Constitutional AI",
        summary: "Anthropic 首批公开商业大语言模型，确立宪法 AI 对齐与高可控对话路线。",
        url: "https://www.anthropic.com/news/introducing-claude",
        sourceLabel: "Anthropic · Introducing Claude",
      },
      {
        shortTitle: "Claude 2",
        title: "Claude 2",
        date: "2023-07",
        repoNodeId: "node-103",
        tag: "100K 长上下文",
      },
      {
        shortTitle: "Claude 3",
        title: "Claude 3 (Haiku/Sonnet/Opus)",
        date: "2024-03",
        repoNodeId: "node-104",
        tag: "三档能力矩阵",
      },
      {
        shortTitle: "Claude 3.5 Sonnet",
        title: "Claude 3.5 Sonnet",
        date: "2024-06",
        repoNodeId: "node-110",
        tag: "编程与 Computer Use",
      },
      {
        shortTitle: "Claude 3.7 Sonnet",
        title: "Claude 3.7 Sonnet",
        date: "2025-02",
        repoNodeId: "node-111",
        tag: "混合扩展思考",
      },
      {
        shortTitle: "Claude 4",
        title: "Claude Opus 4 / Sonnet 4",
        date: "2025-05",
        repoNodeId: "node-114",
        tag: "长周期工程代理",
      },
      {
        shortTitle: "Opus 4.5",
        title: "Claude Opus 4.5",
        date: "2025-11",
        repoNodeId: "node-115",
        tag: "规划与复核一致性",
      },
      {
        shortTitle: "Sonnet 5",
        title: "Claude Sonnet 5",
        date: "2026-06",
        repoNodeId: "node-108",
        tag: "主力编码引擎",
      },
      {
        shortTitle: "Opus 5.5",
        title: "Claude Opus 5.5",
        date: "2026-09-22",
        repoNodeId: "node-226",
        tag: "高性价比前沿旗舰",
      },
      {
        shortTitle: "Fable 5.2",
        title: "Claude Fable 5.2 / Mythos 5.2",
        date: "2026-11-09",
        tag: "长程自治与科研",
        summary: "Anthropic 长程自治模型系列，面向多日软件工程 Agent 与前沿科研级复杂任务持续推进上限。",
        url: "https://www.anthropic.com/claude-fable-and-mythos-5-2",
        sourceLabel: "Anthropic · Fable & Mythos 5.2",
      },
      {
        shortTitle: "Opus/Sonnet 5.6",
        title: "Claude Opus 5.6 / Sonnet 5.6",
        date: "2026-12-21",
        repoNodeId: "node-293",
        isFlagship: true,
        tag: "当前最新旗舰",
        summary: "1M 上下文沿用 $4/$20 与 $2/$10 定价，医疗指数涨 14 分至 70 夺冠；同步引入四领域保守护栏并取消 JSON Schema 强保证。",
        url: "https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6",
        sourceLabel: "Anthropic · Claude Opus 5.6 and Sonnet 5.6",
      },
    ],
  },
  {
    id: "gemini",
    name: "Gemini",
    vendor: "Google",
    iconKey: "gemini",
    color: "#3b82f6",
    colorBright: "#60a5fa",
    glowRgb: "59, 130, 246",
    pillInk: "#ffffff",
    milestones: [
      {
        shortTitle: "Gemini 1.0",
        title: "Gemini 1.0 (Ultra / Pro / Nano)",
        date: "2023-12",
        tag: "原生多模态起步",
        summary: "Google DeepMind 推出的首个原生多模态基础模型家族，从底层统一文本、图像、音频与代码理解。",
        url: "https://blog.google/technology/ai/google-gemini-ai/",
        sourceLabel: "Google · Introducing Gemini",
      },
      {
        shortTitle: "Gemini 1.5 Pro",
        title: "Gemini 1.5 Pro",
        date: "2024-02",
        repoNodeId: "node-150",
        tag: "百万级上下文",
      },
      {
        shortTitle: "Gemini 2.0",
        title: "Gemini 2.0",
        date: "2024-12",
        repoNodeId: "node-151",
        tag: "实时多模态 Agent",
      },
      {
        shortTitle: "Gemini 2.5 Pro",
        title: "Gemini 2.5 Pro",
        date: "2025-03",
        repoNodeId: "node-155",
        tag: "深度思考 + 1M",
      },
      {
        shortTitle: "Gemini 3",
        title: "Gemini 3",
        date: "2025-11",
        repoNodeId: "node-152",
        tag: "统一 Agentic 编码",
      },
      {
        shortTitle: "3.5 Flash",
        title: "Gemini 3.5 Flash",
        date: "2026-05",
        repoNodeId: "node-153",
        tag: "低延迟高吞吐",
      },
      {
        shortTitle: "3.8 Flash",
        title: "Gemini 3.8 Flash",
        date: "2026-09-02",
        repoNodeId: "node-205",
        tag: "持续软件工程",
      },
      {
        shortTitle: "Gemini 4 Carbon",
        title: "Gemini 4 Carbon",
        date: "2026-11-10",
        isFlagship: true,
        tag: "推理旗舰 · 公开上线",
        summary: "Google 向开发者和公众开放 Gemini 4 Carbon。它是 Gemini 4 系列中推理能力最强的模型，面向复杂软件工程、科学计算和需要多步操作的任务。",
        url: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-carbon-now-available/",
        sourceLabel: "Google Blog · Gemini 4 Carbon",
      },
      {
        shortTitle: "Gemini 4 Neon",
        title: "Gemini 4 Neon",
        date: "2026-11-18",
        tag: "快速完成复杂任务",
        summary: "Gemini 4 Neon 侧重缩短软件工程、知识工作和科研任务的完成时间，支持在执行过程中根据用户反馈调整方向。",
        url: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/",
        sourceLabel: "Google Blog · Introducing Gemini 4 Neon",
      },
    ],
  },
  {
    id: "grok",
    name: "Grok",
    vendor: "xAI",
    iconKey: "grok",
    color: "#e2e8f0",
    colorBright: "#f8fafc",
    glowRgb: "226, 232, 240",
    pillInk: "#090d16",
    milestones: [
      {
        shortTitle: "Grok-1",
        title: "Grok-1 (314B MoE)",
        date: "2023-11",
        tag: "xAI 首发基座",
        summary: "xAI 首个自研大语言模型，随后于 2024 年 3 月以 Apache 2.0 协议开源 314B 参数 MoE 基础权重。",
        url: "https://x.ai/blog/grok",
        sourceLabel: "xAI · Announcing Grok",
      },
      {
        shortTitle: "Grok-2",
        title: "Grok-2",
        date: "2024-08",
        tag: "推理与视觉跃迁",
        summary: "大幅提升代码生成、推理与多模态理解能力，并向开发者开放 API 接口。",
        url: "https://x.ai/blog/grok-2",
        sourceLabel: "xAI · Grok-2 Release",
      },
      {
        shortTitle: "Grok 3",
        title: "Grok 3",
        date: "2025-02",
        tag: "Colossus 大规模强化学习",
        summary: "依托超大规模算力集群完成训练，引入 Think 深度推理模式与 DeepSearch 检索代理。",
        url: "https://x.ai/blog/grok-3",
        sourceLabel: "xAI · Grok 3 Beta",
      },
      {
        shortTitle: "Grok 4",
        title: "Grok 4",
        date: "2025-07",
        tag: "原生工具推理",
        summary: "将大规模强化学习与原生工具调用深度融合，推进科研级推理与多步执行。",
        url: "https://x.ai/news/grok-4",
        sourceLabel: "xAI · Grok 4",
      },
      {
        shortTitle: "Grok 4.5",
        title: "Grok 4.5",
        date: "2026-07-16",
        repoNodeId: "node-250",
        tag: "多小时异步 Rollout",
      },
      {
        shortTitle: "Grok 4.6",
        title: "Grok 4.6",
        date: "2026-08-12",
        repoNodeId: "node-254",
        tag: "跨环境 Agentic RL",
      },
      {
        shortTitle: "Grok 4.7",
        title: "Grok 4.7",
        date: "2026-09-21",
        repoNodeId: "node-255",
        isFlagship: true,
        tag: "当前最新旗舰",
      },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    vendor: "DeepSeek",
    iconKey: "deepseek",
    color: "#38bdf8",
    colorBright: "#7dd3fc",
    glowRgb: "56, 189, 248",
    pillInk: "#031524",
    milestones: [
      {
        shortTitle: "DS-Coder",
        title: "DeepSeek-Coder",
        date: "2023-11",
        repoNodeId: "node-122",
        tag: "开源代码起点",
      },
      {
        shortTitle: "DeepSeek-V2",
        title: "DeepSeek-V2 (MLA + MoE)",
        date: "2024-05",
        tag: "MLA 架构突破",
        summary: "提出多头潜在注意力（MLA）与 DeepSeekMoE，大幅压缩 KV Cache 显存占用与推理成本。",
        url: "https://arxiv.org/abs/2405.04434",
        sourceLabel: "arXiv · DeepSeek-V2",
      },
      {
        shortTitle: "Coder-V2",
        title: "DeepSeek-Coder-V2",
        date: "2024-06",
        repoNodeId: "node-126",
        tag: "236B 代码 MoE",
      },
      {
        shortTitle: "DeepSeek-V3",
        title: "DeepSeek-V3",
        date: "2024-12",
        repoNodeId: "node-127",
        tag: "671B 高效训练",
      },
      {
        shortTitle: "DeepSeek-R1",
        title: "DeepSeek-R1",
        date: "2025-01",
        repoNodeId: "node-124",
        tag: "纯 RL 推理拐点",
      },
      {
        shortTitle: "DeepSeek-V3.2",
        title: "DeepSeek-V3.2",
        date: "2025-12",
        repoNodeId: "node-128",
        tag: "Thinking-in-Tools",
      },
      {
        shortTitle: "DS-V4 Pro",
        title: "DeepSeek V4 Pro",
        date: "2026-08",
        repoNodeId: "node-129",
        tag: "V4 旗舰推理",
      },
      {
        shortTitle: "V4.1 Flash",
        title: "DeepSeek V4.1 Flash",
        date: "2026-09-10",
        repoNodeId: "node-224",
        tag: "原生视觉高吞吐",
      },
      {
        shortTitle: "V4.1-Flash-1214",
        title: "DeepSeek-V4.1-Flash-1214",
        date: "2026-12-14",
        isFlagship: true,
        tag: "长程任务与并行工具调用",
        summary: "12 月更新让 V4.1 Flash 可以并行调用工具，缩短多步任务的等待时间，并改进了长时间操作电脑的能力。",
        url: "https://api-docs.deepseek.com/news/news261214/",
        sourceLabel: "DeepSeek · V4.1-Flash-1214",
      },
    ],
  },
  {
    id: "qwen",
    name: "Qwen",
    vendor: "Alibaba",
    iconKey: "qwen",
    color: "#a855f7",
    colorBright: "#c084fc",
    glowRgb: "168, 85, 247",
    pillInk: "#ffffff",
    milestones: [
      {
        shortTitle: "Qwen-7B",
        title: "Qwen-7B (通义千问开源)",
        date: "2023-08",
        tag: "全尺寸开源起点",
        summary: "阿里云开源通义千问初代基础模型，奠定中英双语与多尺寸开源模型矩阵基础。",
        url: "https://github.com/QwenLM/Qwen",
        sourceLabel: "GitHub · QwenLM/Qwen",
      },
      {
        shortTitle: "Qwen2",
        title: "Qwen2",
        date: "2024-06",
        tag: "全球主流开源基座",
        summary: "在多语言、代码生成、数学推理与 128K 长上下文维度全面跃升，成为开源生态核心基座。",
        url: "https://qwenlm.github.io/blog/qwen2/",
        sourceLabel: "Qwen Blog · Hello Qwen2",
      },
      {
        shortTitle: "Qwen2.5-Coder",
        title: "Qwen2.5-Coder 32B",
        date: "2024-11",
        repoNodeId: "node-130",
        tag: "开源代码标杆",
      },
      {
        shortTitle: "Qwen3",
        title: "Qwen3 (Dense & MoE)",
        date: "2025-04",
        tag: "混合思考架构",
        summary: "开源稠密与 MoE 全系混合思考模型，单模型支持快思考与深度推理模式无缝切换。",
        url: "https://qwenlm.github.io/blog/qwen3/",
        sourceLabel: "Qwen Blog · Think Deeper, Act Faster",
      },
      {
        shortTitle: "Qwen3-Coder",
        title: "Qwen3-Coder",
        date: "2025-07",
        repoNodeId: "node-136",
        tag: "Agentic Coding",
      },
      {
        shortTitle: "Qwen3-Next",
        title: "Qwen3-Next",
        date: "2025-09",
        repoNodeId: "node-132",
        tag: "稀疏长上下文",
      },
      {
        shortTitle: "Qwen3.8-Max",
        title: "Qwen3.8-Max",
        date: "2026-08",
        repoNodeId: "node-134",
        tag: "Qwen3 世代旗舰",
      },
      {
        shortTitle: "Qwen4-Max",
        title: "Qwen4-Max",
        date: "2026-11-16",
        isFlagship: true,
        tag: "多模态旗舰 · 正式版",
        summary: "Qwen4-Max 正式版采用 2.4 万亿参数的混合专家架构，支持原生视觉理解和 100 万 token 上下文，可用于编程、办公和多步工具调用。",
        url: "https://www.alibabacloud.com/blog/alibaba-unveils-qwen4-max-new-ai-teammate-for-work-creativity-and-discovery_603783",
        sourceLabel: "Alibaba Cloud · Qwen4-Max",
      },
      {
        shortTitle: "Qwen4-35B-A3B",
        title: "Qwen4-35B-A3B",
        date: "2026-12-04",
        tag: "Qwen4 开源模型",
        summary: "千问团队以 Apache 2.0 许可开放 Qwen4-35B-A3B 权重。模型支持文本、图片与视频输入，原生上下文长度为 100 万 token。",
        url: "https://huggingface.co/Qwen/Qwen4-35B-A3B",
        sourceLabel: "Qwen · Qwen4-35B-A3B",
      },
    ],
  },
  {
    id: "kimi",
    name: "Kimi",
    vendor: "Moonshot",
    iconKey: "kimi",
    color: "#06b6d4",
    colorBright: "#22d3ee",
    glowRgb: "6, 182, 212",
    pillInk: "#03171d",
    milestones: [
      {
        shortTitle: "Kimi Chat",
        title: "Kimi Chat (200K)",
        date: "2023-10",
        tag: "长文本破局",
        summary: "月之暗面首发面向中文与办公场景的 20 万汉字无损长上下文智能助手。",
        url: "https://www.moonshot.cn/",
        sourceLabel: "Moonshot AI 官方发布",
      },
      {
        shortTitle: "Kimi 200万字",
        title: "Kimi 200 万字无损上下文",
        date: "2024-03",
        tag: "超长上下文竞赛",
        summary: "将消费级产品单次输入上限推至 200 万汉字，引爆全行业长文本注意力工程竞赛。",
        url: "https://www.moonshot.cn/",
        sourceLabel: "Moonshot AI 官方发布",
      },
      {
        shortTitle: "Kimi K1.5",
        title: "Kimi K1.5",
        date: "2025-01",
        repoNodeId: "node-135",
        tag: "多模态强化推理",
      },
      {
        shortTitle: "Kimi K2",
        title: "Kimi K2",
        date: "2025-07",
        repoNodeId: "node-131",
        tag: "万亿 MoE 开源",
      },
      {
        shortTitle: "K2 Thinking",
        title: "Kimi K2 Thinking",
        date: "2025-11",
        repoNodeId: "node-137",
        tag: "边思考边调工具",
      },
      {
        shortTitle: "Kimi K2.5",
        title: "Kimi K2.5",
        date: "2026-01",
        repoNodeId: "node-133",
        tag: "视觉 + 百级 Swarm",
      },
      {
        shortTitle: "Kimi K3",
        title: "Kimi K3",
        date: "2026-07",
        repoNodeId: "node-138",
        tag: "通用 Agent 基座",
      },
      {
        shortTitle: "Kimi K3.1 Pro",
        title: "Kimi K3.1 Pro",
        date: "2026-10-23",
        repoNodeId: "node-232",
        isFlagship: true,
        tag: "当前最新旗舰",
      },
      {
        shortTitle: "K3.2 Flash",
        title: "Kimi K3.2 Flash",
        date: "2026-12-22",
        repoNodeId: "node-294",
        tag: "1M 上下文 · 计划开源",
        summary: "12 月 22 日发布 App 端并预告后续开放 API（公布价 $0.30/$1.20，缓存命中 $0.006/1M）与开源权重；Arena Max 实测位列 Code Arena WebDev 开源第一（中位成本 $0.30/任务）。",
        url: "https://www.kimi.ai/blog/kimi-k3-2-flash",
        sourceLabel: "Moonshot AI · Meet Kimi K3.2 Flash",
      },
    ],
  },
  {
    id: "glm",
    name: "GLM",
    vendor: "Z.ai",
    iconKey: "glm",
    color: "#eab308",
    colorBright: "#facc15",
    glowRgb: "234, 179, 8",
    pillInk: "#1a1302",
    milestones: [
      {
        shortTitle: "GLM-130B",
        title: "GLM-130B",
        date: "2022-08",
        tag: "千亿双语开源",
        summary: "清华与智谱联合开源 1300 亿参数中英双语通用预训练模型，采用自回归填空架构。",
        url: "https://arxiv.org/abs/2210.02414",
        sourceLabel: "arXiv · GLM-130B",
      },
      {
        shortTitle: "ChatGLM-6B",
        title: "ChatGLM-6B",
        date: "2023-03",
        tag: "单卡中文开源里程碑",
        summary: "消费级单卡可部署的开源中英双语对话模型，大幅降低中文社区微调与二次开发门槛。",
        url: "https://github.com/THUDM/ChatGLM-6B",
        sourceLabel: "GitHub · THUDM/ChatGLM-6B",
      },
      {
        shortTitle: "GLM-4",
        title: "GLM-4",
        date: "2024-01",
        tag: "多模态与工具调用",
        summary: "推出 128K 长上下文、函数调用与多模态能力，全面升级新一代通用基座。",
        url: "https://z.ai/",
        sourceLabel: "Z.ai / 智谱 AI 官方发布",
      },
      {
        shortTitle: "GLM-4.5",
        title: "GLM-4.5",
        date: "2025-07",
        repoNodeId: "node-139",
        tag: "推理编码 Agent 一体",
      },
      {
        shortTitle: "GLM-4.7",
        title: "GLM-4.7",
        date: "2025-12",
        repoNodeId: "node-140",
        tag: "长程工具稳定性",
      },
      {
        shortTitle: "GLM-5",
        title: "GLM-5",
        date: "2026-02",
        repoNodeId: "node-141",
        tag: "统一工程基础模型",
      },
      {
        shortTitle: "GLM-5.2",
        title: "GLM-5.2",
        date: "2026-06",
        repoNodeId: "node-147",
        tag: "多 Agent 协作",
      },
      {
        shortTitle: "GLM-5.3",
        title: "GLM-5.3",
        date: "2026-08",
        repoNodeId: "node-143",
        tag: "综合上限跃升",
      },
      {
        shortTitle: "GLM-5.4",
        title: "GLM-5.4",
        date: "2026-12-24",
        repoNodeId: "node-295",
        isFlagship: true,
        tag: "Loop Transformer 开源旗舰",
        summary: "Z.ai 首个 Loop Transformer 架构开源旗舰权重（zai-org/GLM-5.4），首日支持 vLLM（GB300 465 tok/s）与 SGLang（540 tok/s）。",
        url: "https://huggingface.co/zai-org/GLM-5.4",
        sourceLabel: "HuggingFace · zai-org/GLM-5.4",
      },
    ],
  },
  {
    id: "minimax",
    name: "MiniMax",
    vendor: "MiniMax",
    iconKey: "minimax",
    color: "#ec4899",
    colorBright: "#f472b6",
    glowRgb: "236, 72, 153",
    pillInk: "#ffffff",
    milestones: [
      {
        shortTitle: "ABAB 5",
        title: "MiniMax ABAB 5",
        date: "2023-05",
        tag: "早期商用 MoE",
        summary: "MiniMax 早期自研 MoE 商用大语言模型底座，支撑实时对话、语音与多模态消费应用。",
        url: "https://www.minimax.io/",
        sourceLabel: "MiniMax 官方发布",
      },
      {
        shortTitle: "ABAB 6.5",
        title: "MiniMax ABAB 6.5",
        date: "2024-04",
        tag: "万亿 MoE 架构",
        summary: "升级至万亿参数 MoE 架构，大幅扩展长上下文窗口与多模态理解能力。",
        url: "https://www.minimax.io/",
        sourceLabel: "MiniMax 官方发布",
      },
      {
        shortTitle: "MiniMax-01",
        title: "MiniMax-01 (456B / 4M)",
        date: "2025-01",
        tag: "Lightning Attention",
        summary: "大规模引入线性注意力机制并开源 456B 参数权重，支持高达 400 万 Token 上下文窗口。",
        url: "https://github.com/MiniMax-AI/MiniMax-01",
        sourceLabel: "GitHub · MiniMax-AI/MiniMax-01",
      },
      {
        shortTitle: "MiniMax M2.1",
        title: "MiniMax M2.1",
        date: "2025-12",
        repoNodeId: "node-145",
        tag: "高吞吐多语言编码",
      },
      {
        shortTitle: "MiniMax M2.5",
        title: "MiniMax M2.5",
        date: "2026-02",
        repoNodeId: "node-146",
        tag: "编码检索工具统一",
      },
      {
        shortTitle: "MiniMax M3",
        title: "MiniMax M3",
        date: "2026-06-01",
        repoNodeId: "node-208",
        tag: "原生视听 + 电脑操作",
      },
      {
        shortTitle: "M3.1 Flash",
        title: "MiniMax M3.1 Flash",
        date: "2026-10-19",
        repoNodeId: "node-231",
        tag: "3× 提速 · 降本 70%",
      },
      {
        shortTitle: "MiniMax M4",
        title: "MiniMax M4",
        date: "2026-12-04",
        isFlagship: true,
        tag: "当前最新旗舰",
        summary: "MiniMax 新一代旗舰基础模型，面向长程自主 Agent、全模态理解与复杂端到端编程任务全面升级。",
        url: "https://www.minimax.io/blog/m4",
        sourceLabel: "MiniMax Blog · M4",
      },
    ],
  },
];

export const MODEL_FAMILIES = RAW_FAMILIES.map((family) => {
  const milestones = family.milestones.map((item) => hydrateNode(item, family));
  const trunkNodes = milestones.filter((item) => !item.isFlagship);
  const flagship = milestones.find((item) => item.isFlagship) || milestones[milestones.length - 1];
  return {
    ...family,
    milestones,
    trunkNodes,
    flagship,
    debutMonth: milestones[0].monthValue,
    debutProgress: milestones[0].progress,
  };
});

export const TOTAL_MILESTONE_COUNT = MODEL_FAMILIES.reduce((sum, f) => sum + f.milestones.length, 0);

/**
 * Deterministic 1D collision-free layout for trunk nodes along a vertical axis.
 * Keeps chronological order and anchors nodes as close to their true timeline Y
 * as possible while guaranteeing >= minGap px separation between neighbors.
 */
export function computeTrunkPositions(trunkNodes, topY, bottomY, minGap = 35) {
  if (!trunkNodes.length) return [];
  const span = Math.max(bottomY - topY, 1);
  const items = trunkNodes.map((node) => ({
    node,
    y: topY + node.progress * span,
  }));

  // Forward pass: enforce minimum spacing downward.
  for (let i = 0; i < items.length; i++) {
    if (i === 0) {
      items[i].y = Math.max(items[i].y, topY);
    } else {
      items[i].y = Math.max(items[i].y, items[i - 1].y + minGap);
    }
  }

  // Backward pass: keep the last trunk node safely above bottomY.
  const lastIdx = items.length - 1;
  if (items[lastIdx].y > bottomY) {
    items[lastIdx].y = bottomY;
    for (let i = lastIdx - 1; i >= 0; i--) {
      items[i].y = Math.min(items[i].y, items[i + 1].y - minGap);
    }
  }

  // Clamp top boundary in case of extreme compression.
  if (items[0].y < topY) {
    items[0].y = topY;
    for (let i = 1; i < items.length; i++) {
      items[i].y = Math.max(items[i].y, items[i - 1].y + minGap);
    }
  }

  return items;
}
