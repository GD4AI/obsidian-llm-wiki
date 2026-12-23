/**
 * v1.25.1 Phase C-PR2: Auto Maintenance section renderer.
 *
 * Extracted from `LLMWikiSettingTab.display()`. Renders the Auto
 * Maintenance block:
 *
 *   - "Auto Maintenance" H2 heading
 *   - Startup Check Notice Level dropdown (visible / silent)
 *   - Beta + cost-warning infobox divs
 *   - Auto-Watch Sources toggle
 *   - Watched Folders list (rendered only when autoWatchSources is true)
 *   - Web Clipper Preset toggle (Clippings/)
 *   - Auto-Watch Mode dropdown (notify / auto)
 *   - Auto-Ingest Notification Level dropdown (only in auto mode)
 *   - Auto-Watch Debounce number input
 *   - Periodic Lint dropdown (off / daily / weekly / monthly)
 *   - Auto Smart Fix toggle
 *
 * v1.26.0 (#382 item 2): the Welcome Note toggle moved OUT of this
 * section into the bottom "Advanced settings" panel — it is a one-time
 * first-run choice, not a daily-driver auto-behavior knob.
 *
 * Why extracted:
 *   - 160 LOC of auto-behavior configuration. The block has the deepest
 *     conditional rendering in the file (autoWatchSources / autoWatchMode
 *     both gate sub-blocks). Isolating it makes the conditional chain
 *     inspectable.
 *
 * Invariants preserved:
 *   - startupCheckNoticeLevel (v1.23.0 replacement for the removed
 *     startupCheck toggle) controls only the Notice visibility, not
 *     whether the pipeline runs.
 *   - Watched Folders list is rendered dynamically from
 *     tempSettings.watchedFolders[] (mutated via splice on Remove).
 *   - Web Clipper Preset adds 'Clippings/' to watchedFolders.
 *   - Auto-Watch Debounce is in seconds (UI) but stored as ms.
 */

import { Setting, Notice } from 'obsidian';
import type { SettingsTabHost } from '../settings-host';
import { NOTICE_SHORT } from '../../constants';
import { FolderSuggestModal } from '../modals';
import type { LLMWikiSettings } from '../../types';
import {
  classifyUtcWindow,
  formatLocalRangeForUtcWindow,
  formatMinuteClock,
  formatUtcClock,
  formatUtcWindows,
  hasAutomaticOffPeakTarget,
  nextAllowedWindowStart,
  parseUtcWindows,
  type UtcTimeWindow,
} from '../../core/schedule-window';

/**
 * A dropdown hands back `string`; `strictFunctionTypes` (#816) no longer lets the
 * callback declare the union itself. The option list is fixed, so the boundary is
 * narrowed once, and anything unexpected falls back to the shipped default.
 */
function toPeriodicLint(value: string): LLMWikiSettings['periodicLint'] {
  return value === 'daily' || value === 'weekly' || value === 'monthly' ? value : 'off';
}

function buildHourOptions(extraMinute?: number): Array<{ value: string; label: string }> {
  const minutes = new Set<number>();
  for (let h = 0; h < 24; h++) minutes.add(h * 60);
  if (extraMinute !== undefined && extraMinute >= 0 && extraMinute < 1440) minutes.add(extraMinute);
  return [...minutes]
    .sort((a, b) => a - b)
    .map(m => ({ value: String(m), label: formatMinuteClock(m) }));
}

function buildEndHourOptions(extraMinute?: number): Array<{ value: string; label: string }> {
  const minutes = new Set<number>();
  for (let h = 0; h <= 24; h++) minutes.add(h * 60);
  if (extraMinute !== undefined && extraMinute >= 0 && extraMinute <= 1440) minutes.add(extraMinute);
  return [...minutes]
    .sort((a, b) => a - b)
    .map(m => ({ value: String(m), label: formatMinuteClock(m) }));
}

function pickDefaultNewWindow(existing: readonly UtcTimeWindow[]): UtcTimeWindow {
  for (let h = 0; h < 24; h += 2) {
    const startMin = h * 60;
    const endMin = Math.min(1440, startMin + 120);
    const overlaps = existing.some(w => {
      if (w.startMin < w.endMin) return startMin < w.endMin && endMin > w.startMin;
      return startMin < w.endMin || endMin > w.startMin;
    });
    if (!overlaps) return { startMin, endMin };
  }
  return { startMin: 0, endMin: 120 };
}

