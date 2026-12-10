// 無料枠の LLM でミーム判定・ジャンル付け・要約を行う。キーが無い/失敗したら null を返し、呼び出し側がルール判定に切り替える。
import { GENRE_NAMES, MAX_MEMES_PER_RUN } from './config.mjs';
import { clamp } from './util.mjs';

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const GITHUB_MODEL = process.env.GITHUB_MODEL || 'openai/gpt-4.1-mini';

export function buildPrompt(candidates) {
  const list = candidates
    .map((c, i) => `${i}\t[${c.sourceLabel}]\t${c.title}${c.detail ? ` / ${c.detail}` : ''}`)
    .join('\n');
  return `あなたは日本のインターネット文化に詳しい編集者です。次は今日の話題の一覧です(番号・出典・題名)。
この中から「ネットミーム(流行している画像・動画・音・言い回し・投稿の型・ネタ)」として紹介できるものだけを選び、JSON で返してください。

選ぶ基準:
- ニュースそのもの、芸能人の動向、商品告知、事件・事故は選ばない。ネタとして広まっているものだけ選ぶ。
- 差別・暴力・性的・個人攻撃・訃報・事件に関わるものは選ばない(safe を false にする)。
- 同じネタの複数の項目は 1 件にまとめ、evidence に番号を全部入れる。
- 確信が持てないものは選ばない。最大 ${MAX_MEMES_PER_RUN} 件。

各ミームの項目:
- name: ミームの名前(短く。例: 「○○構文」)
- genre: 次のどれか 1 つ: ${GENRE_NAMES.join(' / ')}
- summary: どんなミームかを 60〜100 字で。です・ます調。
- origin: 由来が分かるときだけ 60 字以内。不明なら空文字。推測は書かない。
- usage: 使い方や見かける場面を 60 字以内。不明なら空文字。
- evidence: 根拠にした候補の番号の配列
- safe: true / false

返す形式(JSON のみ。前置きや説明は書かない):
{"memes":[{"name":"","genre":"","summary":"","origin":"","usage":"","evidence":[0],"safe":true}]}

候補:
${list}`;
}

async function callGemini(prompt, key) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(90000),
    },
  );
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${clamp(await res.text(), 200)}`);
  const json = await res.json();
  return json.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
}

async function callGithubModels(prompt, token) {
  const res = await fetch('https://models.github.ai/inference/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({
      model: GITHUB_MODEL,
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.2,
    }),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error(`GitHub Models HTTP ${res.status}: ${clamp(await res.text(), 200)}`);
  const json = await res.json();
  return json.choices?.[0]?.message?.content ?? '';
}

// 返ってきた JSON を検証して、使える項目だけ残す
export function parseLlmOutput(text, candidates) {
  const cleaned = text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
  const data = JSON.parse(cleaned);
  if (!Array.isArray(data.memes)) throw new Error('memes 配列がありません');
  const out = [];
  for (const m of data.memes) {
    if (!m || typeof m.name !== 'string' || !m.name.trim()) continue;
    if (m.safe !== true) continue;
    const evidence = (Array.isArray(m.evidence) ? m.evidence : [])
      .filter((n) => Number.isInteger(n) && n >= 0 && n < candidates.length);
    if (evidence.length === 0) continue; // 根拠のないものは捨てる(でっち上げ対策)
    out.push({
      name: clamp(m.name, 40),
      genre: GENRE_NAMES.includes(m.genre) ? m.genre : 'その他',
      summary: clamp(m.summary, 140),
      origin: clamp(m.origin, 100),
      usage: clamp(m.usage, 100),
      evidence,
    });
  }
  return out.slice(0, MAX_MEMES_PER_RUN);
}

// 戻り値: { provider, memes } か null
export async function classify(candidates, env = process.env) {
  const prompt = buildPrompt(candidates);
  const attempts = [];
  if (env.GEMINI_API_KEY) attempts.push(['gemini', () => callGemini(prompt, env.GEMINI_API_KEY)]);
  const ghToken = env.MODELS_TOKEN || env.GITHUB_TOKEN;
  if (ghToken) attempts.push(['github-models', () => callGithubModels(prompt, ghToken)]);

  const errors = [];
  for (const [provider, run] of attempts) {
    try {
      const memes = parseLlmOutput(await run(), candidates);
      return { provider, memes, errors };
    } catch (e) {
      errors.push(`${provider}: ${e.message}`);
    }
  }
  return { provider: null, memes: null, errors };
}
