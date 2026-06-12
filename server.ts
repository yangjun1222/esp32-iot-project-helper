/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

// ESM Support for path
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json());

// Helper to construct legacy Gemini client
function getLegacyGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
    throw new Error(
      "GEMINI_API_KEY environment variable is not set with a real key. " +
      "Please set it or use DEEPSEEK_API_KEY secret."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Robust JSON parser with Markdown formatting removal helper
function safeJsonParse(text: string) {
  try {
    return JSON.parse(text);
  } catch (err) {
    // Attempt parsing by stripping possible wrapping markdown blocks
    const cleaned = text
      .replace(/^[\s\S]*?```json\s*/i, "")
      .replace(/```[\s\S]*?$/, "")
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch (nestedErr) {
      console.error("Failed to parse JSON string. Original text:", text);
      throw new Error("Unable to parse a stable JSON structure from the LLM. Please retry.");
    }
  }
}

/**
 * Unified Multi-LLM Call Handler
 * Prioritizes DeepSeek API when DEEPSEEK_API_KEY is configured.
 * Comfortably falls back to Google Gemini if DeepSeek fails or lacks a key.
 */
async function callLLM(options: {
  systemPrompt: string;
  userPrompt: string;
  geminiSchema?: any; // The schema for Gemini models
  schemaDescriptionText: string; // The schema textual instruction for DeepSeek
}) {
  const deepseekKey = process.env.DEEPSEEK_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  // 1. Run using DeepSeek API
  if (deepseekKey && deepseekKey !== "MY_DEEPSEEK_API_KEY" && deepseekKey.trim() !== "") {
    console.log("[LLM Router] Routing query to DeepSeek (primary model)...");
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
              content: `${options.systemPrompt}\n\nYou must respond ONLY with a parse-ready JSON object conforming exactly to this schema:\n${options.schemaDescriptionText}`
            },
            {
              role: "user",
              content: options.userPrompt
            }
          ],
          response_format: { type: "json_object" },
          temperature: 0.1
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`DeepSeek API server error: ${response.status} - ${errText}`);
      }

      const resData = await response.json() as any;
      const content = resData.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error("Empty response returned from DeepSeek completions.");
      }

      return safeJsonParse(content);
    } catch (err: any) {
      console.warn("[LLM Router] DeepSeek execution failed. Checking Gemini fallback...", err.message);
      if (!geminiKey || geminiKey === "MY_GEMINI_API_KEY" || geminiKey.trim() === "") {
        throw new Error(`DeepSeek invocation failed, and no Google Gemini API key remains as backup. Error: ${err.message}`);
      }
    }
  }

  // 2. Fallback / Default: Google Gemini API
  console.log("[LLM Router] Routing query to Google Gemini (fallback model)...");
  if (!geminiKey || geminiKey === "MY_GEMINI_API_KEY" || geminiKey.trim() === "") {
    throw new Error(
      "Neither DEEPSEEK_API_KEY nor GEMINI_API_KEY environment variable is configured with a real key. " +
      "Please set up the LLM access keys in the platform Secrets panel."
    );
  }

  const ai = getLegacyGeminiClient();
  const prompt = `${options.systemPrompt}\n\nClient Input / Directives:\n${options.userPrompt}`;

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: options.geminiSchema
    }
  });

  const responseText = response.text;
  if (!responseText) {
    throw new Error("No response content received from Gemini.");
  }

  return safeJsonParse(responseText);
}

// ==========================================
// API Endpoint 1: Generate IoT Solution
// ==========================================
app.post("/api/iot/generate", async (req, res) => {
  try {
    const { scenario, problem, targetLanguage = "cpp" } = req.body;
    if (!scenario) {
      return res.status(400).json({ error: "Scenario description is required." });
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

    const geminiSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        scenarioDescription: { type: Type.STRING },
        problemSolved: { type: Type.STRING },
        espChip: { type: Type.STRING, description: "Specific ESP32 S-Series chip chosen, e.g., ESP32-S3" },
        summary: { type: Type.STRING },
        components: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              purpose: { type: Type.STRING },
              voltageRange: { type: Type.STRING },
              interface: { type: Type.STRING },
              notes: { type: Type.STRING }
            },
            required: ["name", "purpose", "voltageRange", "interface", "notes"]
          }
        },
        connections: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              from: { type: Type.STRING },
              to: { type: Type.STRING },
              description: { type: Type.STRING },
              voltage: { type: Type.STRING },
              pinType: { type: Type.STRING, description: "Must be one of: power, ground, digital, analog, i2c, spi, uart, other" }
            },
            required: ["from", "to", "description", "voltage", "pinType"]
          }
        },
        code: {
          type: Type.OBJECT,
          properties: {
            language: { type: Type.STRING, description: "Either 'cpp' or 'micropython'" },
            title: { type: Type.STRING },
            content: { type: Type.STRING, description: "Full complete runnable source code" },
            explanation: { type: Type.STRING }
          },
          required: ["language", "title", "content", "explanation"]
        },
        diagramJson: { type: Type.STRING },
        wokwiInstructions: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      },
      required: [
        "title", "scenarioDescription", "problemSolved", "espChip", "summary",
        "components", "connections", "code", "diagramJson", "wokwiInstructions"
      ]
    };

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

    const result = await callLLM({
      systemPrompt,
      userPrompt,
      geminiSchema,
      schemaDescriptionText
    });

    res.json(result);
  } catch (error: any) {
    console.error("Error generating IoT solution:", error);
    res.status(500).json({ error: error.message || "An error occurred during generation." });
  }
});


