// System prompt builder — extracted from WikiEngine for modularity.
// Pure functions with no Obsidian vault dependencies.

import { LLMWikiSettings, WIKI_LANGUAGES, ExtractionGranularity } from '../types';
import { CUSTOM_EXTRACTION_LIMIT_DEFAULT, EXTRACTION_LIMITS } from '../constants';
import { getActiveEntityTags, getActiveConceptTags } from '../core/tag-vocab';
import { resolveGranularity } from '../core/granularity';
import { classifyHeader } from '../core/section-header-canonicalizer';
import type { VocabularyLists } from '../core/vocabulary';

export function buildWikiLanguageDirective(settings: LLMWikiSettings): string {
  const lang = settings.wikiLanguage || 'en';
  const langName = WIKI_LANGUAGES[lang] || lang;
  return `IMPORTANT: You MUST write ALL content in ${langName}. Every page title, summary, description, and label must be in ${langName}. Do NOT output any content in other languages.`;
}

export const SECTION_LABELS: Record<string, Record<string, string>> = {
  en: {
    basic_information: 'Basic Information', description: 'Description',
    related_content: 'Related Content', mentions_in_source: 'Mentions in Source',
    new_information: 'New Information', definition: 'Definition',
    key_characteristics: 'Key Characteristics', applications: 'Applications',
    related_concepts: 'Related Concepts', related_entities: 'Related Entities',
    source: 'Source', core_content: 'Core Content', key_entities: 'Key Entities',
    key_concepts: 'Key Concepts', main_points: 'Main Points',
    new_claim: 'New Claim',
    existing_knowledge: 'Existing Knowledge', resolution_suggestion: 'Resolution Suggestion',
    source_page: 'Source Page', related_pages: 'Related Pages', updated: 'Updated', embedded_image_evidence: 'Embedded Image Visual Evidence', figures: 'Figures',
  },
  zh: {
    basic_information: '基本信息', description: '描述',
    related_content: '相关内容', mentions_in_source: '来源提及',
    new_information: '新信息', definition: '定义',
    key_characteristics: '关键特征', applications: '应用',
    related_concepts: '相关概念', related_entities: '相关实体',
    source: '来源', core_content: '核心内容', key_entities: '关键实体',
    key_concepts: '关键概念', main_points: '要点',
    new_claim: '新主张',
    existing_knowledge: '已有知识', resolution_suggestion: '解决建议',
    source_page: '来源页面', related_pages: '相关页面', updated: '更新于', embedded_image_evidence: '内嵌图片视觉证据', figures: '相关图片',
  },
  // v1.22.0: Traditional Chinese (zh-Hant) for HK/MO/TW/MY/SG users
  'zh-Hant': {
    basic_information: '基本資訊', description: '描述',
    related_content: '相關內容', mentions_in_source: '來源提及',
    new_information: '新資訊', definition: '定義',
    key_characteristics: '關鍵特徵', applications: '應用',
    related_concepts: '相關概念', related_entities: '相關實體',
    source: '來源', core_content: '核心內容', key_entities: '關鍵實體',
    key_concepts: '關鍵概念', main_points: '要點',
    new_claim: '新主張',
    existing_knowledge: '已有知識', resolution_suggestion: '解決建議',
    source_page: '來源頁面', related_pages: '相關頁面', updated: '更新於', embedded_image_evidence: '內嵌圖片視覺證據', figures: '相關圖片',
  },
  ja: {
    basic_information: '基本情報', description: '説明',
    related_content: '関連コンテンツ', mentions_in_source: 'ソースでの言及',
    new_information: '新情報', definition: '定義',
    key_characteristics: '主な特徴', applications: '応用',
    related_concepts: '関連概念', related_entities: '関連エンティティ',
    source: 'ソース', core_content: '核心内容', key_entities: '主要エンティティ',
    key_concepts: '主要概念', main_points: '要点',
    new_claim: '新しい主張',
    existing_knowledge: '既存の知識', resolution_suggestion: '解決案',
    source_page: 'ソースページ', related_pages: '関連ページ', updated: '更新日', embedded_image_evidence: '埋め込み画像の視覚的証拠', figures: '関連図',
  },
  ko: {
    basic_information: '기본 정보', description: '설명',
    related_content: '관련 콘텐츠', mentions_in_source: '출처 언급',
    new_information: '새 정보', definition: '정의',
    key_characteristics: '주요 특징', applications: '응용',
    related_concepts: '관련 개념', related_entities: '관련 엔티티',
    source: '출처', core_content: '핵심 내용', key_entities: '주요 엔티티',
    key_concepts: '주요 개념', main_points: '주요 사항',
    new_claim: '새 주장',
    existing_knowledge: '기존 지식', resolution_suggestion: '해결 제안',
    source_page: '출처 페이지', related_pages: '관련 페이지', updated: '업데이트', embedded_image_evidence: '포함된 이미지 시각 증거', figures: '관련 그림',
  },
  de: {
    basic_information: 'Grundlegende Informationen', description: 'Beschreibung',
    related_content: 'Verwandte Inhalte', mentions_in_source: 'Erwähnungen in der Quelle',
    new_information: 'Neue Informationen', definition: 'Definition',
    key_characteristics: 'Hauptmerkmale', applications: 'Anwendungen',
    related_concepts: 'Verwandte Konzepte', related_entities: 'Verwandte Entitäten',
    source: 'Quelle', core_content: 'Kerninhalt', key_entities: 'Wichtige Entitäten',
    key_concepts: 'Wichtige Konzepte', main_points: 'Hauptpunkte',
    new_claim: 'Neue Behauptung',
    existing_knowledge: 'Bestehendes Wissen', resolution_suggestion: 'Lösungsvorschlag',
    source_page: 'Quellseite', related_pages: 'Verwandte Seiten', updated: 'Aktualisiert', embedded_image_evidence: 'Visuelle Evidenz eingebetteter Bilder', figures: 'Abbildungen',
  },
  fr: {
    basic_information: 'Informations de base', description: 'Description',
    related_content: 'Contenu associé', mentions_in_source: 'Mentions dans la source',
    new_information: 'Nouvelles informations', definition: 'Définition',
    key_characteristics: 'Caractéristiques principales', applications: 'Applications',
    related_concepts: 'Concepts associés', related_entities: 'Entités associées',
    source: 'Source', core_content: 'Contenu principal', key_entities: 'Entités clés',
    key_concepts: 'Concepts clés', main_points: 'Points principaux',
    new_claim: 'Nouvelle affirmation',
    existing_knowledge: 'Connaissances existantes', resolution_suggestion: 'Suggestion de résolution',
    source_page: 'Page source', related_pages: 'Pages associées', updated: 'Mis à jour', embedded_image_evidence: 'Preuves visuelles des images intégrées', figures: 'Figures',
  },
  es: {
    basic_information: 'Información básica', description: 'Descripción',
    related_content: 'Contenido relacionado', mentions_in_source: 'Menciones en la fuente',
    new_information: 'Nueva información', definition: 'Definición',
    key_characteristics: 'Características clave', applications: 'Aplicaciones',
    related_concepts: 'Conceptos relacionados', related_entities: 'Entidades relacionadas',
    source: 'Fuente', core_content: 'Contenido principal', key_entities: 'Entidades clave',
    key_concepts: 'Conceptos clave', main_points: 'Puntos principales',
    new_claim: 'Nueva afirmación',
    existing_knowledge: 'Conocimiento existente', resolution_suggestion: 'Sugerencia de resolución',
    source_page: 'Página de origen', related_pages: 'Páginas relacionadas', updated: 'Actualizado', embedded_image_evidence: 'Evidencia visual de imágenes incrustadas', figures: 'Figuras',
  },
  pt: {
    basic_information: 'Informações básicas', description: 'Descrição',
    related_content: 'Conteúdo relacionado', mentions_in_source: 'Menções na fonte',
    new_information: 'Novas informações', definition: 'Definição',
    key_characteristics: 'Características principais', applications: 'Aplicações',
    related_concepts: 'Conceitos relacionados', related_entities: 'Entidades relacionadas',
    source: 'Fonte', core_content: 'Conteúdo principal', key_entities: 'Entidades principais',
    key_concepts: 'Conceitos principais', main_points: 'Pontos principais',
    new_claim: 'Nova afirmação',
    existing_knowledge: 'Conhecimento existente', resolution_suggestion: 'Sugestão de resolução',
    source_page: 'Página de origem', related_pages: 'Páginas relacionadas', updated: 'Atualizado', embedded_image_evidence: 'Evidências visuais de imagens incorporadas', figures: 'Figuras',
  },
  it: {
    basic_information: 'Informazioni di base', description: 'Descrizione',
    related_content: 'Contenuti correlati', mentions_in_source: 'Menzioni nella sorgente',
    new_information: 'Nuove informazioni', definition: 'Definizione',
    key_characteristics: 'Caratteristiche principali', applications: 'Applicazioni',
    related_concepts: 'Concetti correlati', related_entities: 'Entità correlate',
    source: 'Sorgente', core_content: 'Contenuto principale', key_entities: 'Entità chiave',
    key_concepts: 'Concetti chiave', main_points: 'Punti principali',
    new_claim: 'Nuova affermazione',
    existing_knowledge: 'Conoscenza esistente', resolution_suggestion: 'Suggerimento di risoluzione',
    source_page: 'Pagina sorgente', related_pages: 'Pagine correlate', updated: 'Aggiornato', embedded_image_evidence: 'Evidenza visiva delle immagini incorporate', figures: 'Figure',
  },
  // v1.26.0: Russian (ru) section labels
  ru: {
    basic_information: 'Основная информация', description: 'Описание',
    related_content: 'Связанный контент', mentions_in_source: 'Упоминания в источнике',
    new_information: 'Новая информация', definition: 'Определение',
    key_characteristics: 'Ключевые характеристики', applications: 'Применения',
    related_concepts: 'Связанные концепции', related_entities: 'Связанные сущности',
    source: 'Источник', core_content: 'Основное содержание', key_entities: 'Ключевые сущности',
    key_concepts: 'Ключевые концепции', main_points: 'Основные пункты',
    new_claim: 'Новое утверждение',
    existing_knowledge: 'Существующее знание', resolution_suggestion: 'Предложение по разрешению',
    source_page: 'Страница-источник', related_pages: 'Связанные страницы', updated: 'Обновлено', embedded_image_evidence: 'Визуальные свидетельства встроенных изображений', figures: 'Иллюстрации',
  },
  nl: {
    basic_information: 'Basisinformatie', description: 'Beschrijving',
    related_content: 'Verwante inhoud', mentions_in_source: 'Genoemd in de bron',
    new_information: 'Nieuwe informatie', definition: 'Definitie',
    key_characteristics: 'Belangrijkste kenmerken', applications: 'Toepassingen',
    related_concepts: 'Verwante concepten', related_entities: 'Verwante entiteiten',
    source: 'Bron', core_content: 'Kerninhoud', key_entities: 'Belangrijkste entiteiten',
    key_concepts: 'Belangrijkste concepten', main_points: 'Belangrijkste punten',
    new_claim: 'Nieuwe bewering',
    existing_knowledge: 'Bestaande kennis', resolution_suggestion: 'Voorstel om het op te lossen',
    source_page: 'Bronpagina', related_pages: 'Verwante pagina\'s', updated: 'Bijgewerkt', embedded_image_evidence: 'Beeldmateriaal bij de notitie', figures: 'Figuren'
  },
  pl: {
    basic_information: 'Podstawowe informacje', description: 'Opis',
    related_content: 'Powiązana treść', mentions_in_source: 'Wzmianki w źródle',
    new_information: 'Nowe informacje', definition: 'Definicja',
    key_characteristics: 'Najważniejsze cechy', applications: 'Zastosowania',
    related_concepts: 'Powiązane pojęcia', related_entities: 'Powiązane encje',
    source: 'Źródło', core_content: 'Treść główna', key_entities: 'Najważniejsze encje',
    key_concepts: 'Najważniejsze pojęcia', main_points: 'Najważniejsze punkty',
    new_claim: 'Nowe twierdzenie',
    existing_knowledge: 'Istniejąca wiedza', resolution_suggestion: 'Propozycja rozwiązania',
    source_page: 'Strona źródłowa', related_pages: 'Powiązane strony', updated: 'Zaktualizowano', embedded_image_evidence: 'Materiał obrazowy z notatki', figures: 'Ilustracje'
  },
  th: {
    basic_information: 'ข้อมูลพื้นฐาน', description: 'คำอธิบาย',
    related_content: 'เนื้อหาที่เกี่ยวข้อง', mentions_in_source: 'การกล่าวถึงในแหล่งข้อมูล',
    new_information: 'ข้อมูลใหม่', definition: 'นิยาม',
    key_characteristics: 'ลักษณะสำคัญ', applications: 'การนำไปใช้',
    related_concepts: 'แนวคิดที่เกี่ยวข้อง', related_entities: 'เอนทิตีที่เกี่ยวข้อง',
    source: 'แหล่งข้อมูล', core_content: 'เนื้อหาหลัก', key_entities: 'เอนทิตีสำคัญ',
    key_concepts: 'แนวคิดสำคัญ', main_points: 'ประเด็นสำคัญ',
    new_claim: 'ข้อกล่าวอ้างใหม่',
    existing_knowledge: 'ความรู้ที่มีอยู่', resolution_suggestion: 'ข้อเสนอในการแก้ไข',
    source_page: 'หน้าต้นทาง', related_pages: 'หน้าที่เกี่ยวข้อง', updated: 'อัปเดตแล้ว', embedded_image_evidence: 'หลักฐานภาพจากโน้ต', figures: 'รูปภาพประกอบ'
  },
};

