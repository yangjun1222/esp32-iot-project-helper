/**
 * Cloudflare Pages Function for /api/iot/generate
 */
interface Env {
  DEEPSEEK_API_KEY?: string;
  GEMINI_API_KEY?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const { scenario, problem, targetLanguage = "cpp" } = await context.request.json() as any;
    if (!scenario) {
      return new Response(JSON.stringify({ error: "Scenario description is required." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const systemPrompt = `You are an expert IoT Solution Architect specializing in the ESP32 S-Series family (ESP32-S2, ESP32-S3, etc.) equipped with WiFi & Bluetooth.
You design high-quality, fully safe electronic wiring topologies and robust low-level embedded software scripts.
IMPORTANT: You MUST write all consumer-facing titles, descriptions, summaries, error evaluations, and instructions in Chinese (简体中文). Technical keywords (such as ESP32, GPIO, VCC, GND, WiFi, etc.) and code must remain in English.`;

    const userPrompt = `Generate a comprehensive hardware and software IoT solution based on:
- User Scenario: ${scenario}
- Specific Target Problems: ${problem || "Not specified, design general solution"}
- Programming Language Choice: ${targetLanguage === "micropython" ? "MicroPython" : "C++ (Arduino IDE/VS Code/PlatformIO)"}

Key Deliverables REQUIRED in the response:
1. Choose an optimal specific ESP32 board (e.g. ESP32-S3-DevKitC-1, ESP32-S2, etc.) explaining why it fits.
2. Outline list of required modules/sensors (including voltages range, interface: I2C/SPI/O/A/UART).
3. Specify exact point-to-point pin wiring table.
4. Provide robust, clean, complete compilable/runnable Example Code under the "code" property.
5. A step-by-step instruction guide on how to program, wire, and emulate this project using Wokwi or VS Code.
6. A valid mockup Wokwi "diagram.json" template configuration representing the elements.`;

    const schemaDescriptionText = `{
  "title": "String (Chinese)",
  "scenarioDescription": "String (Chinese)",
  "problemSolved": "String (Chinese)",
  "espChip": "String (e.g. 'ESP32-S3')",
  "summary": "String (Chinese)",
  "components": [
    { "name": "Sensor Name", "purpose": "Chinese", "voltageRange": "e.g. 3.3V", "interface": "e.g. I2C", "notes": "Chinese" }
  ],
  "connections": [
    { "from": "DHT22 VCC", "to": "ESP32-S3 3V3", "description": "Chinese description", "voltage": "3.3V", "pinType": "power/ground/digital/analog/i2c/spi/uart/other" }
  ],
  "code": {
    "language": "cpp or micropython",
    "title": "main.cpp or main.py",
    "content": "Complete runnable embedded firmware code",
    "explanation": "Chinese walkthrough"
  },
  "diagramJson": "String holding high-quality valid diagram.json configuration for Wokwi",
  "wokwiInstructions": ["Instruction 1 in Chinese", "Instruction 2 in Chinese"]
}`;

    const deepseekKey = context.env.DEEPSEEK_API_KEY;
    const geminiKey = context.env.GEMINI_API_KEY;

    let solutionText = "";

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
          solutionText = resData.choices?.[0]?.message?.content || "";
        } else {
          throw new Error(`DeepSeek API server error: ${response.status}`);
        }
      } catch (err: any) {
        console.warn("DeepSeek edge call failed, falling back to Gemini...", err.message);
      }
    }

    // 2. Fallback to Gemini
    if (!solutionText) {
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
          solutionText = resData.candidates?.[0]?.content?.parts?.[0]?.text || "";
        } else {
          throw new Error(`Gemini API edge server error: ${response.status}`);
        }
      } else {
        throw new Error("Neither DEEPSEEK_API_KEY nor GEMINI_API_KEY is configured in your Cloudflare dashboard.");
      }
    }

    // Parse and return securely
    try {
      const parsed = JSON.parse(solutionText.trim());
      return new Response(JSON.stringify(parsed), {
        headers: { "Content-Type": "application/json" }
      });
    } catch {
      const cleaned = solutionText
        .replace(/^[\s\S]*?```json\s*/i, "")
        .replace(/```[\s\S]*?$/, "")
        .trim();
      return new Response(JSON.stringify(JSON.parse(cleaned)), {
        headers: { "Content-Type": "application/json" }
      });
    }

  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message || "An edge execution failure occurred." }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
