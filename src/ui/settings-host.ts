// Narrow host contracts for LLMWikiSettingTab and settings sections (#1133).
// Decouples the settings UI from the concrete LLMWikiPlugin class in main.ts
// and breaks the 12-file type-only cycle between settings.ts and settings-sections/*.

import type { App, Plugin } from 'obsidian';
import type { LLMClient, LLMWikiSettings } from '../types';
import type { TEXTS } from '../texts';
import type { WikiEngine } from '../wiki/wiki-engine';
import type { SchemaManager } from '../schema/schema-manager';
import type { CodexAuthManager, DeviceLoginPrompt } from '../llm-sdk/openai-codex/auth-manager';
import type { BedrockAuthManager } from '../llm-sdk/bedrock-sso/credential-manager';
import type { ModelFieldKey } from './settings-per-task-helpers';
import type { CodexDevicePrompt } from './openai-codex-auth-controls';
import type { BedrockDevicePrompt } from './bedrock-auth-controls';

export interface SettingsPluginHost extends Plugin {
  settings: LLMWikiSettings;
  llmClient: LLMClient | null;
  wikiEngine: WikiEngine;
  schemaManager: SchemaManager;
  codexAuthManager: CodexAuthManager | null;
  bedrockAuthManager: BedrockAuthManager | null;
  readonly ribbonEntries: Array<{ icon: string; title: string }>;
  saveSettings(): Promise<void>;
  initializeLLMClient(): void;
  testLLMConnection(pendingApiKey?: string): Promise<{ success: boolean; message: string }>;
  openExternal(url: string): void;
  loginOpenAICodexBrowser(): Promise<void>;
  beginOpenAICodexDeviceLogin(): Promise<DeviceLoginPrompt>;
  refreshOpenAICodexModels(force?: boolean): Promise<string[]>;
  signOutOpenAICodex(): Promise<void>;
}

export interface SettingsTabHost {
  app: App;
  plugin: SettingsPluginHost;
  tempSettings: LLMWikiSettings;
  codexAuthBusy: boolean;
  codexDevicePrompt: CodexDevicePrompt | null;
  bedrockAuthBusy: boolean;
  bedrockDevicePrompt: BedrockDevicePrompt | null;
  bedrockIamKeyBuffer: string;
  bedrockIamSecretBuffer: string;
  bedrockIamSessionTokenBuffer: string;
  mineruApiTokenBuffer: string | null;
  commitTempSettings(): boolean;
  flushBedrockIamKeys(): boolean;
  getText(key: keyof typeof TEXTS.en): string;
  getTextDynamic(key: string): string;
  renderModelField(
    containerEl: HTMLElement,
    field: ModelFieldKey,
    options: {
      name: string;
      desc: string;
      dropdownSentinel: string;
      dropdownSentinelLabel: string;
      allowCustom?: boolean;
    },
  ): void;
  syncCodexModelsFromPlugin(): void;
  syncModelsFromPlugin(): void;
  queueStaleCodexModelRefresh(): void;
  refreshOpenAICodexModels(force: boolean, showSuccess: boolean): Promise<void>;
  loginOpenAICodexBrowser(): Promise<void>;
  loginOpenAICodexDevice(): Promise<void>;
  copyOpenAICodexDeviceCode(): Promise<void>;
  signOutOpenAICodex(): Promise<void>;
  loginBedrockSso(): Promise<void>;
  copyBedrockUserCode(): Promise<void>;
  signOutBedrock(): Promise<void>;
  setFieldValue(field: ModelFieldKey, value: string): void;
  cascadeUnifiedModelChange(): void;
  prefillPerTaskFromUnified(): void;
  markLLMConfigStale(): void;
  registerStatusRefresh(refresh: () => void): void;
  isWikiInitialized(): boolean;
  display(): void;
  openUsageGuide(): void;
}
