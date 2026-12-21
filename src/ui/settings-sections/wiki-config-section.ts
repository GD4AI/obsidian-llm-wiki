/**
 * v1.25.1 Phase C-PR2: Wiki Configuration section renderer.
 *
 * Extracted from `LLMWikiSettingTab.display()`. Renders the Wiki
 * Configuration block:
 *
 *   - "Wiki Configuration" H2 heading
 *   - Wiki Folder text input
 *   - Extraction Granularity dropdown + custom entity/concept limits
 *   - Tag Vocabulary mode + custom entity/concept chip inputs
 *   - Max Conversation History dropdown
 *   - Schema Management buttons (View + Regenerate)
 *   - Ingestion History button (Issue #122)
 *
 * v1.26.0 (#382 item 2): the Write PDF Markdown to Vault toggle, the
 * Slug Case dropdown, AND the Max Conversation History dropdown moved
 * OUT to the bottom "Advanced settings" panel — they are power-user
 * choices that clutter the daily configuration surface.
 *
 * Why extracted:
 *   - 280 LOC of wiki-configuration side effects. Splitting makes the
 *     storage / granularity / tagging / schema concerns navigable.
 *
 * v1.25.1 Phase C-PR2 simplify pass: visibility toggling uses the shared
 * setSettingsVisible helper. The numeric-clamp inputs (customEntityLimit,
 * customConceptLimit) keep their inline form because their
 * clamp-notice-on-overflow pattern differs from auto-maintain's
 * debounceMs (different Notice placement, different placeholder text);
 * promoting them would force the helper to grow an onSetting callback
 * that defeats the purpose of extraction.
 */

import { Setting, Notice, TFile, BaseComponent } from 'obsidian';
import type { SettingsTabHost } from '../settings-host';
import { VALID_ENTITY_TAGS, VALID_CONCEPT_TAGS } from '../../types';
import { NOTICE_NORMAL, NOTICE_ERROR, NOTICE_SHORT, MINERU_API_TOKEN_SECRET_ID } from '../../constants';
import { HistoryModal } from '../history-modal';
import { TagChipInputComponent } from '../tag-chip-input';
import { addSecretVisibilityToggle, setSettingsVisible } from '../settings-helpers';
import { renderGranularitySection } from './granularity-section';

