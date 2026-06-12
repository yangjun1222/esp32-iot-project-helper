/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ComponentItem {
  name: string;
  purpose: string;
  voltageRange: string;
  interface: string;
  notes: string;
}

export interface ConnectionLink {
  from: string;
  to: string;
  description: string;
  voltage: string;
  pinType: 'power' | 'ground' | 'digital' | 'analog' | 'i2c' | 'spi' | 'uart' | 'other';
}

export interface ExampleCode {
  language: 'cpp' | 'micropython';
  title: string;
  content: string;
  explanation: string;
}

export interface IoTProjectSolution {
  title: string;
  scenarioDescription: string;
  problemSolved: string;
  espChip: string;
  summary: string;
  components: ComponentItem[];
  connections: ConnectionLink[];
  code: ExampleCode;
  diagramJson: string;
  wokwiInstructions: string[];
}

export interface UserConnection {
  id: string;
  fromComponent: string; // e.g. "ESP32-S3", "DHT22", "OLED"
  fromPin: string;       // e.g. "GPIO4", "3V3", "GND"
  toComponent: string;
  toPin: string;
  notes?: string;
}

export interface ConnectionIssue {
  type: 'error' | 'warning' | 'info';
  message: string;
  component?: string;
  recommendation: string;
}

export interface HardwareCheckResult {
  isSafe: boolean;
  summary: string;
  issues: ConnectionIssue[];
  voltageMap: Record<string, string>; // Maps pin combinations to their voltage logic status
}

export interface CodeIssue {
  severity: 'error' | 'warning' | 'info';
  line?: string;
  message: string;
  fix?: string;
}

export interface CodeCheckResult {
  isValid: boolean;
  issues: CodeIssue[];
  explanation: string;
  optimizedCode: string;
}
