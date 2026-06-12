/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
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
  Info,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  Plus,
  Compass,
  FileCode,
  Wrench,
  AlertTriangle,
  Lightbulb,
  CheckCircle2,
  FileText
} from "lucide-react";
import SolutionGenerator from "./components/SolutionGenerator";
import { 
  IoTProjectSolution, 
  UserConnection, 
  HardwareCheckResult, 
  CodeCheckResult 
} from "./types";

export default function App() {
  const [solution, setSolution] = useState<IoTProjectSolution | null>(null);
  
  // Interactive Custom Wire States
  const [connections, setConnections] = useState<UserConnection[]>([]);
  const [componentsList, setComponentsList] = useState<string[]>(["ESP32-S3"]);
  
  // Custom wire addition form states
  const [newFromComp, setNewFromComp] = useState("ESP32-S3");
  const [newFromPin, setNewFromPin] = useState("");
  const [newToComp, setNewToComp] = useState("");
  const [newToPin, setNewToPin] = useState("");
  const [newWireNote, setNewWireNote] = useState("");

  // Software text state
  const [userCode, setUserCode] = useState<string>("");
  const [codeLanguage, setCodeLanguage] = useState<"cpp" | "micropython">("cpp");

  // Audit state
  const [hardwareCheck, setHardwareCheck] = useState<HardwareCheckResult | null>(null);
  const [isHwChecking, setIsHwChecking] = useState(false);
  const [hwErrorMsg, setHwErrorMsg] = useState<string | null>(null);

  // Code validation state
  const [codeCheck, setCodeCheck] = useState<CodeCheckResult | null>(null);
  const [isCodeChecking, setIsCodeChecking] = useState(false);
  const [codeErrorMsg, setCodeErrorMsg] = useState<string | null>(null);

  // Alert dismiss
  const [copiedCodeSuccess, setCopiedCodeSuccess] = useState(false);

  // Sync connections and code once a new solution is drafted
  const handleSolutionGenerated = (newSolution: IoTProjectSolution) => {
    setSolution(newSolution);
    
    // Extract unique modules to suggest for target drops
    const compNames = ["ESP32-S3", ...newSolution.components.map(c => c.name)];
    setComponentsList(compNames);
    if (newSolution.components.length > 0) {
      setNewToComp(newSolution.components[0].name);
    }

    // Load initial recommended connections
    const mapped: UserConnection[] = newSolution.connections.map((conn, idx) => {
      // Slicing pin sources
      const rawFrom = conn.from.split(" ");
      const fromC = rawFrom[0] || "Sensor";
      const fromP = rawFrom.slice(1).join(" ") || "VCC";

      const rawTo = conn.to.split(" ");
      const toC = rawTo[0] || "ESP32-S3";
      const toP = rawTo.slice(1).join(" ") || "GPIO";

      return {
        id: `wire-${idx}-${Date.now()}`,
        fromComponent: conn.from.includes("GND") || conn.from.includes("VCC") || conn.from.includes("VDD") || conn.from.includes("DATA") || conn.from.includes("SCL") || conn.from.includes("SDA")
          ? conn.from.split(" ").slice(0, -1).join(" ") || "Device"
          : conn.from,
        fromPin: conn.from.split(" ").slice(-1)[0] || "DATA",
        toComponent: conn.to.includes("GPIO") || conn.to.includes("GND") || conn.to.includes("3V3") || conn.to.includes("5V")
          ? conn.to.split(" ").slice(0, -1).join(" ") || "ESP32-S3"
          : conn.to,
        toPin: conn.to.split(" ").slice(-1)[0] || "GPIO",
        notes: conn.description
      };
    });
    setConnections(mapped);

    // Sync firmware text state
    setUserCode(newSolution.code.content);
    setCodeLanguage(newSolution.code.language);

    // Clear previous scans
    setHardwareCheck(null);
    setCodeCheck(null);
  };

  // Add individual custom wire
  const handleAddWire = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFromPin.trim() || !newToPin.trim()) return;

    const newWire: UserConnection = {
      id: `wire-custom-${Date.now()}`,
      fromComponent: newFromComp,
      fromPin: newFromPin.toUpperCase().trim(),
      toComponent: newToComp || "ESP32-S3",
      toPin: newToPin.toUpperCase().trim(),
      notes: newWireNote.trim() || undefined
    };

    setConnections([...connections, newWire]);
    setNewFromPin("");
    setNewToPin("");
    setNewWireNote("");
  };

  // Delete matching wire
  const handleDeleteWire = (id: string) => {
    setConnections(connections.filter(c => c.id !== id));
  };

  // Wire list reset to default proposed schematic
  const handleResetWires = () => {
    if (!solution) return;
    handleSolutionGenerated(solution);
  };

  // Trigger Hardware Logic Checker
  const triggerHardwareAudit = async () => {
    if (connections.length === 0) return;
    setIsHwChecking(true);
    setHwErrorMsg(null);
    setHardwareCheck(null);

    try {
      const payloadComponents = solution ? solution.components : [
        { name: "ESP32-S3", purpose: "Microcontroller logic core", voltageRange: "3.3V", interface: "GPIO, ADC, I2C", notes: "Operating core" }
      ];
      
      const res = await fetch("/api/iot/check-connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          connections: connections.map(c => ({
            from: `${c.fromComponent} ${c.fromPin}`,
            to: `${c.toComponent} ${c.toPin}`,
            notes: c.notes
          })),
          components: payloadComponents,
          espChip: solution?.espChip || "ESP32-S3 DevKit"
        })
      });

      if (!res.ok) {
        throw new Error("Unable to audit wires.");
      }
      const data = await res.json();
      setHardwareCheck(data);
    } catch (err: any) {
      console.error(err);
      setHwErrorMsg(err.message || "An auditing error occurred.");
    } finally {
      setIsHwChecking(false);
    }
  };

  // Trigger Code Checker
  const triggerCodeAudit = async () => {
    if (!userCode.trim()) return;
    setIsCodeChecking(true);
    setCodeErrorMsg(null);
    setCodeCheck(null);

    try {
      const res = await fetch("/api/iot/check-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: userCode,
          language: codeLanguage,
          espChip: solution?.espChip || "ESP32-S3 Core",
          connections: connections.map(c => ({
            from: `${c.fromComponent} ${c.fromPin}`,
            to: `${c.toComponent} ${c.toPin}`
          }))
        })
      });

      if (!res.ok) {
        throw new Error("Unable to analyze code.");
      }
      const data = await res.json();
      setCodeCheck(data);
    } catch (err: any) {
      console.error(err);
      setCodeErrorMsg(err.message || "An error occurred during code analysis.");
    } finally {
      setIsCodeChecking(false);
    }
  };

  // Sync code box with Gemini's audited optimized safe code
  const applyCodeCorrection = () => {
    if (codeCheck && codeCheck.optimizedCode) {
      setUserCode(codeCheck.optimizedCode);
      // Setup small notification popup or badge
      setCopiedCodeSuccess(true);
      setTimeout(() => setCopiedCodeSuccess(false), 3000);
    }
  };

  const getIssueSeverityStyles = (severity: string) => {
    switch (severity.toLowerCase()) {
      case "error":
        return {
          card: "bg-red-950/20 border-red-900 text-red-300",
          badge: "bg-red-900/50 text-red-200 border-red-800",
          icon: <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
        };
      case "warning":
        return {
          card: "bg-amber-950/20 border-amber-900 text-amber-300",
          badge: "bg-amber-900/50 text-amber-200 border-amber-800",
          icon: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
        };
      default:
        return {
          card: "bg-slate-900 border-slate-800 text-slate-300",
          badge: "bg-slate-800 text-slate-300 border-slate-700",
          icon: <Info className="w-4 h-4 text-cyan-400 shrink-0" />
        };
    }
  };

  return (
    <div className="w-full min-h-screen bg-slate-950 text-slate-200 flex flex-col font-sans select-none overflow-x-hidden">
      
      {/* 1. GEOMETRIC ARCHITECT HEADER */}
      <header className="h-16 border-b border-slate-800 bg-slate-900/50 px-6 flex items-center justify-between shadow-lg backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-3">
          {/* Cyan logo with a 45-degree nested dark shape (Geometric theme anchor) */}
          <div className="w-8 h-8 bg-cyan-500 rounded flex items-center justify-center shadow-[0_0_12px_rgba(6,182,212,0.3)]">
            <div className="w-4 h-4 bg-slate-900 rotate-45"></div>
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white uppercase flex items-center gap-2">
              IoT 架构规建工作室 <span className="text-cyan-400 font-mono text-xs px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">S-SERIES v3.5</span>
            </h1>
          </div>
        </div>
        
        {/* Monospace telemetry data details */}
        <div className="flex gap-6 items-center text-[10px] font-mono select-none">
          <div className="hidden sm:flex items-center gap-2 text-slate-450 border border-slate-800 bg-slate-950 px-2.5 py-1 rounded">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]"></span>
            系统就绪 ONLINE
          </div>
          <div className="flex items-center gap-2 text-cyan-400 border border-cyan-900/40 bg-cyan-950/20 px-2.5 py-1 rounded">
            <Cpu className="w-3 h-3 animate-spin duration-3000" />
            ESP32-S3 CORE
          </div>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 lg:p-8 space-y-8">
        
        {/* STEP 1: SOLUTION GENERATOR MODULE */}
        <section id="system-generation-step" className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 bg-cyan-500/10 border border-cyan-500/40 text-cyan-400 rounded-sm flex items-center justify-center font-bold text-xs">A</span>
              <h2 className="text-sm font-bold uppercase tracking-widest text-slate-300">板块 A：使用场景需求规划与起草</h2>
            </div>
            {solution && (
              <span className="text-xs text-slate-500 bg-slate-950 px-2.5 py-1 rounded border border-slate-900">
                当前活动方案：<strong className="text-indigo-400">{solution.title}</strong>
              </span>
            )}
          </div>
          <SolutionGenerator onSolutionGenerated={handleSolutionGenerated} currentSolution={solution} />
        </section>

        {/* INTERACTIVE WORKSPACE FOR CIRCUIT AND DEPLOYED CODE */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* STEP 2: HARDWARE LINK AUDITOR */}
          <section id="hardware-wire-auditor" className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 bg-cyan-500/10 border border-cyan-500/40 text-cyan-400 rounded-sm flex items-center justify-center font-bold text-xs">B</span>
                <h2 className="text-sm font-bold uppercase tracking-widest text-slate-300">板块 B：硬件链路安全审计</h2>
              </div>
              {solution && (
                <button 
                  type="button"
                  id="btn-revert-wiring"
                  onClick={handleResetWires}
                  className="text-[10px] font-mono text-cyan-400 hover:text-cyan-300 bg-slate-950 py-1 px-2.5 rounded border border-slate-800 hover:border-cyan-800 transition cursor-pointer"
                >
                  重载方案预设引脚
                </button>
              )}
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 relative overflow-hidden backdrop-blur-sm space-y-6">
              
              {/* Radial dot background to look like schematic design canvas */}
              <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px] opacity-40 pointer-events-none"></div>

              <div className="relative space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-450 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-cyan-400" />
                    交互式引脚接线矩阵
                  </h3>
                  <p className="text-xs text-slate-450 leading-relaxed mt-1">
                    以下是实时的连接表。可在下方手动增减外设与微控制器各引脚之间的接线关系，随后运行硬件审计，以此避开由于高压引脚配置错误或电平混淆导致损坏设备的隐患。
                  </p>
                </div>

                {/* Wire list compiler table */}
                <div className="border border-slate-800 rounded-xl bg-slate-950/60 overflow-hidden">
                  <div className="max-h-[220px] overflow-y-auto custom-scrollbar">
                    {connections.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-600 font-mono">
                        当前尚未添加任何引脚连接链路。请在上方 A 区起草一个应用方案或在下方手动填加！
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-950/80 border-b border-slate-900 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                            <th className="py-2 px-3">外设源引脚</th>
                            <th className="py-2 px-3">连接至 MCU 目标引脚</th>
                            <th className="py-2 px-3">接口/电平说明</th>
                            <th className="py-2 px-3 text-center">操作</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-900/60 font-mono">
                          {connections.map((wire) => (
                            <tr key={wire.id} className="hover:bg-slate-900/40 text-slate-300">
                              <td className="py-2 px-3">
                                <span className="text-slate-400">{wire.fromComponent}</span>
                                <span className="text-cyan-450 ml-1.5 px-1 py-0.5 bg-slate-900 border border-slate-805 text-[10px] rounded">{wire.fromPin}</span>
                              </td>
                              <td className="py-2 px-3">
                                <span className="text-slate-400">{wire.toComponent}</span>
                                <span className="text-indigo-400 ml-1.5 px-1 py-0.5 bg-slate-900 border border-slate-805 text-[10px] rounded">{wire.toPin}</span>
                              </td>
                              <td className="py-2 px-3 text-slate-500 truncate max-w-[120px]" title={wire.notes}>
                                {wire.notes || "-"}
                              </td>
                              <td className="py-2 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWire(wire.id)}
                                  className="text-red-500 hover:text-red-400 hover:bg-red-950/30 p-1 rounded transition cursor-pointer"
                                  title="Delete link line"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                {/* Micro wire addition form */}
                <form onSubmit={handleAddWire} className="bg-slate-950/50 p-4 border border-slate-800 rounded-xl space-y-3 relative">
                  <div className="text-[10px] uppercase font-mono tracking-wider font-bold text-slate-400">手动添加接线</div>
                  
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-1">起始端组件设备</label>
                      <select
                        value={newFromComp}
                        onChange={(e) => setNewFromComp(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-300 outline-none focus:border-cyan-500 text-xs"
                      >
                        {componentsList.map((comp, idx) => (
                          <option key={idx} value={comp}>{comp}</option>
                        ))}
                        <option value="New Sensor/LED">其他外设模组</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-500 mb-1">源引脚名称 (VCC/GND/DATA...)</label>
                      <input
                        type="text"
                        value={newFromPin}
                        onChange={(e) => setNewFromPin(e.target.value)}
                        placeholder="VCC, GND, DATA"
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.1 text-slate-355 outline-none focus:border-cyan-500 uppercase text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-1">接入端核心板/组件</label>
                      <select
                        value={newToComp}
                        onChange={(e) => setNewToComp(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-300 outline-none focus:border-cyan-500 text-xs"
                      >
                        <option value="ESP32-S3">ESP32-S3 核心板</option>
                        <option value="ESP32-S2">ESP32-S2 核心板</option>
                        {componentsList.filter(c => c !== "ESP32-S3").map((comp, idx) => (
                          <option key={idx} value={comp}>{comp}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-500 mb-1">接入目标引脚 (GPxx, 3V3, GND...)</label>
                      <input
                        type="text"
                        value={newToPin}
                        onChange={(e) => setNewToPin(e.target.value)}
                        placeholder="GPIO4, GND, 3V3"
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.1 text-slate-355 outline-none focus:border-cyan-500 uppercase text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newWireNote}
                      onChange={(e) => setNewWireNote(e.target.value)}
                      placeholder="选填：为此接线添加说明注释（例如：单总线数据脚拉高）"
                      className="flex-1 bg-slate-900 border border-slate-800 rounded px-3 py-1.5 text-slate-300 text-xs outline-none focus:border-cyan-500"
                    />
                    <button
                      type="submit"
                      id="btn-add-wire"
                      disabled={!newFromPin.trim() || !newToPin.trim()}
                      className="px-4 py-1.5 bg-slate-900 hover:bg-indigo-950 text-cyan-405 border border-slate-800 hover:border-cyan-500/50 rounded flex items-center gap-1 text-xs cursor-pointer font-bold uppercase tracking-wider text-slate-200 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      添加引线
                    </button>
                  </div>
                </form>

                {/* Audit trigger scan */}
                <div className="pt-4 border-t border-slate-850 flex items-center justify-between gap-4">
                  <div className="text-[10px] font-mono text-slate-500">
                    逻辑暂存区连线评估缓存: {connections.length} 条
                  </div>
                  <button
                    type="button"
                    id="btn-trigger-hardware-audit"
                    disabled={isHwChecking || connections.length === 0}
                    onClick={triggerHardwareAudit}
                    className="py-3 px-5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-slate-950 font-bold rounded uppercase tracking-widest text-xs transition-all duration-200 cursor-pointer shadow-md flex items-center gap-1.5 shrink-0"
                  >
                    {isHwChecking ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-slate-950" />
                    )}
                    {isHwChecking ? "评估审计中..." : "电路接口安全性校准"}
                  </button>
                </div>

                {/* Hardware issues response panel */}
                {hardwareCheck && (
                  <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-900 pb-2">
                      <div className="text-xs font-bold tracking-wide uppercase flex items-center gap-1">
                        <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                        电气与接线规范诊断报告
                      </div>
                      <span className={`px-2 py-0.5 border text-[10px] font-mono rounded inline-flex items-center gap-1.5 font-bold uppercase ${
                        hardwareCheck.isSafe 
                          ? "bg-emerald-950 border-emerald-900 text-emerald-400" 
                          : "bg-red-950 border-red-900 text-red-400"
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${hardwareCheck.isSafe ? "bg-emerald-400 animate-pulse" : "bg-red-500"}`}></span>
                        {hardwareCheck.isSafe ? "校验 PASS" : "安全预警 FLAGGED"}
                      </span>
                    </div>

                    <p className="text-xs text-slate-400 italic">
                      {hardwareCheck.summary}
                    </p>

                    <div className="space-y-2 max-h-[160px] overflow-y-auto custom-scrollbar">
                      {hardwareCheck.issues.length === 0 ? (
                        <div className="p-3 bg-emerald-950/20 border border-emerald-900/40 text-emerald-400 rounded-lg text-xs flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4" />
                          绝妙的布线结构！未检测到任何管脚电平越级越压或有源短路的故障。
                        </div>
                      ) : (
                        hardwareCheck.issues.map((issue, idx) => {
                          const style = getIssueSeverityStyles(issue.type);
                          return (
                            <div key={idx} className={`p-3 border rounded-lg text-xs ${style.card} space-y-1`}>
                              <div className="flex justify-between items-center">
                                <span className="flex items-center gap-1.5 font-semibold">
                                  {style.icon}
                                  {issue.component ? `目标组件: ${issue.component}` : "全局综合外设"}
                                </span>
                                <span className={`px-1.5 py-0.5 border text-[9px] uppercase font-mono rounded ${style.badge}`}>
                                  {issue.type}
                                </span>
                              </div>
                              <p className="leading-relaxed text-slate-305">{issue.message}</p>
                              <div className="text-[10px] text-slate-400 mt-1 font-mono pt-1 border-t border-slate-900 flex items-start gap-1">
                                <span className="text-cyan-400 font-bold shrink-0">👉 优化说明:</span>
                                <span>{issue.recommendation}</span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {hwErrorMsg && (
                  <div className="p-3 bg-red-950/20 border border-red-900 text-red-400 rounded-xl text-xs">
                    {hwErrorMsg}
                  </div>
                )}

              </div>
            </div>
          </section>

          {/* STEP 3: FIRMWARE AUDITOR & DEPLOYER */}
          <section id="firmware-auditor-deployer" className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 bg-cyan-500/10 border border-cyan-500/40 text-cyan-400 rounded-sm flex items-center justify-center font-bold text-xs">C</span>
                <h2 className="text-sm font-bold uppercase tracking-widest text-slate-300">板块 C：固件编程工作室与智能纠析</h2>
              </div>
              <span className="text-xs text-slate-550 font-mono">
                {codeLanguage === "cpp" ? "Arduino Core (C++)" : "MicroPython"}
              </span>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm space-y-6">
              
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-450 flex items-center gap-1.5">
                      <FileCode className="w-3.5 h-3.5 text-cyan-400" />
                      交互式在线代码编辑器
                    </h3>
                    <p className="text-xs text-slate-450 mt-1">
                      可直接编辑和修改。审查 GPIO 声明是否与接线呼应、对非阻塞安全延时、WiFi 看门狗断连处理进行校验。
                    </p>
                  </div>
                  
                  {userCode && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        id="btn-language-cpp"
                        onClick={() => setCodeLanguage("cpp")}
                        className={`px-2 py-1 text-[10px] font-mono rounded ${codeLanguage === "cpp" ? "bg-indigo-600 text-white" : "bg-slate-950 text-slate-400"}`}
                      >
                        C++
                      </button>
                      <button
                        type="button"
                        id="btn-language-py"
                        onClick={() => setCodeLanguage("micropython")}
                        className={`px-2 py-1 text-[10px] font-mono rounded ${codeLanguage === "micropython" ? "bg-indigo-600 text-white" : "bg-slate-950 text-slate-400"}`}
                      >
                        MicroPython
                      </button>
                    </div>
                  )}
                </div>

                {/* Editor textarea and line inputs */}
                <div className="relative rounded-xl border border-slate-800 bg-slate-950 overflow-hidden font-mono text-xs shadow-inner">
                  <div className="bg-slate-900 px-4 py-2 border-b border-slate-850 flex justify-between items-center text-[10px] text-slate-500 uppercase tracking-widest">
                    <span>{codeLanguage === "cpp" ? "main.cpp (Arduino)" : "main.py (MicroPython)"}</span>
                    <span className="text-[9px] bg-slate-950 text-slate-500 px-1.5 py-0.5 rounded">可自由编辑编辑</span>
                  </div>
                  
                  <textarea
                    id="code-editor-textarea"
                    value={userCode}
                    onChange={(e) => setUserCode(e.target.value)}
                    placeholder="// 在 A 步中点击生成，或在此处直接粘贴/编写您的 ESP32 微控制器智能固件代码..."
                    rows={12}
                    className="w-full text-[11px] font-mono bg-slate-950 text-emerald-400 leading-relaxed p-4 focus:outline-none focus:ring-0 resize-none overflow-y-auto custom-scrollbar"
                  />
                </div>

                {/* Action buttons */}
                <div className="flex items-center justify-between gap-4 pt-2">
                  <div className="text-[10px] font-mono text-slate-500">
                    源码文件总字符数: {userCode.length} 字
                  </div>
                  <button
                    type="button"
                    id="btn-trigger-code-audit"
                    disabled={isCodeChecking || !userCode.trim()}
                    onClick={triggerCodeAudit}
                    className="py-3 px-5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-slate-950 font-bold rounded uppercase tracking-widest text-xs transition-all duration-200 cursor-pointer shadow-md flex items-center gap-1.5"
                  >
                    {isCodeChecking ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Code2 className="w-4 h-4 text-slate-950" />
                    )}
                    {isCodeChecking ? "固件合规检查中..." : "代码规范与语法安全性检查"}
                  </button>
                </div>

                {/* Code audit results log block */}
                {codeCheck && (
                  <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-900 pb-2">
                      <div className="text-xs font-bold tracking-wide uppercase flex items-center gap-1">
                        <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                        固件语法及电气配置静态审计
                      </div>
                      <span className={`px-2 py-0.5 border text-[10px] font-mono rounded inline-flex items-center gap-1.5 font-bold uppercase ${
                        codeCheck.isValid 
                          ? "bg-emerald-950 border-emerald-900 text-emerald-400" 
                          : "bg-red-950 border-red-900 text-red-400"
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${codeCheck.isValid ? "bg-emerald-400 animate-pulse" : "bg-red-500"}`}></span>
                        {codeCheck.isValid ? "语法校验 PASS" : "发现逻辑缺陷 WARNING"}
                      </span>
                    </div>

                    <p className="text-xs text-slate-400 italic">
                      {codeCheck.explanation}
                    </p>

                    {/* Inline issues */}
                    <div className="space-y-2 max-h-[140px] overflow-y-auto custom-scrollbar">
                      {codeCheck.issues.length === 0 ? (
                        <div className="p-3 bg-emerald-950/20 border border-emerald-900/40 text-emerald-400 rounded-lg text-xs flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4" />
                          零阻碍警告！该固件可以直接编译执行，引脚序号也与 B 部中暂存的物理连线完全咬合。
                        </div>
                      ) : (
                        codeCheck.issues.map((issue, idx) => {
                          const style = getIssueSeverityStyles(issue.severity);
                          return (
                            <div key={idx} className={`p-3 border rounded-lg text-xs ${style.card} space-y-1`}>
                              <div className="flex justify-between items-center">
                                <span className="flex items-center gap-1.5 font-semibold">
                                  {style.icon}
                                  {issue.line ? `关联代码行段: ${issue.line}` : "嵌入式通用逻辑"}
                                </span>
                                <span className={`px-1.5 py-0.5 border text-[9px] uppercase font-mono rounded ${style.badge}`}>
                                  {issue.severity}
                                </span>
                              </div>
                              <p className="leading-relaxed text-slate-305">{issue.message}</p>
                              {issue.fix && (
                                <div className="text-[10px] text-slate-450 mt-1 font-mono pt-1 border-t border-slate-900 flex items-start gap-1">
                                  <span className="text-emerald-400 font-bold shrink-0">💡 优化修复建议:</span>
                                  <span>{issue.fix}</span>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Auto-fix power injector */}
                    {codeCheck.optimizedCode && (
                      <div className="pt-3 border-t border-slate-900 flex justify-between items-center">
                        <span className="text-[10px] text-slate-500 uppercase font-mono flex items-center gap-1">
                          <Lightbulb className="w-3.5 h-3.5 text-yellow-500" />
                          AI 智能重构后的完备源码已就绪
                        </span>
                        <button
                          type="button"
                          id="btn-apply-correction"
                          onClick={applyCodeCorrection}
                          className="px-3 py-1.5 bg-indigo-950 hover:bg-indigo-900 border border-indigo-800 text-indigo-300 rounded font-bold uppercase text-[10px] flex items-center gap-1 transition cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          一键应用代码修复替换
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {copiedCodeSuccess && (
                  <div className="p-2.5 bg-emerald-950/40 border border-emerald-900 text-emerald-450 rounded-xl text-xs font-medium">
                    ⚡ 优化的固件逻辑及引脚呼应代码已一键载入至编辑器主体，可直接运行仿真或点击“复制固件源码”。
                  </div>
                )}

                {codeErrorMsg && (
                  <div className="p-3 bg-red-950/20 border border-red-900 text-red-400 rounded-xl text-xs">
                    {codeErrorMsg}
                  </div>
                )}

              </div>

            </div>
          </section>

        </div>

      </main>

      {/* FOOTER */}
      <footer className="h-8 bg-cyan-600 flex items-center px-6 justify-between text-[10px] text-slate-950 font-bold uppercase tracking-widest mt-12 self-stretch">
        <span>系统运行状态: 最佳 (Optimal)</span>
        <span className="hidden sm:inline">内核微处理器架构: Xtensa Dual-Core 32-bit LX7</span>
        <span>仿真就绪：欢迎点击 Wokwi 选项卡进行零代码线上仿真</span>
      </footer>

    </div>
  );
}