export function renderWikiConfigSection(tab: SettingsTabHost, containerEl: HTMLElement): void {
  const { tempSettings } = tab;

  // Wiki Configuration heading
  new Setting(containerEl).setName(tab.getText('wikiSection')).setHeading();

  // Wiki Folder
  new Setting(containerEl)
    .setName(tab.getText('wikiFolderName'))
    .setDesc(tab.getText('wikiFolderDesc'))
    .addText(text => text
      .setPlaceholder(tab.getText('wikiFolderPlaceholder'))
      .setValue(tempSettings.wikiFolder)
      .onChange((value) => { tempSettings.wikiFolder = value; }));

  let mineruTokenSetting: Setting | null = null;
  new Setting(containerEl)
    .setName(tab.getText('markdownConversionBackendName'))
    .setDesc(tab.getText('markdownConversionBackendDesc'))
    .addDropdown(dropdown => dropdown
      .addOption('native', tab.getText('markdownConversionBackendNative'))
      .addOption('mineru', tab.getText('markdownConversionBackendMineru'))
      .setValue(tempSettings.markdownConversionBackend ?? 'native')
      .onChange(value => {
        tempSettings.markdownConversionBackend = value as 'native' | 'mineru';
        if (value !== 'mineru') {
          tab.mineruApiTokenBuffer = null;
        }
        setSettingsVisible([mineruTokenSetting], value === 'mineru');
      }));

  mineruTokenSetting = new Setting(containerEl)
    .setName(tab.getText('mineruApiTokenName'))
    .setDesc(tab.getText('mineruApiTokenDesc'));
  mineruTokenSetting.addText(text => {
      const initial = tab.mineruApiTokenBuffer ?? (tab.app.secretStorage.getSecret(MINERU_API_TOKEN_SECRET_ID) ?? '');
      text
        .setPlaceholder(tab.getText('mineruApiTokenPlaceholder'))
        .setValue(initial)
        .onChange(value => { tab.mineruApiTokenBuffer = value; });
      text.inputEl.type = 'password';
      addSecretVisibilityToggle(mineruTokenSetting, text.inputEl, {
        show: tab.getText('showSecretLabel'),
        hide: tab.getText('hideSecretLabel'),
      });
    });
  setSettingsVisible([mineruTokenSetting], tempSettings.markdownConversionBackend === 'mineru');
  // Granularity group, including the scope selector (#168).
  renderGranularitySection(tab, containerEl);

  // Tag Vocabulary
  let customEntityTagsSetting: Setting | null;
  let customConceptTagsSetting: Setting | null;

  const customEntities = (tempSettings.customEntityTags ?? '').trim();
  const customConcepts = (tempSettings.customConceptTags ?? '').trim();
  const hasCustomInput = customEntities.length > 0 || customConcepts.length > 0;
  const effectiveEntityTags = customEntities.length > 0
    ? customEntities.split(',').map(t => t.trim()).filter(Boolean)
    : VALID_ENTITY_TAGS;
  const effectiveConceptTags = customConcepts.length > 0
    ? customConcepts.split(',').map(t => t.trim()).filter(Boolean)
    : VALID_CONCEPT_TAGS;
  const effectiveListDesc = hasCustomInput
    ? `${effectiveEntityTags.join(', ')} (entities) / ${effectiveConceptTags.join(', ')} (concepts)${tempSettings.tagVocabularyMode === 'default' ? ' - custom values shown above (toggle to Custom to activate)' : ''}`
    : `${VALID_ENTITY_TAGS.join(', ')} (entities) / ${VALID_CONCEPT_TAGS.join(', ')} (concepts)`;
  const leadDesc = tab.getText('tagVocabularyInlineDesc');
  // v1.25.10 PATCH Issue #368: the custom vocabulary is a SCHEMA INJECTION
  // HINT for the LLM, not a write-time gate. Surface that explicitly in the
  // settings panel so users do not assume out-of-vocabulary types are
  // rejected — they are surfaced by the Lint diagnostic instead.
  const enforcementHint = `\n${tab.getText('tagVocabularyNotEnforcedHint')}`;
  const modeDesc = tempSettings.tagVocabularyMode === 'custom'
    ? `${leadDesc}\n${tab.getText('tagVocabularyModeDescCustom')}${enforcementHint}`
    : `${leadDesc}\n${tab.getText('tagVocabularyModeDescDefault').replace('{}', effectiveListDesc)}${enforcementHint}`;

  new Setting(containerEl)
    .setName(tab.getText('tagVocabularyModeName'))
    .setDesc(modeDesc)
    .addDropdown(dropdown => {
      dropdown
        .addOption('default', tab.getText('tagVocabularyModeDefault'))
        .addOption('custom', tab.getText('tagVocabularyModeCustom'))
        .setValue(tempSettings.tagVocabularyMode || 'default')
        .onChange((value: string) => {
          tempSettings.tagVocabularyMode = value as 'default' | 'custom';
          tab.display();
        });
    });

  customEntityTagsSetting = new Setting(containerEl)
    .setName(tab.getText('customEntityTagsName'))
    .setDesc(tab.getText('customEntityTagsDesc'))
    .addComponent(el => new TagChipInputComponent({
      controlEl: el,
      initialTags: tempSettings.customEntityTags || '',
      placeholder: tab.getText('customEntityTagsPlaceholder'),
      ariaLabel: tab.getText('customEntityTagsName'),
      duplicateHint: tab.getText('chipDuplicateHint'),
      defaultTags: VALID_ENTITY_TAGS,
      onChange: (csv) => { tempSettings.customEntityTags = csv; },
    }) as unknown as BaseComponent);

  customConceptTagsSetting = new Setting(containerEl)
    .setName(tab.getText('customConceptTagsName'))
    .setDesc(tab.getText('customConceptTagsDesc'))
    .addComponent(el => new TagChipInputComponent({
      controlEl: el,
      initialTags: tempSettings.customConceptTags || '',
      placeholder: tab.getText('customConceptTagsPlaceholder'),
      ariaLabel: tab.getText('customConceptTagsName'),
      duplicateHint: tab.getText('chipDuplicateHint'),
      defaultTags: VALID_CONCEPT_TAGS,
      onChange: (csv) => { tempSettings.customConceptTags = csv; },
    }) as unknown as BaseComponent);

  setSettingsVisible([customEntityTagsSetting, customConceptTagsSetting], tempSettings.tagVocabularyMode === 'custom');

  // Max Conversation History — moved to Advanced settings panel in v1.26.0
  // (see renderAdvancedSettingsSection).

  // Schema Management
  new Setting(containerEl)
    .setName(tab.getText('schemaSection'))
    .setDesc(tab.getText('enableSchemaDesc'))
    .addButton(button => button
      .setButtonText(tab.getText('viewSchemaButton'))
      .onClick(() => {
        const schemaPath = `${tempSettings.wikiFolder}/schema/config.md`;
        const file = tab.app.vault.getAbstractFileByPath(schemaPath);
        if (file instanceof TFile) void tab.app.workspace.getLeaf().openFile(file);
        else new Notice(tab.getText('schemaNotFoundNotice'), NOTICE_NORMAL);
      }))
    .addButton(button => button
      .setButtonText(tab.getText('regenerateSchemaButton'))
      .onClick(async () => {
        try {
          if (!tab.isWikiInitialized()) {
            await tab.plugin.wikiEngine.ensureWikiStructure();
          }
          await tab.plugin.wikiEngine.regenerateDefaultSchema();
          new Notice(tab.getText('schemaRegeneratedNotice'), NOTICE_SHORT);
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          new Notice(`${tab.getText('schemaRegenerateFailed') || 'Schema generation failed'}: ${msg}`, NOTICE_ERROR);
        }
      }));

  // Ingestion History (#122)
  new Setting(containerEl)
    .setName(tab.getText('historyButton'))
    .setDesc(tab.getText('historyButtonDesc'))
    .addButton(button => button
      .setButtonText(tab.getText('historyButtonOpen'))
      .onClick(() => {
        new HistoryModal(tab.app, {
          language: tempSettings.language,
          wikiFolder: tempSettings.wikiFolder || 'wiki',
        }).open();
      }));
}
