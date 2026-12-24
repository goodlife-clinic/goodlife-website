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
