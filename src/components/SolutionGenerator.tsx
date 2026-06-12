/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { 
  Cpu, 
  Settings, 
  Terminal, 
  Layers, 
  HelpCircle, 
  Play, 
  Copy, 
  Check, 
  Code2, 
  Sparkles, 
  FileJson,
  Wifi,
  ExternalLink,
  RefreshCw,
  Info
} from "lucide-react";
import { IoTProjectSolution, ComponentItem, ConnectionLink } from "../types";

interface SolutionGeneratorProps {
  onSolutionGenerated: (solution: IoTProjectSolution) => void;
  currentSolution: IoTProjectSolution | null;
}

const SCENARIO_PRESETS = [
  {
    title: "DHT22 气候监测仪 + OLED",
    scenario: "构建一个智能室内气候监测仪，每 5 秒读取一次温度和湿度，将其显示在 SSD1306 I2C OLED 显示屏上，并通过本地 WiFi 将数据传输至 MQTT 代理或 HTTP 终点。",
    problem: "需要防止因单线程阻塞导致的系统死锁、处理 SSD1306 无响应的安全应对措施，以及自动管理 WiFi 重新连接。"
  },
  {
    title: "BLE 土壤分析仪 + 电池电量条",
    scenario: "创建一个户外 Bluetooth Low Energy (BLE) 植物土壤湿度传感器，使用容性土壤湿度传感器和电池电压检查器。广播自定义 BLE 环境传感器遥测数据。",
    problem: "在 15 秒的 BLE 广播周期之间使用 deep sleep 状态以最大化降低功耗，并且仅在活动测量期间开启传感器电源引脚以避免电腐蚀。"
  },
  {
    title: "环境智能光控器",
    scenario: "连接模拟光敏电阻 (LDR) 传感器以通过 PWM 控制 RGB LED 灯带。将光强和颜色值同步到直接托管在 ESP32 芯片上的本地 Web Server。",
    problem: "确保 PWM 频率在 ESP32-S3 上正常运行且无闪烁，并配置非阻塞的异步 Web Server 路由。"
  },
  {
    title: "WiFi 气体和警报看门狗",
    scenario: "使用 MQ-135 传感器和有源蜂鸣器 (Buzzer) 构建工业级空气质量监测器。当有害气体 PPM 超过安全范围时，通过 WiFi 发送警告邮件或 Webhook 通知。",
    problem: "通过在模拟量读取上使用滑动平均滤波 (moving-average filtering) 来消除误报脉冲，并在不阻塞其他代码的情况下平滑管理蜂鸣器 PWM 报警。"
  }
];

const LOADING_TIPS = [
  "正在选择内置 Wi-Fi 和 Bluetooth 的优质高速 ESP32-S3 核心芯片...",
  "正在创建标准 single-bus、I2C、SPI 和 PWM 引脚分配...",
  "正在规划完整的 Point-to-Point 接线连接...",
  "正在计算总线上匹配的拉电阻约束...",
  "正在根据您的硬件自适应引脚编写非阻塞的异步固件 (C++ / MicroPython)...",
  "正在格式化离线仿真布局配置 (diagram.json)..."
];

