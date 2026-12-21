// Narrow host contract for LLMWikiSettingTab and settings sections (#1133).
// Decouples the settings UI from the concrete LLMWikiPlugin class in main.ts,
// breaking the type-only dependency cycle around main.ts.

import type { Plugin } from 'obsidian';
import type { LLMClient, LLMWikiSettings } from '../types';
import type { WikiEngine } from '../wiki/wiki-engine';
import type { SchemaManager } from '../schema/schema-manager';
import type { CodexAuthManager, DeviceLoginPrompt } from '../llm-sdk/openai-codex/auth-manager';
import type { BedrockAuthManager } from '../llm-sdk/bedrock-sso/credential-manager';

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
