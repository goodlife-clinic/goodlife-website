// 系統裡的「AI 小幫手」答不出來、員工按「轉給客服」→ 寄 Email 給業主（業主 2026-12-17：真的有疑問才回報）
// 呼叫的人：各診所系統的 Edge Function ai-help（不是瀏覽器），內容用 HMAC-SHA256 簽章（標頭 X-Signature）。
// 需要的環境變數（Vercel 專案設定，不進 repo）：
//   AI_HELP_SECRET   簽章碼，跟診所資料庫 integration_secrets.ai_help_notify 的 secret 一樣
//   RESEND_API_KEY、DEMO_FROM_EMAIL、DEMO_TO_EMAIL   跟預約展示表單共用
import crypto from 'node:crypto';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 簽章要比對原始內容：直接讀串流，不要碰 req.body（Vercel 一碰就先解析掉）
async function rawBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const { AI_HELP_SECRET, RESEND_API_KEY, DEMO_TO_EMAIL, DEMO_FROM_EMAIL } = process.env;
  if (!AI_HELP_SECRET || !RESEND_API_KEY || !DEMO_TO_EMAIL || !DEMO_FROM_EMAIL) return res.status(503).json({ ok: false, error: 'not-configured' });
  const body = (await rawBody(req)).slice(0, 20000);
  const want = crypto.createHmac('sha256', AI_HELP_SECRET).update(body).digest('hex');
  const got = String(req.headers['x-signature'] || '');
  if (got.length !== want.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want))) return res.status(401).json({ ok: false });
  let d;
  try { d = JSON.parse(body); } catch { return res.status(400).json({ ok: false }); }

  const who = [d.clinic, d.trial && d.trial !== d.clinic ? '試用：' + d.trial : '', [d.role, d.staff].filter(Boolean).join(' ')].filter(Boolean).join('／');
  const html = `<h2>系統操作問題（AI 答不出來）</h2>
<p><b>誰問的</b>：${esc(who)}</p>
<p><b>在哪一頁</b>：${esc(d.page || '（不知道）')}</p>
<p><b>問題</b>：${esc(d.question).replace(/\n/g, '<br>')}</p>
<p><b>補充</b>：${esc(d.note || '（沒填）').replace(/\n/g, '<br>')}</p>
<p><b>AI 的回答</b>：${esc(d.answer || '').replace(/\n/g, '<br>')}</p>
<p style="color:#888">問的時間 ${esc(d.asked_at)}・紀錄編號 ${esc(d.id)}（診所資料庫 ai_help_questions）</p>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: DEMO_FROM_EMAIL, to: [DEMO_TO_EMAIL], subject: `系統問題：${String(d.trial || d.clinic || '').slice(0, 30)}「${String(d.question || '').slice(0, 30)}」`, html }),
  });
  if (!r.ok) {
    console.error('resend', r.status, (await r.text()).slice(0, 300));
    return res.status(502).json({ ok: false, error: 'mail-failed' });
  }
  return res.status(200).json({ ok: true });
}