export default function SolutionGenerator({ onSolutionGenerated, currentSolution }: SolutionGeneratorProps) {
  const [scenarioInput, setScenarioInput] = useState("");
  const [problemInput, setProblemInput] = useState("");
  const [targetLanguage, setTargetLanguage] = useState<"cpp" | "micropython">("cpp");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingTipIdx, setLoadingTipIdx] = useState(0);
  const [currentTab, setCurrentTab] = useState<"overview" | "wiring" | "code" | "simulation">("overview");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const startTipRotation = () => {
    setLoadingTipIdx(0);
    const interval = setInterval(() => {
      setLoadingTipIdx((prev) => (prev + 1) % LOADING_TIPS.length);
    }, 4000);
    return interval;
  };

  const handleSelectPreset = (preset: typeof SCENARIO_PRESETS[0]) => {
    setScenarioInput(preset.scenario);
    setProblemInput(preset.problem);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scenarioInput.trim()) return;

    setIsLoading(true);
    setErrorMsg(null);
    const intervalId = startTipRotation();

    try {
      const res = await fetch("/api/iot/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario: scenarioInput,
          problem: problemInput,
          targetLanguage
        })
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Failed to generate solution.");
      }

      const data = await res.json();
      onSolutionGenerated(data);
      setCurrentTab("overview");
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "An error occurred while calling the planning service.");
    } finally {
      clearInterval(intervalId);
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text: string, setCopiedFn: (val: boolean) => void) => {
    navigator.clipboard.writeText(text);
    setCopiedFn(true);
    setTimeout(() => setCopiedFn(false), 2000);
  };

  const getPinTypeStyles = (type: string) => {
    switch (type.toLowerCase()) {
      case "power":
        return { bg: "bg-red-950 text-red-400 border-red-900", dot: "bg-red-500" };
      case "ground":
        return { bg: "bg-gray-900 text-gray-400 border-gray-800", dot: "bg-gray-500" };
      case "i2c":
        return { bg: "bg-amber-950 text-amber-400 border-amber-900", dot: "bg-amber-500" };
      case "spi":
        return { bg: "bg-blue-950 text-blue-400 border-blue-900", dot: "bg-blue-500" };
      case "digital":
        return { bg: "bg-emerald-950 text-emerald-400 border-emerald-900", dot: "bg-emerald-500" };
      case "analog":
        return { bg: "bg-purple-950 text-purple-400 border-purple-900", dot: "bg-purple-500" };
      default:
        return { bg: "bg-slate-900 text-slate-400 border-slate-800", dot: "bg-slate-500" };
    }
  };

  return (
    <div id="solution-generator" className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      {/* Input Parameters Section */}
      <div className="lg:col-span-12 xl:col-span-5 space-y-6">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm shadow-xl">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-cyan-400" />
            <h2 className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">项目架构规划器</h2>
          </div>
 
           {/* Preset Buttons */}
          <div className="mb-6">
            <label className="block text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-2">预设应用模板</label>
            <div className="grid grid-cols-2 gap-2">
              {SCENARIO_PRESETS.map((preset, index) => (
                <button
                  key={index}
                  type="button"
                  id={`preset-btn-${index}`}
                  onClick={() => handleSelectPreset(preset)}
                  className="p-2 text-left text-xs bg-slate-950 hover:bg-cyan-950/20 border border-slate-800 hover:border-cyan-900/60 rounded text-slate-300 transition-all duration-200"
                >
                  <Cpu className="w-3.5 h-3.5 inline mr-1 text-cyan-400" />
                  {preset.title}
                </button>
              ))}
            </div>
          </div>
 
           <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <label htmlFor="scenario-desc" className="block text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-2">
                使用场景 / 方案设计目标 *
              </label>
              <textarea
                id="scenario-desc"
                rows={4}
                value={scenarioInput}
                onChange={(e) => setScenarioInput(e.target.value)}
                placeholder="例如：构建一个能检测湿度的遥测节点，将读取值显示在小屏上，并通过 WiFi 推送通知。"
                className="w-full text-sm bg-slate-950 text-slate-200 border border-slate-800 rounded p-3 text-slate-300 resize-none focus:border-cyan-500 outline-none transition"
                required
              />
            </div>
 
            <div>
              <label htmlFor="problem-solved" className="block text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-2">
                需要特别解决的开发痛点 / 问题 (可选)
              </label>
              <textarea
                id="problem-solved"
                rows={2}
                value={problemInput}
                onChange={(e) => setProblemInput(e.target.value)}
                placeholder="例如：电池消耗过快、传感器读数波动抖动，或 WiFi 断连重连处理。"
                className="w-full text-sm bg-slate-950 text-slate-200 border border-slate-800 rounded p-3 text-slate-300 resize-none focus:border-cyan-500 outline-none transition"
              />
            </div>
 
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-2">固件开发平台</label>
                <div className="flex bg-slate-950 p-1 border border-slate-800 rounded">
                  <button
                    type="button"
                    onClick={() => setTargetLanguage("cpp")}
                    className={`flex-1 py-1.5 text-xs font-bold rounded uppercase tracking-wider transition-all ${
                      targetLanguage === "cpp"
                        ? "bg-cyan-600 text-slate-950"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    C++ / Arduino
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetLanguage("micropython")}
                    className={`flex-1 py-1.5 text-xs font-bold rounded uppercase tracking-wider transition-all ${
                      targetLanguage === "micropython"
                        ? "bg-cyan-600 text-slate-950"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    MicroPython
                  </button>
                </div>
              </div>
 
              <div className="flex flex-col justify-end">
                <button
                  type="submit"
                  id="btn-generate-solution"
                  disabled={isLoading || !scenarioInput.trim()}
                  className="w-full py-3.5 bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold rounded uppercase tracking-widest text-xs transition-colors cursor-pointer flex items-center justify-center gap-2 hover:shadow-[0_0_12px_rgba(6,182,212,0.3)] disabled:opacity-50"
                >
                  {isLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current text-slate-950" />
                  )}
                  {isLoading ? "正在生成..." : "生成解决方案"}
                </button>
              </div>
            </div>
          </form>
 
          {errorMsg && (
            <div className="mt-4 p-3 bg-red-950/30 border border-red-900/50 rounded-xl text-xs text-red-400">
              <span className="font-semibold">方案生成失败：</span>
              {errorMsg}
              <div className="mt-1 text-slate-400">
                提示：请确保您的 GEMINI_API_KEY 已正确配置在侧边栏的 Settings &gt; Secrets 面板中。
              </div>
            </div>
          )}
        </div>
 
        {/* Info box explaining hardware constraints */}
        <div className="bg-slate-950/40 border border-slate-900 rounded-2xl p-4 text-xs text-slate-400 space-y-2">
          <div className="flex items-center gap-1.5 text-slate-300 font-semibold mb-1">
            <Cpu className="w-4 h-4 text-emerald-400" />
            ESP32 S系列微控制器架构配置
          </div>
          <p>
            本规划器专门针对 <b>ESP32-S2</b> 和 <b>ESP32-S3</b> 芯片。
            这些模组内部集成了高速 2.4 GHz Wi-Fi (802.11b/g/n) 以及低功耗 Bluetooth 5 (LE) 射频，适用于多种传感器遥测基站。
          </p>
          <div className="flex items-center gap-4 pt-1 font-mono text-[10px] text-slate-500">
            <span>⚡ 工作电压：3.3V Logic 逻辑电平</span>
            <span>📶 内置集成 BLE / Wi-Fi</span>
          </div>
        </div>
      </div>

      {/* Generated Solution Display */}
      <div className="lg:col-span-12 xl:col-span-7">
        {isLoading ? (
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-12 flex flex-col items-center justify-center min-h-[440px] text-center space-y-4">
            <div className="relative">
              <div className="w-16 h-16 border-4 border-slate-800 border-t-cyan-500 rounded-full animate-spin"></div>
              <Sparkles className="w-6 h-6 text-cyan-400 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
            </div>
            <div className="text-slate-200 font-bold uppercase tracking-widest text-[11px] text-slate-450">正在起草硬件解决方案...</div>
            <p className="text-xs text-slate-400 max-w-sm h-12 flex items-center justify-center px-4 animate-fade-in transition-all">
              "{LOADING_TIPS[loadingTipIdx]}"
            </p>
          </div>
        ) : currentSolution ? (
          <div className="bg-slate-900/80 border border-slate-800 rounded p-1 flex flex-col overflow-hidden min-h-[480px]">
            {/* Header */}
            <div className="bg-slate-950/80 p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="text-[10px] uppercase font-mono tracking-wider text-cyan-400 flex items-center gap-1">
                  <Wifi className="w-3 h-3" />
                  ESP32 S系列方案规划
                </div>
                <h3 className="text-lg font-bold text-slate-100">{currentSolution.title}</h3>
              </div>
              <div className="px-2.5 py-1 bg-cyan-950/20 border border-cyan-900/50 text-cyan-400 rounded text-xs font-bold font-mono self-start sm:self-center">
                {currentSolution.espChip}
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="bg-slate-950/40 border-b border-slate-800 flex overflow-x-auto text-[10px] font-mono uppercase tracking-widest scrollbar-none">
              <button
                type="button"
                id="tab-overview"
                onClick={() => setCurrentTab("overview")}
                className={`flex items-center gap-1.5 py-3.5 px-4 border-b-2 font-bold transition cursor-pointer shrink-0 ${
                  currentTab === "overview"
                    ? "border-cyan-500 text-cyan-400 bg-cyan-950/10"
                    : "border-transparent text-slate-500 hover:text-slate-200 hover:bg-slate-800/10"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                概述 &amp; BOM 清单
              </button>
              <button
                type="button"
                id="tab-wiring"
                onClick={() => setCurrentTab("wiring")}
                className={`flex items-center gap-1.5 py-3.5 px-4 border-b-2 font-bold transition cursor-pointer shrink-0 ${
                  currentTab === "wiring"
                    ? "border-cyan-500 text-cyan-400 bg-cyan-950/10"
                    : "border-transparent text-slate-500 hover:text-slate-200 hover:bg-slate-800/10"
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                接线 &amp; 引脚分配
              </button>
              <button
                type="button"
                id="tab-code"
                onClick={() => setCurrentTab("code")}
                className={`flex items-center gap-1.5 py-3.5 px-4 border-b-2 font-bold transition cursor-pointer shrink-0 ${
                  currentTab === "code"
                    ? "border-cyan-500 text-cyan-400 bg-cyan-950/10"
                    : "border-transparent text-slate-500 hover:text-slate-200 hover:bg-slate-800/10"
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                固件源码
              </button>
              <button
                type="button"
                id="tab-simulation"
                onClick={() => setCurrentTab("simulation")}
                className={`flex items-center gap-1.5 py-3.5 px-4 border-b-2 font-bold transition cursor-pointer shrink-0 ${
                  currentTab === "simulation"
                    ? "border-cyan-500 text-cyan-400 bg-cyan-950/10"
                    : "border-transparent text-slate-500 hover:text-slate-200 hover:bg-slate-800/10"
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                Wokwi 仿真
              </button>
            </div>

            {/* Tab Contents */}
            <div className="p-6 flex-1 text-slate-300 text-sm overflow-y-auto max-h-[500px] custom-scrollbar">
              
              {currentTab === "overview" && (
                <div className="space-y-6">
                  {/* Summary Block */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">系统方案设计概述</h4>
                    <p className="leading-relaxed text-slate-300 text-[13px] bg-slate-950/30 p-4 rounded-xl border border-slate-800">
                      {currentSolution.summary}
                    </p>
                  </div>

                  {/* Bill Of Materials */}
                  <div>
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-cyan-400 inline" />
                      物理物料清单 (BOM) 与设备模组
                    </h4>
                    <div className="overflow-x-auto border border-slate-850 rounded">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-950/50 text-[10px] font-mono uppercase tracking-wider text-slate-500 border-b border-slate-800">
                            <th className="py-2.5 px-3">模块/组件名称</th>
                            <th className="py-2.5 px-3">工作电压 VCC</th>
                            <th className="py-2.5 px-3">通信总线/接口类型</th>
                            <th className="py-2.5 px-3">主要功用用途</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 bg-slate-950/10 text-xs">
                          {currentSolution.components.map((c, i) => (
                            <tr key={i} className="hover:bg-slate-800/20">
                              <td className="py-2.5 px-3 font-semibold text-slate-200">{c.name}</td>
                              <td className="py-2.5 px-3 font-mono text-emerald-450">{c.voltageRange}</td>
                              <td className="py-2.5 px-3 font-mono text-cyan-450">{c.interface}</td>
                              <td className="py-2.5 px-3 text-slate-400">{c.purpose}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Constraints Check tip */}
                  <div className="flex gap-2.5 items-start bg-cyan-950/10 border border-cyan-900/20 rounded p-3 text-xs text-slate-300">
                    <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-cyan-400 uppercase tracking-widest text-[9px] mr-1">链路审计协同集成：</span> 这些规划的物理引脚已经自动并实时同步到下方的<b>「硬件链路审计」</b>和右侧的<b>「固件工作室」</b>中。可在对应的功能区自定义、安全检查，或直接一键纠析！
                    </div>
                  </div>
                </div>
              )}

              {currentTab === "wiring" && (
                <div className="space-y-4">
                  <div>
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Point-To-Point 物理引脚分配接线图表</h4>
                    <p className="text-xs text-slate-400 mb-3">
                      请严格对应下方引脚接线表连接电路，以免发生短路和过压，或因接口接错导致运行失败。
                    </p>
                  </div>

                  <div className="overflow-x-auto border border-slate-850 rounded">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-950/50 text-[10px] font-mono uppercase tracking-wider text-slate-500 border-b border-slate-800">
                          <th className="py-2.5 px-3">外设组件源引脚</th>
                          <th className="py-2.5 px-3">连接至 MCU (ESP32) 目标引脚</th>
                          <th className="py-2.5 px-3">工作逻辑电压</th>
                          <th className="py-2.5 px-3">电气特性分类</th>
                          <th className="py-2.5 px-3">接线详细说明</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 bg-slate-950/10 text-xs">
                        {currentSolution.connections.map((c, i) => {
                          const style = getPinTypeStyles(c.pinType);
                          return (
                            <tr key={i} className="hover:bg-slate-800/20">
                              <td className="py-2.5 px-3 font-mono text-slate-200">{c.from}</td>
                              <td className="py-2.5 px-3 font-mono text-cyan-400 font-bold">{c.to}</td>
                              <td className="py-2.5 px-3 font-mono text-slate-400">{c.voltage}</td>
                              <td className="py-2.5 px-3">
                                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-medium font-mono ${style.bg}`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`}></span>
                                  {c.pinType}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-400 max-w-xs">{c.description}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {currentTab === "code" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-0.5">{currentSolution.code.title}</h4>
                      <p className="text-[10px] text-slate-500 font-mono">编程平台: {currentSolution.code.language === "cpp" ? "Arduino C++" : "MicroPython"}</p>
                    </div>
                    <button
                      type="button"
                      id="btn-copy-code"
                      onClick={() => copyToClipboard(currentSolution.code.content, setCopiedCode)}
                      className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 text-cyan-400 border border-slate-800 hover:border-cyan-500 rounded text-xs flex items-center gap-1.5 transition-all cursor-pointer font-bold uppercase tracking-wider"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCode ? "已复制" : "复制固件源码"}
                    </button>
                  </div>

                  <div className="relative rounded-xl border border-slate-800 bg-slate-950 overflow-hidden font-mono text-xs shadow-inner">
                    <pre className="p-4 overflow-x-auto text-[11px] text-emerald-400 leading-relaxed custom-scrollbar max-h-[350px]">
                      <code>{currentSolution.code.content}</code>
                    </pre>
                  </div>

                  <div className="bg-slate-950/40 p-4 border border-slate-900 rounded-xl space-y-1">
                    <div className="text-xs font-semibold text-slate-300">固件编程架构逻辑解析：</div>
                    <p className="text-xs text-slate-400 leading-relaxed">{currentSolution.code.explanation}</p>
                  </div>
                </div>
              )}

              {currentTab === "simulation" && (
                <div className="space-y-5">
                  <div>
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">在线仿真实验室 (Wokwi)</h4>
                    <p className="text-xs text-slate-400 mb-3">
                      直接在网页中运行仿真此款设计！将配置项粘贴到 <b>Wokwi Simulator</b> 中，安全免烧录。
                    </p>
                  </div>

                  <div className="bg-slate-950 p-4 border border-slate-800 rounded space-y-3">
                    <div className="flex items-center justify-between border-b border-cyan-950 pb-2">
                      <span className="text-[10px] uppercase font-bold text-cyan-400 flex items-center gap-1.5">
                        <FileJson className="w-3.5 h-3.5" />
                        diagram.json 配置脚本
                      </span>
                      <button
                        type="button"
                        id="btn-copy-json"
                        onClick={() => copyToClipboard(currentSolution.diagramJson, setCopiedJson)}
                        className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-cyan-400 hover:text-cyan-300 border border-slate-800 rounded text-[10px] flex items-center gap-1.5 transition-all cursor-pointer font-bold uppercase"
                      >
                        {copiedJson ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        {copiedJson ? "已复制" : "复制 JSON"}
                      </button>
                    </div>
                    <pre className="text-[10px] font-mono text-slate-400 leading-normal overflow-x-auto max-h-[140px] custom-scrollbar bg-slate-950">
                      <code>{currentSolution.diagramJson}</code>
                    </pre>
                  </div>

                  <div className="space-y-3">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-550">按步仿真操作指引：</span>
                    <ol className="list-decimal list-inside space-y-2 text-xs text-slate-350 bg-slate-900/20 p-4 rounded border border-slate-800/60 font-mono">
                      {currentSolution.wokwiInstructions.map((instruction, idx) => (
                        <li key={idx} className="leading-relaxed">
                          <span className="text-slate-450">{instruction}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="flex justify-end pt-2">
                    <a
                      href="https://wokwi.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-350 font-bold uppercase tracking-wider cursor-pointer"
                    >
                      跳转至 Wokwi 仿真门户
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

            </div>
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-dashed border-slate-800 rounded-2xl p-12 flex flex-col items-center justify-center min-h-[440px] text-center space-y-4">
            <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl text-slate-500 shadow-inner">
              <Cpu className="w-12 h-12 text-slate-600 animate-pulse" />
            </div>
            <div className="text-slate-300 font-semibold text-sm">系统方案输出区</div>
            <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
              请在左侧定义您的 IoT 场景和拟开发目标，或直接点击预设应用模板，点击“生成解决方案”，我们将直接起草完整的物料清单 (BOM)、引脚接线分配，并配套生成对应的非阻塞固件源码！
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