function renderOffPeakWindowRow(
  tab: SettingsTabHost,
  containerEl: HTMLElement,
  windows: UtcTimeWindow[],
  index: number,
  saveWindows: (next: UtcTimeWindow[]) => void,
): void {
  const win = windows[index];
  const kind = classifyUtcWindow(win);
  const localRange = formatLocalRangeForUtcWindow(win);
  const row = new Setting(containerEl).setName(
    tab.getText('offPeakWindowLabel').replace('{n}', String(index + 1)),
  );
  const descEl = row.descEl;
  descEl.setText(tab.getText('offPeakRowLocalHint').replace('{range}', localRange));
  if (kind === 'wraparound') {
    descEl.createSpan({ cls: 'llm-wiki-off-peak-badge', text: tab.getText('offPeakRowWraparound') });
  } else if (kind === 'full-day') {
    descEl.createSpan({ cls: 'llm-wiki-off-peak-badge llm-wiki-off-peak-badge-warn', text: tab.getText('offPeakRowFullDay') });
  } else if (kind === 'empty') {
    descEl.createSpan({ cls: 'llm-wiki-off-peak-badge llm-wiki-off-peak-badge-error', text: tab.getText('offPeakRowSameTime') });
  }

  row.addDropdown(dropdown => {
    for (const opt of buildHourOptions(win.startMin)) dropdown.addOption(opt.value, opt.label);
    dropdown.setValue(String(win.startMin));
    dropdown.onChange((val: string) => {
      const nextStart = Number.parseInt(val, 10);
      let nextEnd = win.endMin;
      if (nextStart === nextEnd) {
        nextEnd = nextStart + 60 <= 1440 ? nextStart + 60 : 60;
      }
      const next = windows.map((w, i) => (i === index ? { startMin: nextStart, endMin: nextEnd } : w));
      saveWindows(next);
    });
  });

  row.controlEl.createSpan({ cls: 'llm-wiki-off-peak-arrow', text: '→' });

  row.addDropdown(dropdown => {
    for (const opt of buildEndHourOptions(win.endMin)) dropdown.addOption(opt.value, opt.label);
    dropdown.setValue(String(win.endMin));
    dropdown.onChange((val: string) => {
      const nextEnd = Number.parseInt(val, 10);
      const nextStart = win.startMin === nextEnd
        ? (nextEnd >= 60 ? nextEnd - 60 : 23 * 60)
        : win.startMin;
      const next = windows.map((w, i) => (i === index ? { startMin: nextStart, endMin: nextEnd } : w));
      saveWindows(next);
    });
  });

  row.addExtraButton(btn => {
    btn.setIcon('trash-2');
    btn.setTooltip(tab.getText('offPeakRemoveWindowAria'));
    btn.extraSettingsEl.setAttribute('aria-label', tab.getText('offPeakRemoveWindowAria'));
    btn.onClick(() => {
      saveWindows(windows.filter((_, i) => i !== index));
    });
  });
}

function renderOffPeakScheduleControls(tab: SettingsTabHost, containerEl: HTMLElement): void {
  const { tempSettings } = tab;
  if (!hasAutomaticOffPeakTarget(tempSettings)) return;

  new Setting(containerEl)
    .setName(tab.getText('offPeakEnableName'))
    .setDesc(tab.getText('offPeakEnableDesc'))
    .addToggle(toggle => toggle
      .setValue(Boolean(tempSettings.offPeakScheduleEnabled))
      .onChange((value) => {
        tempSettings.offPeakScheduleEnabled = value;
        tab.display();
      }));

  if (!tempSettings.offPeakScheduleEnabled) return;

  const parsed = parseUtcWindows(tempSettings.blockedUtcWindows ?? '');
  const buildStatusText = (): string => {
    if (parsed.errors.length > 0) {
      return tab.getText('offPeakStatusInvalid').replace('{error}', parsed.errors[0]);
    }
    if (parsed.windows.length === 0) return tab.getText('offPeakNoWindowsHint');
    const next = nextAllowedWindowStart(Date.now(), parsed.windows);
    if (next === null) return tab.getText('offPeakStatusAllBlocked');
    if (next <= Date.now()) return tab.getText('offPeakStatusAllowed');
    return tab.getText('offPeakStatusNext').replace('{time}', formatUtcClock(next));
  };

  const saveWindows = (next: UtcTimeWindow[]): void => {
    tempSettings.blockedUtcWindows = formatUtcWindows(next);
    tab.display();
  };

  new Setting(containerEl)
    .setName(tab.getText('offPeakWindowsName'))
    .setDesc(`${tab.getText('offPeakWindowsDesc')} ${buildStatusText()}`)
    .addButton(btn => btn
      .setButtonText(tab.getText('offPeakAddWindowBtn'))
      .onClick(() => {
        saveWindows([...parsed.windows, pickDefaultNewWindow(parsed.windows)]);
      }));

  parsed.windows.forEach((_, idx) => {
    renderOffPeakWindowRow(tab, containerEl, parsed.windows, idx, saveWindows);
  });

  new Setting(containerEl)
    .setName(tab.getText('offPeakDailyCapName'))
    .setDesc(tab.getText('offPeakDailyCapDesc'))
    .addText(text => {
      text
        .setPlaceholder('0')
        .setValue(String(tempSettings.maxScheduledFilesPerDay ?? 0))
        .onChange((value) => {
          const parsedCap = Number.parseInt(value, 10);
          tempSettings.maxScheduledFilesPerDay = Number.isFinite(parsedCap) && parsedCap > 0 ? parsedCap : 0;
        });
      text.inputEl.type = 'number';
      text.inputEl.min = '0';
      text.inputEl.classList.add('llm-wiki-number-input');
    });

  if (tempSettings.periodicLint !== 'off') {
    new Setting(containerEl)
      .setName(tab.getText('offPeakGateLintName'))
      .setDesc(tab.getText('offPeakGateLintDesc'))
      .addToggle(toggle => toggle
        .setValue(Boolean(tempSettings.offPeakGatePeriodicLint))
        .onChange((value) => { tempSettings.offPeakGatePeriodicLint = value; }));
  }
}

