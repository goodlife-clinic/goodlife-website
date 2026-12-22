// /pricing.md：給 AI 代理人比較方案用的純文字價格表
import type { APIRoute } from 'astro';
import { brand, pricing } from '../data/site';

export const GET: APIRoute = () => {
  const body = `# 價格：${brand.systemName}

- 這份只有營運系統的價格；品牌規劃、場域裝修、行銷整合請預約諮詢：${brand.url}/contact
- 計價單位：${pricing.unit}
- 幣別：新台幣（TWD）
- 更新日期：${brand.updated}
${pricing.published ? '' : '- 狀態：各方案金額即將公布，現在可預約諮詢取得報價：' + brand.url + '/contact\n'}
${pricing.plans.map((p) => `## ${p.name}${p.popular ? '（推薦）' : ''}

- 月費（兩年約）：${pricing.published && p.price ? 'NT$ ' + p.price.toLocaleString('en-US') + (p.from ? ' 起' : '') + '／月（未稅）' : '即將公布'}
- 月費（一年約）：${pricing.published && p.price1y ? 'NT$ ' + p.price1y.toLocaleString('en-US') + (p.from ? ' 起' : '') + '／月（未稅）' : '即將公布'}
- 導入費：${pricing.published && p.setup ? 'NT$ ' + p.setup.toLocaleString('en-US') + (p.from ? ' 起' : '') + '（一次）' : '依資料量報價'}
- 適合：${p.for}
- 包含：${p.items.join('、')}`).join('\n\n')}

## 其他費用

- 導入與資料搬家：一次性，金額見各方案，含依診所流程調整介面與功能；舊資料特別多或格式特殊另外報價
- 新增功能：需求對焦表以外的新增功能另行報價，3 個工作天內回覆評估與報價，開發一般約一個工作天完成
- ${pricing.pilot}
- LINE 官方帳號：診所自行向 LINE 申辦付費
- 電子發票加值服務：診所自行向藍新或綠界申辦付費

## 規則

${pricing.notes.map((n) => `- ${n}`).join('\n')}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
