// /llms.txt：給 AI 讀的站台摘要（格式見 llmstxt.org），內容從 site.ts 產生，和網頁保持一致
// 2026-11-30 架構調整：改成好境品牌顧問一條龍；系統細節集中在 /system
import type { APIRoute } from 'astro';
import { brand, services, svcUrl, processSteps, companyFaqs, faqs, custom } from '../data/site';
import { articles, learnTitle } from '../data/learn';

export const GET: APIRoute = async () => {
  const learn = await articles();
  const u = (p: string) => brand.url + p;
  const body = `# ${brand.name}（${brand.nameZh}）

> ${brand.description}

- 經營公司：${brand.company}
- 本業：系統櫃工廠，桃園龜山工廠自營，台北另有展間
- 服務對象：台灣自費醫美診所
- 更新日期：${brand.updated}

## 四大服務

${services.map((s) => `- [${s.title}](${svcUrl(s)})：${s.body}`).join('\n')}

## 一條龍流程

${processSteps.map((s, i) => `${i + 1}. ${s.t}：${s.d}`).join('\n')}

## 主要頁面

- [首頁](${u('/')})
- [品牌規劃](${u('/branding')})
- [場域裝修](${u('/interior')})：本業，工廠自營，從設計、加工到安裝
- [營運系統](${u('/system')})：${brand.systemName}的功能、角色、導入、價格、資安、案例分享與常見問答（價格純文字版：${u('/pricing.md')}）
- [行銷整合](${u('/marketing')})
- [顧問流程](${u('/#process')})
- [關於我們](${u('/about')})：經營公司${brand.company}
- [預約諮詢](${u('/contact')})
- [常見問答](${u('/faq')})、[計費說明](${u('/billing')})、[服務與支援](${u('/support')})、[服務條款](${u('/terms')})、[隱私權政策](${u('/privacy')})

## 營運系統

${brand.systemDescription}

- 計價：按診所每月計費，不依員工人數計價，員工帳號不限人數
- 使用方式：網頁應用程式，手機與電腦瀏覽器皆可，不需安裝 App
- 導入：${custom.lead}${custom.scope}
- 實際使用：琢藝美學診所 1 個月導入、已穩定使用 6 個月，現在有 50 位以上員工每天在用

## 常見問答

${[...companyFaqs, ...faqs].map((f) => `### ${f.q}\n\n${f.a}`).join('\n\n')}

## ${learnTitle}

${learn.map((a) => `- [${a.data.title}](${u('/learn/' + a.data.slug)})：${a.data.description}`).join('\n')}

## Optional

- [完整內容](${u('/llms-full.txt')})
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