export function getSectionLabels(settings: LLMWikiSettings): Record<string, string> {
  const lang = settings.wikiLanguage || 'en';
  return SECTION_LABELS[lang] || SECTION_LABELS.en;
}

export type WikiPageType = 'entity' | 'concept';

// Sections the generation prompt asks for, in prompt order. The default schema
// template carries the same list, and `page-section-schema.test.ts` compares all
// three, so a drift between them fails a test instead of a vault.
// Mentions is appended by the writer and is included here so body guards
// recognize it.
export const PAGE_SECTION_KEYS: Record<WikiPageType, readonly string[]> = {
  entity: ['description', 'related_entities', 'related_concepts', 'mentions_in_source'],
  concept: [
    'definition',
    'key_characteristics',
    'applications',
    'related_concepts',
    'related_entities',
    'mentions_in_source',
  ],
};

// Sections **other writers** add after generation, on any page type. They are
// not in the prompt and not in the schema template, so they must stay out of
// `PAGE_SECTION_KEYS` — but a merge has to keep them, because dropping one
// loses content that nothing regenerates:
// - `related_pages` — written by the orphan repair (`lint/link-orphan.ts:125`).
// - `new_information` — written by the complementary fallback when a target
//   section cannot be found (`page-factory/complementary-appends.ts:366`).
// - `figures` — written deterministically from verified embedded images (#1173).
export const ADDED_BY_WRITERS_KEYS = ['related_pages', 'new_information', 'figures'] as const;