function renderPeriodicAndOffPeak(tab: SettingsTabHost, containerEl: HTMLElement): void {
  const { tempSettings } = tab;
  new Setting(containerEl)
    .setName(tab.getText('periodicLintName'))
    .setDesc(tab.getText('periodicLintDesc'))
    .addDropdown(dropdown => {
      dropdown.addOption('off', tab.getText('periodicLintOff'));
      dropdown.addOption('daily', tab.getText('periodicLintDaily'));
      dropdown.addOption('weekly', tab.getText('periodicLintWeekly'));
      dropdown.addOption('monthly', tab.getText('periodicLintMonthly'));
      dropdown.setValue(tempSettings.periodicLint);
      dropdown.onChange((value: string) => {
        tempSettings.periodicLint = toPeriodicLint(value);
        tab.display();
      });
    });
  renderOffPeakScheduleControls(tab, containerEl);
}

export function renderAutoMaintainSection(tab: SettingsTabHost, containerEl: HTMLElement): void {
  const { tempSettings } = tab;

  // Auto Maintenance heading
  new Setting(containerEl).setName(tab.getText('autoMaintainSection')).setHeading();

  // Startup Check Notice Level (v1.23.0 replaces removed startupCheck toggle)
  new Setting(containerEl)
    .setName(tab.getText('startupCheckNoticeLevelName'))
    .setDesc(tab.getText('startupCheckNoticeLevelDesc'))
    .addDropdown(dropdown => dropdown
      .addOption('visible', tab.getText('startupCheckNoticeVisible'))
      .addOption('silent', tab.getText('startupCheckNoticeSilent'))
      .setValue(tempSettings.startupCheckNoticeLevel)
      .onChange((value: string) => { tempSettings.startupCheckNoticeLevel = value === 'silent' ? 'silent' : 'visible'; }));

  // Beta + cost warning infoboxes.
  // v1.25.11 PATCH follow-up: the previous attempt used Obsidian's
  // `.notice.warning` modifier, but Obsidian does not ship such a
  // class for settings panels — it only exists inside callout markdown
  // (`> [!warning]`). The fallback to a hand-rolled CSS box is the
  // approach used by other first-party-style plugins (Tasks, Templater,
  // Dataview). We use the official `Setting` container so Obsidian
  // sizes the infobox to the panel's full text width (avoiding the
  // inline-block half-width bug that `createDiv` caused) and rely on
  // `var(--background-secondary)` for the fill — this token survives
  // the 1.13 warning-palette overhaul, unlike the previous
  // `--background-modifier-warning` which 1.13 redefined as a saturated
  // brand orange swatch.
  const betaDiv = containerEl.createDiv({ cls: 'llm-wiki-blue-infobox' });
  betaDiv.setText('🧪 ' + tab.getText('autoMaintainBetaBadge'));

  const warningDiv = containerEl.createDiv({ cls: 'llm-wiki-yellow-infobox' });
  warningDiv.setText(tab.getText('autoMaintainCostWarning'));

  // Auto-Watch Sources toggle
  new Setting(containerEl)
    .setName(tab.getText('autoWatchName'))
    .setDesc(tab.getText('autoWatchDesc'))
    .addToggle(toggle => toggle
      .setValue(tempSettings.autoWatchSources)
      .onChange((value) => { tempSettings.autoWatchSources = value; tab.display(); }));

  if (tempSettings.autoWatchSources) {
    if (!tempSettings.watchedFolders) tempSettings.watchedFolders = [];

    new Setting(containerEl)
      .setName(tab.getText('watchedFoldersName'))
      .setDesc(tab.getText('watchedFoldersDesc'))
      .addButton(button => button
        .setButtonText(tab.getText('addWatchedFolderButton'))
        .setCta()
        .onClick(() => {
          new FolderSuggestModal(tab.app, tempSettings.wikiFolder, (folder) => {
            const folderPath = folder.path.endsWith('/') ? folder.path : `${folder.path}/`;
            if (!tempSettings.watchedFolders.includes(folderPath)) {
              tempSettings.watchedFolders.push(folderPath);
              tab.display();
            }
          }).open();
        }));

    if (tempSettings.watchedFolders.length === 0) {
      containerEl.createEl('p', {
        text: tab.getText('noWatchedFoldersHint'),
        cls: 'llm-wiki-section-hint'
      });
    }

    for (let i = 0; i < tempSettings.watchedFolders.length; i++) {
      const idx = i;
      new Setting(containerEl)
        .setName(tempSettings.watchedFolders[i])
        .addButton(button => button
          .setButtonText(tab.getText('removeWatchedFolderButton'))
          .onClick(() => { tempSettings.watchedFolders.splice(idx, 1); tab.display(); }));
    }

    const hasClippings = tempSettings.watchedFolders.includes('Clippings/');
    new Setting(containerEl)
      .setName(tab.getText('webClipperPresetName'))
      .setDesc(tab.getText('webClipperPresetDesc'))
      .addToggle(toggle => toggle
        .setValue(hasClippings)
        .onChange((value) => {
          if (value && !tempSettings.watchedFolders.includes('Clippings/')) tempSettings.watchedFolders.push('Clippings/');
          else if (!value) {
            const ci = tempSettings.watchedFolders.indexOf('Clippings/');
            if (ci >= 0) tempSettings.watchedFolders.splice(ci, 1);
          }
          tab.display();
        }));

    new Setting(containerEl)
      .setName(tab.getText('autoWatchModeName'))
      .setDesc(tab.getText('autoWatchModeDesc'))
      .addDropdown(dropdown => {
        dropdown.addOption('notify', tab.getText('watchModeNotify'));
        dropdown.addOption('auto', tab.getText('watchModeAuto'));
        dropdown.setValue(tempSettings.autoWatchMode);
        dropdown.onChange((value: string) => { tempSettings.autoWatchMode = value === 'auto' ? 'auto' : 'notify'; tab.display(); });
      });

    if (tempSettings.autoWatchMode === 'auto') {
      new Setting(containerEl)
        .setName(tab.getText('autoIngestLevelName'))
        .setDesc(tab.getText('autoIngestLevelDesc'))
        .addDropdown(dropdown => {
          dropdown.addOption('notice', tab.getText('autoIngestLevelNotice'));
          dropdown.addOption('modal', tab.getText('autoIngestLevelModal'));
          dropdown.setValue(tempSettings.autoIngestNotificationLevel);
          dropdown.onChange((value: string) => { tempSettings.autoIngestNotificationLevel = value === 'modal' ? 'modal' : 'notice'; });
        });
    }

    new Setting(containerEl)
      .setName(tab.getText('autoWatchDebounceName'))
      .setDesc(tab.getText('autoWatchDebounceDesc'))
      .addText(text => {
        text
          .setValue(String(Math.round(tempSettings.autoWatchDebounceMs / 1000)))
          .onChange((value) => {
            const parsed = parseInt(value);
            if (parsed > 60) {
              tempSettings.autoWatchDebounceMs = 60000;
              text.setValue('60');
              new Notice(tab.getText('autoWatchDebounceClamped').replace('{}', '60'), NOTICE_SHORT);
            } else if (parsed < 1) {
              tempSettings.autoWatchDebounceMs = 1000;
              text.setValue('1');
              new Notice(tab.getText('autoWatchDebounceClamped').replace('{}', '1'), NOTICE_SHORT);
            } else if (!isNaN(parsed)) {
              tempSettings.autoWatchDebounceMs = parsed * 1000;
            }
          });
        text.inputEl.type = 'number';
        text.inputEl.min = '1';
        text.inputEl.max = '60';
        text.inputEl.classList.add('llm-wiki-number-input');
      });
  }

  renderPeriodicAndOffPeak(tab, containerEl);

  // Auto Smart Fix
  new Setting(containerEl)
    .setName(tab.getText('autoSmartFixName'))
    .setDesc(tab.getText('autoSmartFixDesc'))
    .addToggle(toggle => toggle
      .setValue(tempSettings.autoSmartFix)
      .onChange((value) => { tempSettings.autoSmartFix = value; }));
}
