// Runs on Cloudflare's servers. The Groq key is read from an environment
// variable, so it never reaches the browser or GitHub.

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const READ_MODEL = "qwen/qwen3.8-27b";
const EXPLAIN_MODEL = "openai/gpt-oss-120b";
const MAX_CHARS = Math.ceil((5 * 1024 * 1024 * 4) / 3);

const READ_PROMPT = `Read this medicine label photo completely, from top to bottom.
Return ONLY valid JSON with these keys:
"printed_text": every line of text on the label, copied exactly as printed, in order, with line breaks.
"medicine_name": the medicine name on the label, or "unknown".
"expiry_date": the expiry date printed on the label, or "not found".
"is_clear": set false only if the medicine name or the expiry date is blurry, cut off, or unreadable. Set true if those two are readable, even if other lines are faint.`;

const explainPrompt = (language, text) => `Explain these medicine label instructions in simple language.
Rules:
- Use only the text printed below. Do not add any use, dose, or advice that is not printed.
- Never suggest a dose that is not printed.
- If the text is incomplete, say so.
- Write the explanation in ${language}. Keep medicine names and numbers as printed.
Return ONLY valid JSON with one key: "plain_explanation".

Label text:
${text}`;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function askGroq(apiKey, model, content) {
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "user", content }] }),
  });
  if (!res.ok) throw new Error(`Groq returned status ${res.status}`);
  const data = await res.json();
  return data.choices[0].message.content;
}

function parseJson(text) {
  return JSON.parse(text.replace(/```json/g, "").replace(/```/g, "").trim());
}

function expiryStatus(expiryText) {
  const match = /(\d{1,2})\s*[\/-]\s*(\d{4})/.exec(expiryText || "");
  if (!match) return "Unknown";
  const lastDay = new Date(Number(match[2]), Number(match[1]), 0);
  const daysLeft = Math.floor((lastDay - new Date()) / 86400000);
  if (daysLeft < 0) return "Expired";
  if (daysLeft <= 30) return "Expiring soon";
  return "Safe";
}

export async function onRequestPost(context) {
  const apiKey = context.env.GROQ_API_KEY;
  if (!apiKey) return json({ error: "Server setup is incomplete. The GROQ_API_KEY is missing." }, 500);

  let body;
  try {
    body = await context.request.json();
  } catch {
    return json({ error: "The request could not be read." }, 400);
  }

  const image = body.image;
  if (typeof image !== "string" || !/^data:image\/(jpeg|png);base64,/.test(image)) {
    return json({ error: "Please upload a JPG or PNG image." }, 415);
  }
  if (image.length > MAX_CHARS) return json({ error: "The image is larger than 5 MB." }, 413);

  const language = body.lang === "ur" ? "Urdu (اردو)" : "English";

  try {
    const label = parseJson(
      await askGroq(apiKey, READ_MODEL, [
        { type: "text", text: READ_PROMPT },
        { type: "image_url", image_url: { url: image } },
      ])
    );
    const printed = label.printed_text || "";

    if (!label.is_clear) {
      return json({
        medicine: label.medicine_name || "Unknown",
        expiry: "Could not be read reliably. Check the box.",
        status: "Unreadable",
        explanation: "",
        printed,
      });
    }

    const explanation = parseJson(
      await askGroq(apiKey, EXPLAIN_MODEL, explainPrompt(language, printed))
    ).plain_explanation || "";

    return json({
      medicine: label.medicine_name || "Unknown",
      expiry: label.expiry_date || "not found",
      status: expiryStatus(label.expiry_date),
      explanation,
      printed,
    });
      } catch (err) {
    console.error("Analysis failed:", err);
    return json({ error: "The label could not be read. Try a clearer photo, or try again in a minute." }, 502);
  }
}