export interface PageSectionSchema {
  labels: string[];
  canonicalLabels: string[];
  renames: Record<string, string>;
}

export function getPageSectionSchema(settings: LLMWikiSettings, pageType: WikiPageType): PageSectionSchema {
  const allLabels = getSectionLabels(settings);
  const labels = [...PAGE_SECTION_KEYS[pageType], ...ADDED_BY_WRITERS_KEYS].map(key => allLabels[key]);
  if (pageType === 'concept') {
    // Pages merged before #1088 can still carry Description. Treat it as the
    // identity of Definition while canonicalizing, then drop the old header
    // from newly written output through `labels`.
    return {
      labels,
      canonicalLabels: [...labels, allLabels.description],
      renames: { [allLabels.description]: allLabels.definition },
    };
  }
  return { labels, canonicalLabels: labels, renames: {} };
}

/**
 * The section schema for a write onto an EXISTING page: the page type's own
 * sections, plus every section of either page type the page already carries.
 *
 * The page type says which sections a page should get, not which ones may be
 * thrown away. A concept page that a classification decision moved to
 * `entities/` still holds its text under Definition / Key Characteristics /
 * Applications; with the entity list alone the prune removes those sections
 * from the rewrite and the guard does not put them back, because it reads the
 * same list. A renamed section (Description on a concept page) is not carried:
 * its content already lives on under the new header.
 *
 * Only the sections of entity and concept pages count. The other labels belong
 * to source and contradiction pages, and the short ones (Source, Quelle, Bron)
 * are close enough to an ordinary heading for the snap to rename it.
 */
