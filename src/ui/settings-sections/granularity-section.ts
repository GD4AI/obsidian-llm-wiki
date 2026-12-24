// granularity-section.ts — the granularity group (#168).
//
// Extracted from `wiki-config-section` for two reasons. The scope selector made
// the group too big for one renderer at the file's line budget, and the group is
// the only part of that panel whose shape depends on another control in it: the
// rows below the selector are not a fixed list. A caller-side test can then drive
// the two shapes without building the whole configuration panel.

import { Setting, Notice } from 'obsidian';
import type { SettingsTabHost } from '../settings-host';
import type { ExtractionGranularity } from '../../constants';
import type { GranularityScope } from '../../types/settings';
import { NOTICE_SHORT, CUSTOM_LIMIT_MAX, CUSTOM_LIMIT_MIN } from '../../constants';
import { setSettingsVisible } from '../settings-helpers';

export function renderGranularitySection(
  tab: SettingsTabHost,
  containerEl: HTMLElement,
): void {
  const { tempSettings } = tab;
  let customEntitySetting: Setting | null = null;
  let customConceptSetting: Setting | null = null;

  // #168: the scope row sits above the dropdowns it governs. A reader picks the
  // shape first, then the value. Switching scope rebuilds the panel through
  // `display()` rather than hand-toggling rows: `display()` is the one renderer,
  // and two rows toggled by hand are two rows that can disagree.
  const scope = tempSettings.granularityScope ?? 'uniform';

  new Setting(containerEl)
    .setName(tab.getText('granularityScopeName'))
    .setDesc(tab.getText('granularityScopeDesc'))
    .addDropdown(dropdown => {
      dropdown.addOption('uniform', tab.getText('granularityScopeUniform'));
      dropdown.addOption('per-mode', tab.getText('granularityScopePerMode'));
      dropdown.setValue(scope);
      dropdown.onChange((value: string) => {
        tempSettings.granularityScope = value as GranularityScope;
        tab.display();
      });
    });

  const GRANULARITY_VALUES: ExtractionGranularity[] = ['fine', 'standard', 'coarse', 'minimal', 'custom'];
  const GRANULARITY_LABEL_KEYS = {
    fine: 'extractionGranularityFine',
    standard: 'extractionGranularityStandard',
    coarse: 'extractionGranularityCoarse',
    minimal: 'extractionGranularityMinimal',
    custom: 'extractionGranularityCustom',
  } as const;

  // One row under `uniform`, two under `per-mode`. Both read their value from the
  // field that the matching ingest path will read (#168), so the panel cannot
  // show a value that no run uses.
  const granularityRows = scope === 'per-mode' ? (['single', 'batch'] as const) : (['uniform'] as const);
  const isCustomActive = (): boolean => granularityRows.some(r => {
    const value = r === 'uniform'
      ? tempSettings.extractionGranularity
      : r === 'single' ? tempSettings.singleFileGranularity : tempSettings.batchGranularity;
    return value === 'custom';
  });
  for (const row of granularityRows) {
    const current = row === 'uniform'
      ? tempSettings.extractionGranularity ?? 'standard'
      : (row === 'single' ? tempSettings.singleFileGranularity : tempSettings.batchGranularity) ?? 'standard';
    new Setting(containerEl)
      .setName(tab.getText(
        row === 'uniform' ? 'extractionGranularityName'
          : row === 'single' ? 'granularitySingleName'
            : 'granularityBatchName',
      ))
      .setDesc(tab.getText('extractionGranularityDesc'))
      .addDropdown(dropdown => {
        for (const value of GRANULARITY_VALUES) {
          dropdown.addOption(value, tab.getText(GRANULARITY_LABEL_KEYS[value]));
        }
        dropdown.setValue(current);
        dropdown.onChange((value: string) => {
          const next = value as ExtractionGranularity;
          if (row === 'uniform') tempSettings.extractionGranularity = next;
          else if (row === 'single') tempSettings.singleFileGranularity = next;
          else tempSettings.batchGranularity = next;
          setSettingsVisible([customEntitySetting, customConceptSetting], isCustomActive());
        });
      });
  }

  // The custom limits are shared by both modes: one pair, shown when any
  // active granularity row is `custom`. Two pairs would double the settings for
  // a number almost nobody changes twice.
  const customActive = isCustomActive();

  // Custom entity limit (shown only when granularity=custom).
  // Inline clamp logic kept (not extracted to renderClampedNumberInput)
  // because the placeholder and clamping UX here differ from
  // auto-maintain's debounceMs — the helper would need an onSetting
  // callback that obscures the per-site config.
  customEntitySetting = new Setting(containerEl)
    .setName(tab.getText('customEntityLimitName'))
    .setDesc(tab.getText('customEntityLimitDesc'))
    .addText(text => {
      text
        .setPlaceholder('5')
        .setValue(String(tempSettings.customEntityLimit ?? 5))
        .onChange((value) => {
          const parsed = parseInt(value);
          if (parsed > CUSTOM_LIMIT_MAX) {
            tempSettings.customEntityLimit = CUSTOM_LIMIT_MAX;
            text.setValue(String(CUSTOM_LIMIT_MAX));
            new Notice(tab.getText('numberRangeClamped').replace('{}', String(CUSTOM_LIMIT_MAX)), NOTICE_SHORT);
          } else if (parsed < CUSTOM_LIMIT_MIN) {
            tempSettings.customEntityLimit = CUSTOM_LIMIT_MIN;
            text.setValue(String(CUSTOM_LIMIT_MIN));
            new Notice(tab.getText('numberRangeClamped').replace('{}', String(CUSTOM_LIMIT_MIN)), NOTICE_SHORT);
          } else if (!isNaN(parsed)) {
            tempSettings.customEntityLimit = parsed;
          }
        });
      text.inputEl.type = 'number';
      text.inputEl.min = String(CUSTOM_LIMIT_MIN);
      text.inputEl.max = String(CUSTOM_LIMIT_MAX);
      text.inputEl.classList.add('llm-wiki-number-input');
    });
  customEntitySetting.settingEl.classList.toggle('llm-wiki-setting-hidden', !customActive);

  customConceptSetting = new Setting(containerEl)
    .setName(tab.getText('customConceptLimitName'))
    .setDesc(tab.getText('customConceptLimitDesc'))
    .addText(text => {
      text
        .setPlaceholder('5')
        .setValue(String(tempSettings.customConceptLimit ?? 5))
        .onChange((value) => {
          const parsed = parseInt(value);
          if (parsed > CUSTOM_LIMIT_MAX) {
            tempSettings.customConceptLimit = CUSTOM_LIMIT_MAX;
            text.setValue(String(CUSTOM_LIMIT_MAX));
            new Notice(tab.getText('numberRangeClamped').replace('{}', String(CUSTOM_LIMIT_MAX)), NOTICE_SHORT);
          } else if (parsed < CUSTOM_LIMIT_MIN) {
            tempSettings.customConceptLimit = CUSTOM_LIMIT_MIN;
            text.setValue(String(CUSTOM_LIMIT_MIN));
            new Notice(tab.getText('numberRangeClamped').replace('{}', String(CUSTOM_LIMIT_MIN)), NOTICE_SHORT);
          } else if (!isNaN(parsed)) {
            tempSettings.customConceptLimit = parsed;
          }
        });
      text.inputEl.type = 'number';
      text.inputEl.min = String(CUSTOM_LIMIT_MIN);
      text.inputEl.max = String(CUSTOM_LIMIT_MAX);
      text.inputEl.classList.add('llm-wiki-number-input');
    });
  customConceptSetting.settingEl.classList.toggle('llm-wiki-setting-hidden', !customActive);
}
