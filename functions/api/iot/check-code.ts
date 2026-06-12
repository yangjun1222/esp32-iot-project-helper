/**
 * Cloudflare Pages Function for /api/iot/check-code
 */
interface Env {
  DEEPSEEK_API_KEY?: string;
  GEMINI_API_KEY?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const { code, language = "cpp", espChip, connections } = await context.request.json() as any;

    if (!code) {
      return new Response(JSON.stringify({ error: "Code content is empty and cannot be validated." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const systemPrompt = `You are an expert embedded software engineer specializing in C++ (Arduino Core) and MicroPython for ESP32 devices.
Analyze the user's firmware block against the specified connection pathways for pin mismatched declarations, asynchronous delays, infinite block resets, and safe WiFi/sensor setup logic.
IMPORTANT: Respond with user explanations, error alerts, and fixes written in Chinese (简体中文). Code blocks, libraries, and pin declarations must remain in English.`;

    const userPrompt = `Inputs:
ESP32 Controller Module: ${espChip || "ESP32 Core"}
Program Language: ${language}
Reference Hardware Connections Map: ${JSON.stringify(connections || [])}
User Code to analyze:
\`\`\`${language}
${code}
\`\`\`

Analyze and compile issues or warnings. Include a fully compilable, complete, repaired copy of code as 'optimizedCode'. Do not truncate it.`;

    const schemaDescriptionText = `{
  "isValid": boolean,
  "issues": [
    { "severity": "error/warning/info", "line": "code line context", "message": "Chinese review", "fix": "Chinese action suggestion" }
  ],
  "explanation": "Chinese summary of repairs",
  "optimizedCode": "Perfect complete runnable source code matching reference wires"
}`;

    const deepseekKey = context.env.DEEPSEEK_API_KEY;
    const geminiKey = context.env.GEMINI_API_KEY;

    let checkText = "";

    // 1. Run via DeepSeek
    if (deepseekKey && deepseekKey !== "MY_DEEPSEEK_API_KEY" && deepseekKey.trim() !== "") {
      try {
        const response = await fetch("https://api.deepseek.com/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${deepseekKey.trim()}`
          },
          body: JSON.stringify({
            model: "deepseek-chat",
            messages: [
              {
                role: "system",
                content: `${systemPrompt}\n\nYou must respond ONLY with a parse-ready JSON object conforming exactly to this schema:\n${schemaDescriptionText}`
              },
              {
                role: "user",
                content: userPrompt
              }
            ],
            response_format: { type: "json_object" },
            temperature: 0.1
          })
        });

        if (response.ok) {
          const resData = await response.json() as any;
          checkText = resData.choices?.[0]?.message?.content || "";
        } else {
          throw new Error(`DeepSeek API server error: ${response.status}`);
        }
      } catch (err: any) {
        console.warn("DeepSeek check-code failed, fallback to Gemini...", err.message);
      }
    }

    // 2. Fallback to Gemini
    if (!checkText) {
      if (geminiKey && geminiKey !== "MY_GEMINI_API_KEY" && geminiKey.trim() !== "") {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey.trim()}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: `${systemPrompt}\n\nYou must respond ONLY with a parse-ready JSON object conforming exactly to this schema:\n${schemaDescriptionText}\n\nClient Input / Directives:\n${userPrompt}`
              }]
            }],
            generationConfig: {
              responseMimeType: "application/json"
            }
          })
        });

        if (response.ok) {
          const resData = await response.json() as any;
          checkText = resData.candidates?.[0]?.content?.parts?.[0]?.text || "";
        } else {
          throw new Error(`Gemini API edge server error: ${response.status}`);
        }
      } else {
        throw new Error("Neither DEEPSEEK_API_KEY nor GEMINI_API_KEY is configured in your Cloudflare dashboard.");
      }
    }

    try {
      const parsed = JSON.parse(checkText.trim());
      return new Response(JSON.stringify(parsed), {
        headers: { "Content-Type": "application/json" }
      });
    } catch {
      const cleaned = checkText
        .replace(/^[\s\S]*?```json\s*/i, "")
        .replace(/```[\s\S]*?$/, "")
        .trim();
      return new Response(JSON.stringify(JSON.parse(cleaned)), {
        headers: { "Content-Type": "application/json" }
      });
    }

  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message || "An edge software analysis failure occurred." }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