export function getMergeSectionSchema(
  settings: LLMWikiSettings,
  pageType: WikiPageType,
  existingBody: string,
): PageSectionSchema {
  const schema = getPageSectionSchema(settings, pageType);
  const allLabels = getSectionLabels(settings);
  // The writer-added labels are in the schema already. They are listed so that
  // such a heading matches itself: Korean New Information snaps to Definition.
  const known = [...new Set([...PAGE_SECTION_KEYS.entity, ...PAGE_SECTION_KEYS.concept, ...ADDED_BY_WRITERS_KEYS])]
    .map(key => allLabels[key]);
  const carried = new Set(
    [...existingBody.matchAll(/^##\s+(.+?)\s*$/gm)]
      .map(match => classifyHeader(match[1], known)?.label)
      .filter((label): label is string => label !== undefined && !schema.canonicalLabels.includes(label)),
  );
  return {
    ...schema,
    labels: [...schema.labels, ...carried],
    canonicalLabels: [...schema.canonicalLabels, ...carried],
  };
}

export interface SourcePageHeadLabels {
  /** H1 suffix: `# <title> - <summary>`. */
  summary: string;
  original_file: string;
  /** Same word as the file picker's `multiFileRowIngested`. */
  ingested: string;
}

// Kept out of SECTION_LABELS on purpose: its values are the list of known
// section headings (canonicalizeSectionHeaders / stripUnknownSections, the
// merge-triage prompt), and none of these is a section.
export const SOURCE_PAGE_HEAD_LABELS: Record<string, SourcePageHeadLabels> = {
  en: { summary: 'Summary', original_file: 'Original file', ingested: 'Ingested' },
  zh: { summary: '摘要', original_file: '原始文件', ingested: '已摄入' },
  'zh-Hant': { summary: '摘要', original_file: '原始檔案', ingested: '已攝入' },
  ja: { summary: '要約', original_file: '元ファイル', ingested: '取り込み済み' },
  ko: { summary: '요약', original_file: '원본 파일', ingested: '수집됨' },
  de: { summary: 'Zusammenfassung', original_file: 'Originaldatei', ingested: 'Importiert' },
  fr: { summary: 'Résumé', original_file: 'Fichier original', ingested: 'Importé' },
  es: { summary: 'Resumen', original_file: 'Archivo original', ingested: 'Ingerido' },
  pt: { summary: 'Resumo', original_file: 'Arquivo original', ingested: 'Ingerido' },
  it: { summary: 'Riepilogo', original_file: 'File originale', ingested: 'Acquisito' },
  ru: { summary: 'Сводка', original_file: 'Исходный файл', ingested: 'Импортировано' },
  nl: { summary: 'Samenvatting', original_file: 'Oorspronkelijk bestand', ingested: 'Ingelezen' },
  pl: { summary: 'Podsumowanie', original_file: 'Plik źródłowy', ingested: 'Wczytano' },
  th: { summary: 'สรุป', original_file: 'ไฟล์ต้นฉบับ', ingested: 'นำเข้าแล้ว' },
};

export function getSourcePageHeadLabels(settings: LLMWikiSettings): SourcePageHeadLabels & { source: string } {
  const lang = settings.wikiLanguage || 'en';
  return { source: getSectionLabels(settings).source, ...(SOURCE_PAGE_HEAD_LABELS[lang] || SOURCE_PAGE_HEAD_LABELS.en) };
}

// Granularity instruction text for extraction prompts.
// custom is generated dynamically (injects concrete entity/concept limit numbers from settings).
const GRANULARITY_INSTRUCTIONS: Record<ExtractionGranularity, string> = {
  fine: 'Extract ALL entities and concepts worth recording from the source, including those mentioned only once or tangentially.',
  standard: 'Extract important and moderately important entities and concepts from the source. Ignore minor items mentioned only in passing.',
  coarse: 'Extract only the most essential entities and concepts from the source — those without which the text cannot be understood. Quality over quantity.',
  minimal: 'Extract only the most critical entities and concepts from the source — maximum 5 total items. Extreme selectivity for cost control.',
  custom: '', // placeholder — never used; getGranularityInstruction handles custom dynamically
};

// Numeric limits for entity/concept generation live in `src/constants.ts`
// (`EXTRACTION_LIMITS`, `CUSTOM_EXTRACTION_LIMIT_DEFAULT`) since #729 Phase 0.
// They are read below by the two functions that used to own a private copy.

export function getGranularityInstruction(
  settings: LLMWikiSettings,
  granularity: ExtractionGranularity = settings.extractionGranularity || 'standard',
): string {
  if (granularity === 'custom') {
    const entityLimit = settings.customEntityLimit ?? CUSTOM_EXTRACTION_LIMIT_DEFAULT;
    const conceptLimit = settings.customConceptLimit ?? CUSTOM_EXTRACTION_LIMIT_DEFAULT;
    return `Extract at most ${entityLimit} entities and at most ${conceptLimit} concepts from the source. If you reach either limit, stop extracting that type.`;
  }
  return GRANULARITY_INSTRUCTIONS[granularity] || GRANULARITY_INSTRUCTIONS.standard;
}

// Issue #96 was originally addressed by appending a granularity instruction to
// the lint prompt (appendGranularityToPrompt). That helper was never wired to a
// caller — the #96 intent is served by getGranularityFixLimits (fill-empty-page)
// and getGranularityInstruction (source-analyzer ingest path) instead. Removed
// in the audit phase-1 cleanup (dead code, 0 callers, 0 tests).

export function getGranularityFixLimits(
  settings: LLMWikiSettings,
  granularity: ExtractionGranularity = resolveGranularity(settings, 'single'),
): { maxEntities: number; maxConcepts: number } {
  if (granularity === 'custom') {
    return {
      maxEntities: settings.customEntityLimit ?? CUSTOM_EXTRACTION_LIMIT_DEFAULT,
      maxConcepts: settings.customConceptLimit ?? CUSTOM_EXTRACTION_LIMIT_DEFAULT
    };
  }
  return EXTRACTION_LIMITS[granularity] || EXTRACTION_LIMITS.standard;
}

export function applySectionLabels(prompt: string, settings: LLMWikiSettings): string {
  const labels = getSectionLabels(settings);
  let result = prompt;
  for (const [key, label] of Object.entries(labels)) {
    result = result.replace(new RegExp(`\\{\\{section_${key}\\}\\}`, 'g'), label);
  }
  return result;
}

export async function buildSystemPrompt(
  settings: LLMWikiSettings,
  getSchemaContext: (task: string) => Promise<string | undefined>,
  task: string,
  vocabulary?: VocabularyLists
): Promise<string | undefined> {
  const parts: string[] = [];
  const langDirective = buildWikiLanguageDirective(settings);
  if (langDirective) parts.push(langDirective);
  const schemaContext = await getSchemaContext(task);
  if (schemaContext) parts.push(schemaContext);

  // Issue #328 Phase 1: the runtime-injection layer is the SOLE source of
  // truth for the active tag vocabulary. Always append. Any dedup is the
  // caller's responsibility — schema bodies produced by
  // buildDefaultSchemaBody() no longer contain a baked enum to duplicate
  // against.
  // One vocabulary (vocabulary.ts): callers with an `App` pass the harvested
  // lists, so the model is offered exactly what the write gate lets through.
  // Without them the settings list alone is rendered — the shape a caller
  // without vault access (tests, the CLI shim's early paths) has always seen.
  const tagVocab = buildActiveTagVocabularySection(settings, vocabulary);
  if (tagVocab) parts.push(tagVocab);

  return parts.length > 0 ? parts.join('\n\n') : undefined;
}

/**
 * Issue #85 v6: Build the active tag-vocabulary section for the LLM
 * prompt. When `tagVocabularyMode === 'custom'` the section lists the
 * user-defined CSV (so the LLM emits matching types); in `default` mode
 * it lists the hardcoded VALID_*_TAGS so the LLM has a concrete enum
 * to choose from instead of inventing new subtype names.
 *
 * The output is a plain-text section (no markdown) that can be appended
 * to ingestion / page-generation / lint-analyze prompts. Designed to be
 * language-neutral so the surrounding prompt can stay in the wiki
 * language.
 */
export function buildActiveTagVocabularySection(
  settings: LLMWikiSettings,
  vocabulary?: VocabularyLists
): string {
  const entities = vocabulary?.entities ?? getActiveEntityTags(settings);
  const concepts = vocabulary?.concepts ?? getActiveConceptTags(settings);
  const lines: string[] = [];
  lines.push('## Active Tag Vocabulary (runtime)');
  lines.push('');
  lines.push(
    'When assigning `type` to an entity or concept, you MUST use one of the following allowed values. Do NOT invent new types.'
  );
  lines.push('');
  lines.push('**Entity types** (entity_type field — one of):');
  for (const t of entities) lines.push(`- ${t}`);
  lines.push('');
  lines.push('**Concept types** (concept_type field — one of):');
  for (const t of concepts) lines.push(`- ${t}`);
  lines.push('');
  lines.push(
    'If a discovered item does not clearly fit any of the above, choose the closest match. Do NOT emit a free-form type string — the frontmatter validator will reject it.'
  );
  lines.push('');
  lines.push(
    'Source pages: `tags:` keeps its form value (paper, article, book, transcript, clippings, notes, other) and may add Group/Value tags from the lists above that describe what the source is about. Nothing else — no entity or concept type.'
  );
  return lines.join('\n');
}
