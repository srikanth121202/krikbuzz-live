// one place for every AI call (commentary and "Ask the match" will use it too)
export async function askGemini(system: string, prompt: string): Promise<string> {
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}`);
  const data: any = await res.json();
  // Gemini's own safety filter refused the text
  if (data.promptFeedback?.blockReason || data.candidates?.[0]?.finishReason === "SAFETY") return "BLOCK";
  const text = data.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("").trim();
  if (!text) throw new Error("Gemini sent no text");
  return text;
}
