import type { WritingGoals } from "../types/editor";

export interface SamplePreset {
  id: string;
  title: string;
  subtitle: string;
  content: string;
  goals: WritingGoals;
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "client-delay",
    title: "Client Schedule Update",
    subtitle: "English (US) · Professional",
    goals: {
      tone: "professional",
      audience: "executive",
      language: "en-US",
    },
    content: `Hi Sarah,

I wanted to quickly reach out in regards to the Q4 onboarding timeline that we talked about last week. Unfortunatly, our engineering team has ran into a few unexpected integration bottlenecks with the legacy billing API, so we will probably need to push the launch date back by like four or five business days.

To be completely honest, the documentation we received from your vendor was pretty confusing and caused a lot of wasted hours for our developers. However, we are currently in the process of finalizing the workaround right now, and we should have a staging build ready for your review by Tuesday afternoon.

Let me know if this works for you guys or if we need to hop on a quick call to figure out next steps.

Thanks,
Daniel`,
  },
  {
    id: "zh-cn-delay",
    title: "项目进度延期说明",
    subtitle: "简体中文 · 商务邮件",
    goals: {
      tone: "professional",
      audience: "executive",
      language: "zh-CN",
    },
    content: `李总您好，

我想就上周讨论的第四季度上线排期，跟您简单汇报一下最新的进展情况。非常报歉，我们研发团队在对接旧版计费接口的过程中遇到了一些意想不到的技术瓶颈，因此正式发布日期可能不得不向后顺延大概四到五个工作日左右。

说实话，第三方供应商提供的接口文档写的太混乱了，导致我们的工程师白白浪费了很多时间去排查问题。不过目前我们正在积极的推进临时替代方案，预计在下周二下午之前就能把测试环境准备好供您验收。

您看这个安排行不行，如果不方便的话咱们随时拉个会再沟通一下后续步骤。

此致
敬礼`,
  },
  {
    id: "zh-tw-release",
    title: "產品更新公告草稿",
    subtitle: "繁體中文 · 產品說明",
    goals: {
      tone: "direct",
      audience: "general",
      language: "zh-TW",
    },
    content: `從下週一開始，所有團隊帳戶都將能夠開始使用我們全新的自動化發票比對功能。在過去很長一段時間裡面，財務人員每個星期都必須手動整理數百份PDF附件，這不僅耗費大量心力，而且還常常造成了審核延遲跟重複付款的問題。

透過這次的更新，系統在收到文件的當下就會自動解析內容，並再幾秒鐘內將明細與既有的採購單進行快速地比對。如果系統偵測到任何異常，儀表板會立刻標記出來，讓你的團隊在款項撥付之前就能即時完成處理。

我們相信只要開啟這個功能，大家一定會超級喜歡月底結帳變得有多輕鬆。`,
  },
  {
    id: "product-brief",
    title: "Release Announcement Draft",
    subtitle: "English (US) · Direct",
    goals: {
      tone: "direct",
      audience: "general",
      language: "en-US",
    },
    content: `Starting next Monday, teams will be able to utilize our brand new automated invoice routing feature across all workspace accounts. For a long period of time, finance managers have had to manually sort through hundreds of incoming PDF attachments each and every week, which lead to delayed approvals and occasional duplicate payments.

With this release, documents are automatically parsed by the system as soon as they arrive, and line items gets matched against existing purchase orders in seconds. If you notice any discrepancies, the dashboard flags them right away so that your team can resolve them before funds are disbursed.

We think you're really gonna love how much faster month-end closing feels once this is turned on.`,
  },
  {
    id: "research-abstract",
    title: "Urban Heat Study Abstract",
    subtitle: "English (UK) · Academic",
    goals: {
      tone: "academic",
      audience: "technical",
      language: "en-GB",
    },
    content: `In recent years, urban centers across temperate regions have experienced a really sharp rise in nighttime surface temperatures. This paper analyzes five years of high-resolution thermal sensor readings from twelve municipal districts in order to evaluate how street-level tree canopy density effects localized cooling during prolonged summer heatwaves.

Our findings shows that neighborhoods with at least thirty percent continuous canopy cover maintained ambient temperatures up to 3.4 degrees Celsius lower than adjacent asphalt-dominant corridors. Furthermore, the data suggests that smaller, distributed pocket parks was significantly more effective at reducing peak thermal stress than a single isolated green space located on the city perimeter.`,
  },
];
