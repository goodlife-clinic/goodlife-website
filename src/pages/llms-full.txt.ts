// /llms-full.txt：完整文字內容，給需要細節的 AI 一次讀完
import type { APIRoute } from 'astro';
import { brand, features, moneyFlow, roles, pricing, faqs, custom, services, svcUrl, processSteps, companyFaqs, moreFeatures, lineConnect } from '../data/site';

export const GET: APIRoute = () => {
  const body = `# ${brand.name}（${brand.nameZh}）

${brand.description}

網址：${brand.url}
經營公司：${brand.company}
更新日期：${brand.updated}

## 一句話

${brand.tagline}。

## 四大服務

${services.map((s) => `### ${s.title}（${svcUrl(s)}）\n\n${s.headline}。${s.body}\n\n${s.items.map((it) => `- ${it.t}：${it.d}`).join('\n')}`).join('\n\n')}

## 一條龍流程

${processSteps.map((s, i) => `${i + 1}. ${s.t}：${s.d}`).join('\n')}

## 本業：場域裝修

${brand.company}是系統櫃工廠：桃園龜山工廠自營，全自動設備加上木工技術，從設計、加工到安裝一條龍；進口板材原廠直送，格柵板、弧形門板、門組等特殊工藝在工廠統一製作。台北另有展間。

## 公司常見問答

${companyFaqs.map((f) => `### ${f.q}\n\n${f.a}`).join('\n\n')}

# 營運系統：${brand.systemName}

${brand.systemDescription}

## 結帳一次，六件事同時更新

${moneyFlow.map((m, i) => `${i + 1}. ${m.title}：${m.body}`).join('\n')}

## 八大模組

${features.map((f) => `- ${f.title}：${f.body}`).join('\n')}

### ${lineConnect.title}

${lineConnect.lead}

${lineConnect.points.map((p) => `- ${p.t}：${p.d}`).join('\n')}

### 更多功能

${moreFeatures.map((m) => `- ${m.t}：${m.items.join('；')}`).join('\n')}

## 各角色看到什麼

${roles.map((r) => `- ${r.title}：${r.body}`).join('\n')}

## ${custom.title}

${custom.lead}

${custom.steps.map((s, i) => `${i + 1}. ${s.t}：${s.d}`).join('\n')}

${custom.scope}

## 計價方式

- ${pricing.unit}
${pricing.notes.map((n) => `- ${n}`).join('\n')}
- ${pricing.pilot}
${pricing.plans.map((p) => `- ${p.name}方案（${p.for}）：${pricing.published && p.price ? '兩年約月費 NT$ ' + p.price.toLocaleString('en-US') + (p.from ? ' 起' : '') + '、一年約月費 NT$ ' + (p.price1y || 0).toLocaleString('en-US') + (p.from ? ' 起' : '') + '（未稅），導入費 NT$ ' + (p.setup || 0).toLocaleString('en-US') + (p.from ? ' 起' : '') : '金額即將公布'}；包含 ${p.items.join('、')}`).join('\n')}

## 資安與個資

- 各院所使用獨立的資料庫與網址
- 連線全程 HTTPS 加密，資料庫儲存加密
- 角色權限可逐項設定，資料庫層級檢查存取權
- 退費、改價、改金額、作廢等重要操作留下稽核紀錄

## 案例分享

GoodLife 好境於琢藝美學診所的日常營運中開發完成，櫃台、諮詢師、醫師、護理師、美容師、會計、店長與院長每日使用，並以兩個統編分別記帳。

## 常見問答

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join('\n\n')}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