// ==========================================
// API Endpoint 2: Hardware Safety Checker
// ==========================================
app.post("/api/iot/check-connections", async (req, res) => {
  try {
    const { connections, components, espChip } = req.body;

    if (!connections || !Array.isArray(connections)) {
      return res.status(400).json({ error: "An array of user connections is required." });
    }

    const systemPrompt = `You are an expert Electronics & Hardware Quality Assurance Auditor specializing in ESP32 S-Series MCU boards.
The user is modeling a connection map for their IoT circuit. Analyze these pins and connection records to identify risks, incompatibilities, short circuits, or wiring errors.
Specifically audit matching voltage levels (ESP32 is 3.3V logic tolerant, 5V direct pins are dangerous and need level shifting), potential direct power-to-gnd shorts, missing standard interfaces, and unpowered active devices.
IMPORTANT: Respond with annotations, messages, and recommendations written in Chinese (简体中文). Keep code and pin identifiers in English.`;

    const userPrompt = `Context:
ESP32 Controller chip: ${espChip || "ESP32 S-Series"}
Components declared: ${JSON.stringify(components || [])}
Connection pathways: ${JSON.stringify(connections)}`;

    const geminiSchema = {
      type: Type.OBJECT,
      properties: {
        isSafe: { type: Type.BOOLEAN, description: "True if no fatal errors (level 'error') were detected." },
        summary: { type: Type.STRING },
        issues: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING, description: "Must be 'error', 'warning', or 'info'" },
              message: { type: Type.STRING },
              component: { type: Type.STRING },
              recommendation: { type: Type.STRING }
            },
            required: ["type", "message", "recommendation"]
          }
        },
        voltageMap: {
          type: Type.OBJECT,
          description: "Dictionary mapping connections to safety level annotations"
        }
      },
      required: ["isSafe", "summary", "issues", "voltageMap"]
    };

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

    const result = await callLLM({
      systemPrompt,
      userPrompt,
      geminiSchema,
      schemaDescriptionText
    });

    res.json(result);
  } catch (error: any) {
    console.error("Error checking hardware connections:", error);
    res.status(500).json({ error: error.message || "An error occurred during circuit verification." });
  }
});


// ==========================================
// API Endpoint 3: Software Code Validator
// ==========================================
app.post("/api/iot/check-code", async (req, res) => {
  try {
    const { code, language = "cpp", espChip, connections } = req.body;

    if (!code) {
      return res.status(400).json({ error: "Code content is empty and cannot be validated." });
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

    const geminiSchema = {
      type: Type.OBJECT,
      properties: {
        isValid: { type: Type.BOOLEAN, description: "True if no critical compile-locking errors exist" },
        issues: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              severity: { type: Type.STRING, description: "Must be 'error', 'warning', or 'info'" },
              line: { type: Type.STRING, description: "e.g., 'Line 12', 'loop()'" },
              message: { type: Type.STRING },
              fix: { type: Type.STRING }
            },
            required: ["severity", "message"]
          }
        },
        explanation: { type: Type.STRING },
        optimizedCode: { type: Type.STRING, description: "Full fully-functioning embedded source code with repairs applied" }
      },
      required: ["isValid", "issues", "explanation", "optimizedCode"]
    };

    const schemaDescriptionText = `{
  "isValid": boolean,
  "issues": [
    { "severity": "error/warning/info", "line": "code line context", "message": "Chinese review", "fix": "Chinese action suggestion" }
  ],
  "explanation": "Chinese summary of repairs",
  "optimizedCode": "Perfect complete runnable source code matching reference wires"
}`;

    const result = await callLLM({
      systemPrompt,
      userPrompt,
      geminiSchema,
      schemaDescriptionText
    });

    res.json(result);
  } catch (error: any) {
    console.error("Error validating code:", error);
    res.status(500).json({ error: error.message || "An error occurred during code analysis." });
  }
});


// Serve static assets and inject Vite middleware in development
async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files in production
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
}

setupVite().then(() => {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[ESP32 IoT Assistant Backend] Running on http://0.0.0.0:${PORT}`);
  });
});
