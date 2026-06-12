/**
 * Cloudflare Pages Function for /api/iot/check-connections
 */
interface Env {
  DEEPSEEK_API_KEY?: string;
  GEMINI_API_KEY?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const { connections, components, espChip } = await context.request.json() as any;

    if (!connections || !Array.isArray(connections)) {
      return new Response(JSON.stringify({ error: "An array of user connections is required." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const systemPrompt = `You are an expert Electronics & Hardware Quality Assurance Auditor specializing in ESP32 S-Series MCU boards.
The user is modeling a connection map for their IoT circuit. Analyze these pins and connection records to identify risks, incompatibilities, short circuits, or wiring errors.
Specifically audit matching voltage levels (ESP32 is 3.3V logic tolerant, 5V direct pins are dangerous and need level shifting), potential direct power-to-gnd shorts, missing standard interfaces, and unpowered active devices.
IMPORTANT: Respond with annotations, messages, and recommendations written in Chinese (简体中文). Keep code and pin identifiers in English.`;

    const userPrompt = `Context:
ESP32 Controller chip: ${espChip || "ESP32 S-Series"}
Components declared: ${JSON.stringify(components || [])}
Connection pathways: ${JSON.stringify(connections)}`;

    const schemaDescriptionText = `{
  "isSafe": boolean,
  "summary": "Chinese summary of findings",
  "issues": [
    { "type": "error/warning/info", "message": "Chinese details", "component": "Subject Component", "recommendation": "Chinese how-to-fix guide" }
  ],
  "voltageMap": {
    "ESP32-S3 Pin -> Sensor Pin": "Chinese safety annotation"
  }
}`;

    const deepseekKey = context.env.DEEPSEEK_API_KEY;
    const geminiKey = context.env.GEMINI_API_KEY;

    let auditText = "";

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
          auditText = resData.choices?.[0]?.message?.content || "";
        } else {
          throw new Error(`DeepSeek API server error: ${response.status}`);
        }
      } catch (err: any) {
        console.warn("DeepSeek check-connections failed, fallback to Gemini...", err.message);
      }
    }

    // 2. Fallback to Gemini
    if (!auditText) {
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
          auditText = resData.candidates?.[0]?.content?.parts?.[0]?.text || "";
        } else {
          throw new Error(`Gemini API edge server error: ${response.status}`);
        }
      } else {
        throw new Error("Neither DEEPSEEK_API_KEY nor GEMINI_API_KEY is configured in your Cloudflare dashboard.");
      }
    }

    try {
      const parsed = JSON.parse(auditText.trim());
      return new Response(JSON.stringify(parsed), {
        headers: { "Content-Type": "application/json" }
      });
    } catch {
      const cleaned = auditText
        .replace(/^[\s\S]*?```json\s*/i, "")
        .replace(/```[\s\S]*?$/, "")
        .trim();
      return new Response(JSON.stringify(JSON.parse(cleaned)), {
        headers: { "Content-Type": "application/json" }
      });
    }

  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message || "An edge verification failure occurred." }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
