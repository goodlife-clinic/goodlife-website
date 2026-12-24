// 診所經營知識（/learn）：公開的文章、分組順序。2026-12-25 業主同意放回官網（11/30 改版時收起來的）
import { getCollection } from 'astro:content';

export const learnTitle = '診所經營知識';
const topics = ['收款與帳務', '管理與業績', '耗材與庫存', '選系統與換系統'];

export async function articles() {
  return (await getCollection('learn', (a) => !a.data.draft)).sort((a, b) => a.data.slug.localeCompare(b.data.slug));
}
export async function articleGroups() {
  const all = await articles();
  return topics.map((t) => ({ topic: t, items: all.filter((a) => a.data.topic === t) })).filter((g) => g.items.length);
}
// 文章 slug → 標題（給 DetailPage 的「延伸閱讀」用）
export async function articleTitles() {
  return Object.fromEntries((await articles()).map((a) => [a.data.slug, a.data.title]));
}

// 標題在「？」「：」後面才換行，不會把「買斷」這種詞切成兩行
export const titleParts = (t: string) => t.split(/(?<=[？：])/);

// 把 Markdown 產出的 HTML 整理成好讀的版型（2026-12-25 業主：排版可以再優化）
// 回傳：answer＝第一段（整篇的答案）、body＝內文、ours＝「好境怎麼處理」那段、heads＝本篇內容
export function layoutArticle(html: string) {
  const heads: { id: string; text: string }[] = [];
  let answer = '';
  let s = html.replace(/<p>([\s\S]*?)<\/p>/, (_, t) => { answer = t; return ''; });
  // 條列開頭的「重點：」加粗，掃一眼就知道每點在講什麼
  s = s.replace(/<li>([^<：。，；？]{2,18})：/g, '<li><strong>$1</strong>：');
  // 表格：外框包一層；四欄以上又有長句子的，在手機改成一列一張卡、欄名放在每格前面（價格表這種短數字維持表格，才好橫著比）
  s = s.replace(/<table>[\s\S]*?<\/table>/g, (t) => {
    const ths = [...t.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1]);
    const rows = t.replace(/<tr>([\s\S]*?)<\/tr>/g, (r) => { let i = 0; return r.replace(/<td/g, () => `<td data-th="${ths[i++]}"`); });
    return `<div class="tbl${ths.length > 3 && [...t.matchAll(/<td[^>]*>([^<]*)/g)].some((m) => m[1].length > 12) ? ' tbl-wide' : ''}">${rows}</div>`;
  });
  // 金額和「起」綁在一起不換行；表頭的（兩年約）整組換行（業主 2026-12-25「起 不要造成換行」）
  s = s.replace(/<(td[^>]*)>(NT\$[^<]*)<\/td>/g, '<$1><span class="nb">$2</span></td>').replace(/<(th[^>]*)>([^<（]+)(（[^<]+）)<\/th>/g, '<$1>$2<span class="nb">$3</span></th>');
  s.replace(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g, (_, id, text) => { heads.push({ id, text }); return ''; });
  const cut = s.search(/<h2 id="[^"]+">好境怎麼處理<\/h2>/);
  if (cut < 0) return { answer, body: s, ours: '', heads };
  const ours = s.slice(cut).replace(/<p><a href="([^"]+)">([^<]+)<\/a><\/p>\s*$/, '<p class="ours-go"><a class="btn btn-primary btn-sm" href="$1">$2</a></p>');
  return { answer, body: s.slice(0, cut), ours, heads };
}
