/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * AI Magic Studio Drawer Panel inside NL Design Studio Left Rail:
 * - Tab A: Full AI Builder (Presentations, A4 CVs, Posters & Social Covers)
 * - Tab B: In-Canvas AI Image & Transparent Die-Cut Sticker Maker (via BG RE)
 * - Tab C: AI Brand Mood Palette & Typography Pairing Creator
 */

import { useState } from 'react';
import {
  Check,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Presentation,
  Sparkles,
  Sticker,
  Wand2,
} from 'lucide-react';
import {
  DEFAULT_IMAGE_FILTERS,
  DESIGN_PRESETS,
  createDesignId,
  type DesignColorPalette,
  type DesignImageElement,
  type DesignPage,
  type DesignProject,
} from '../design.types';
import {
  type DesignAiCvStyle,
  type DesignAiLanguage,
  type DesignAiPosterPreset,
  generateAiBrandPalette,
  generateAiCvProject,
  generateAiDesignVisual,
  generateAiPosterProject,
  generateAiPresentationProject,
} from '../designAiClient';
import { useDesignStore } from '../useDesignStore';

type AiSubTab = 'builder' | 'visuals' | 'palette';
type BuilderDocType = 'presentation' | 'cv' | 'poster' | 'social';

const PRESENTATION_MOOD_CHIPS = [
  'داكن فاخر',
  'أبيض معماري نظيف',
  'تقني مستقبلي',
  'تحريري دافئ',
];

const VISUAL_STYLE_CHIPS = [
  'minimalist 3D render',
  'editorial matte photography',
  'clean flat vector illustration',
  'luxury monochrome gold accent',
];

const PALETTE_MOOD_CHIPS = [
  'فخامة ليلية داكنة بلمسة ذهبية',
  'بسيط نظيف عصري أبيض ورمادي',
  'تقني جريء أزرق عميق وسماوي',
  'ورق تحريري دافئ وزيتوني',
];

export function DesignAiStudioPanel({
  project,
  page,
  onFitToScreen,
}: {
  project: DesignProject;
  page: DesignPage;
  onFitToScreen: (w: number, h: number) => void;
}) {
  const { applyDesignOperations, loadProjectFresh } = useDesignStore();

  const [subTab, setSubTab] = useState<AiSubTab>('builder');
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Builder state
  const [docType, setDocType] = useState<BuilderDocType>('presentation');
  const [lang, setLang] = useState<DesignAiLanguage>('ar');
  const [deckTopic, setDeckTopic] = useState('');
  const [slideCount, setSlideCount] = useState(6);
  const [deckMood, setDeckMood] = useState('داكن فاخر');
  const [includeDeckVisuals, setIncludeDeckVisuals] = useState(true);

  const [cvDetails, setCvDetails] = useState('');
  const [cvStyle, setCvStyle] = useState<DesignAiCvStyle>('modern_minimal');

  const [posterDesc, setPosterDesc] = useState('');
  const [posterPreset, setPosterPreset] = useState<DesignAiPosterPreset>('poster');
  const [includePosterVisuals, setIncludePosterVisuals] = useState(true);

  // Visuals & Stickers state
  const [visualPrompt, setVisualPrompt] = useState('');
  const [visualStyleHint, setVisualStyleHint] = useState('');
  const [visualAspect, setVisualAspect] = useState<'1:1' | '16:9' | '9:16' | '4:3'>('1:1');
  const [asStickerCutout, setAsStickerCutout] = useState(true);

  // Brand Palette state
  const [paletteMood, setPaletteMood] = useState('');
  const [paletteScope, setPaletteScope] = useState<'page' | 'project'>('project');
  const [lastPalette, setLastPalette] = useState<DesignColorPalette | null>(null);

  const isBusy = busyMessage !== null;

  const clearFeedback = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleBuildProject = async () => {
    clearFeedback();
    try {
      let built: DesignProject;
      if (docType === 'presentation') {
        if (!deckTopic.trim()) {
          setErrorMsg('يرجى كتابة موضوع العرض التقديمي أولاً.');
          return;
        }
        built = await generateAiPresentationProject({
          topic: deckTopic,
          language: lang,
          slideCount,
          themeMood: deckMood,
          includeAiVisuals: includeDeckVisuals,
          onStatus: (m) => setBusyMessage(m),
        });
      } else if (docType === 'cv') {
        if (!cvDetails.trim()) {
          setErrorMsg('يرجى كتابة بياناتك أو نبذتك لإنشاء السيرة الذاتية.');
          return;
        }
        built = await generateAiCvProject({
          userDetailsText: cvDetails,
          language: lang,
          style: cvStyle,
          onStatus: (m) => setBusyMessage(m),
        });
      } else {
        if (!posterDesc.trim()) {
          setErrorMsg('يرجى وصف التصميم المطلوب أولاً.');
          return;
        }
        const effectivePreset: DesignAiPosterPreset =
          docType === 'social' && posterPreset === 'poster' ? 'instagram' : posterPreset;
        const spec = DESIGN_PRESETS.find((p) => p.kind === effectivePreset);
        built = await generateAiPosterProject({
          description: posterDesc,
          presetKind: effectivePreset,
          width: spec?.width ?? 1080,
          height: spec?.height ?? 1350,
          language: lang,
          includeAiVisuals: includePosterVisuals,
          onStatus: (m) => setBusyMessage(m),
        });
      }

      loadProjectFresh(built);
      onFitToScreen(built.width, built.height);
      setSuccessMsg(`تم إنشاء "${built.title}" (${built.pages.length} صفحة قابلة للتعديل).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إتمام التصميم الذكي.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleGenerateVisual = async (insertAsBackground = false) => {
    clearFeedback();
    if (!visualPrompt.trim()) {
      setErrorMsg('يرجى كتابة وصف الصورة أو الستيكر أولاً.');
      return;
    }

    const aspectMap = {
      '1:1': { w: 1024, h: 1024 },
      '16:9': { w: 1024, h: 576 },
      '9:16': { w: 576, h: 1024 },
      '4:3': { w: 1024, h: 768 },
    }[visualAspect];

    const fullPrompt = visualStyleHint
      ? `${visualPrompt.trim()}, ${visualStyleHint}`
      : visualPrompt.trim();

    try {
      const { dataUrl, width, height } = await generateAiDesignVisual({
        prompt: fullPrompt,
        width: insertAsBackground ? project.width : aspectMap.w,
        height: insertAsBackground ? project.height : aspectMap.h,
        asSticker: !insertAsBackground && asStickerCutout,
        onStatus: (m) => setBusyMessage(m),
      });

      if (insertAsBackground) {
        applyDesignOperations([
          {
            op: 'setPageBackground',
            pageId: page.id,
            background: { type: 'image', imageUrl: dataUrl, blur: 0, opacity: 1 },
          },
        ]);
        setSuccessMsg('تم تعيين الصورة كخلفية للصفحة الحالية.');
      } else {
        const maxDim = Math.round(Math.min(project.width, project.height) * 0.48);
        const ratio = width > 0 && height > 0 ? width / height : 1;
        const elW = ratio >= 1 ? maxDim : Math.round(maxDim * ratio);
        const elH = ratio >= 1 ? Math.round(maxDim / ratio) : maxDim;

        const el: DesignImageElement = {
          id: createDesignId(asStickerCutout ? 'stk' : 'img'),
          name: visualPrompt.trim().slice(0, 24),
          kind: 'image',
          x: Math.round((project.width - elW) / 2),
          y: Math.round((project.height - elH) / 2),
          width: Math.max(80, elW),
          height: Math.max(80, elH),
          rotation: 0,
          opacity: 1,
          locked: false,
          hidden: false,
          src: dataUrl,
          fit: asStickerCutout ? 'contain' : 'cover',
          filters: { ...DEFAULT_IMAGE_FILTERS },
          stickerStroke: asStickerCutout
            ? { enabled: true, width: 12, color: '#ffffff' }
            : undefined,
          shadow: asStickerCutout
            ? { enabled: true, color: 'rgba(0,0,0,0.45)', blur: 20, offsetX: 0, offsetY: 10 }
            : undefined,
        };
        applyDesignOperations([{ op: 'addElement', pageId: page.id, element: el, select: true }]);
        setSuccessMsg(
          asStickerCutout
            ? 'تم توليد الستيكر الشفاف بحد أبيض وإدراجه في اللوحة.'
            : 'تم توليد الصورة وإدراجها في اللوحة.',
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر توليد الصورة حالياً.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleGenerateAndApplyPalette = async () => {
    clearFeedback();
    if (!paletteMood.trim()) {
      setErrorMsg('يرجى وصف الطابع البصري أو الألوان المطلوبة أولاً.');
      return;
    }
    try {
      setBusyMessage('جاري ابتكار لوحة الألوان وتناسق الخطوط...');
      const pal = await generateAiBrandPalette(paletteMood);
      setLastPalette(pal);
      applyDesignOperations([
        {
          op: 'applyPalette',
          pageId: page.id,
          scope: paletteScope,
          palette: pal,
        },
      ]);
      setSuccessMsg(`تم تطبيق هوية "${pal.name}" على ${paletteScope === 'project' ? 'كامل المشروع' : 'الصفحة الحالية'}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر توليد الهوية اللونية.');
    } finally {
      setBusyMessage(null);
    }
  };

  return (
    <div dir="rtl" className="space-y-3 text-right">
      {/* Sub-Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-black border border-white/10">
        {(
          [
            { id: 'builder', label: 'تصميم كامل', icon: Sparkles },
            { id: 'visuals', label: 'صور وستيكر', icon: Sticker },
            { id: 'palette', label: 'هوية وألوان', icon: Palette },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                clearFeedback();
              }}
              className={`py-1.5 px-1 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-colors ${
                active
                  ? 'bg-white text-black font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {busyMessage && (
        <div className="p-2.5 rounded-lg bg-white/5 border border-white/15 flex items-center gap-2 text-xs text-white">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>{busyMessage}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {errorMsg}
        </div>
      )}
      {successMsg && !busyMessage && (
        <div className="p-2.5 rounded-lg bg-white/5 border border-white/20 flex items-start gap-2 text-xs text-zinc-200">
          <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* TAB A: FULL AI DESIGN BUILDER */}
      {subTab === 'builder' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'presentation', label: 'عرض تقديمي', icon: Presentation },
                { id: 'cv', label: 'سيرة ذاتية CV', icon: FileText },
                { id: 'poster', label: 'بوستر وغلاف', icon: Layers },
                { id: 'social', label: 'سوشيال ميديا', icon: ImageIcon },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = docType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDocType(opt.id);
                    if (opt.id === 'social' && posterPreset === 'poster') {
                      setPosterPreset('instagram');
                    }
                  }}
                  className={`h-9 px-2.5 rounded-lg border text-xs flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-black text-zinc-300 border-white/10 hover:border-white/35'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Language Selector */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-400">لغة المحتوى</span>
            <div className="flex gap-1">
              {(
                [
                  ['ar', 'العربية'],
                  ['en', 'English'],
                  ['fr', 'Français'],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2 py-1 rounded text-[11px] border ${
                    lang === code
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-black text-zinc-400 border-white/10 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Presentation Form */}
          {docType === 'presentation' && (
            <>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  موضوع العرض التقديمي
                </label>
                <textarea
                  rows={3}
                  value={deckTopic}
                  onChange={(e) => setDeckTopic(e.target.value)}
                  placeholder="مثال: خطة إطلاق منصة ذكاء اصطناعي عربية لعام 2026 مع نموذج الإيرادات..."
                  className="w-full p-2.5 rounded-lg bg-black border border-white/15 focus:border-white/40 text-xs text-white placeholder:text-zinc-600 outline-none resize-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                  <span>عدد الشرائح القابلة للتعديل</span>
                  <span className="text-white font-mono tabular-nums">{slideCount} شرائح</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={12}
                  value={slideCount}
                  onChange={(e) => setSlideCount(Number(e.target.value))}
                  className="w-full accent-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">الطابع البصري</label>
                <input
                  type="text"
                  value={deckMood}
                  onChange={(e) => setDeckMood(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg bg-black border border-white/15 text-xs text-white outline-none mb-1.5"
                />
                <div className="flex flex-wrap gap-1">
                  {PRESENTATION_MOOD_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setDeckMood(chip)}
                      className={`px-2 py-0.5 rounded border text-[10px] ${
                        deckMood === chip
                          ? 'bg-white text-black border-white font-medium'
                          : 'bg-black text-zinc-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-black border border-white/10 cursor-pointer">
                <span className="text-xs text-zinc-200">
                  إدراج صور بالذكاء الاصطناعي داخل الشرائح
                </span>
                <input
                  type="checkbox"
                  checked={includeDeckVisuals}
                  onChange={(e) => setIncludeDeckVisuals(e.target.checked)}
                  className="accent-white w-4 h-4"
                />
              </label>
            </>
          )}

          {/* CV Form */}
          {docType === 'cv' && (
            <>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-zinc-400">بياناتك وخبراتك</label>
                  <button
                    type="button"
                    onClick={() =>
                      setCvDetails(
                        'الاسم: نورالدين المباركي\nالمسمى: مهندس برمجيات ومصمم منتجات رقمية\nالخبرة: 5 سنوات في تطوير تطبيقات الويب التفاعلية والواجهات الحديثة، قيادة فريق تطوير واجهات، بناء أنظمة تصميم عالية الأداء.\nالتعليم: بكالوريوس علوم الحاسوب\nالمهارات: TypeScript, React, UI Architecture, Design Systems\nالبريد: hello@example.com',
                      )
                    }
                    className="text-[10px] text-zinc-400 hover:text-white underline"
                  >
                    تعبئة مثال
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={cvDetails}
                  onChange={(e) => setCvDetails(e.target.value)}
                  placeholder="اكتب اسمك، مسماك الوظيفي، خبراتك، تعليمك، مهاراتك، ومعلومات التواصل..."
                  className="w-full p-2.5 rounded-lg bg-black border border-white/15 focus:border-white/40 text-xs text-white placeholder:text-zinc-600 outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">تخطيط السيرة الذاتية</label>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      ['modern_minimal', 'أنيق بسيط (Modern Minimal)'],
                      ['executive_dark', 'تنفيذي فاخر (Executive Dark)'],
                      ['creative_two_col', 'عمودان احترافيان (Two-Column)'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCvStyle(id)}
                      className={`h-8 px-2.5 rounded-lg border text-xs text-right ${
                        cvStyle === id
                          ? 'bg-white text-black border-white font-semibold'
                          : 'bg-black text-zinc-300 border-white/10 hover:border-white/35'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Poster / Social Form */}
          {(docType === 'poster' || docType === 'social') && (
            <>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">المقاس والنوع</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['poster', 'بوستر A4'],
                      ['youtube', 'غلاف يوتيوب 16:9'],
                      ['instagram', 'منشور إنستغرام 1:1'],
                      ['story', 'ستوري 9:16'],
                      ['album', 'غلاف ألبوم 1:1'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPosterPreset(id)}
                      className={`h-8 px-2 rounded-lg border text-[11px] text-right truncate ${
                        posterPreset === id
                          ? 'bg-white text-black border-white font-semibold'
                          : 'bg-black text-zinc-300 border-white/10 hover:border-white/35'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">وصف التصميم</label>
                <textarea
                  rows={3}
                  value={posterDesc}
                  onChange={(e) => setPosterDesc(e.target.value)}
                  placeholder="مثال: بوستر أمسية موسيقية إلكترونية فاخرة بالأسود والفضي مع عنوان جريء وتفاصيل الموعد..."
                  className="w-full p-2.5 rounded-lg bg-black border border-white/15 focus:border-white/40 text-xs text-white placeholder:text-zinc-600 outline-none resize-none"
                />
              </div>

              <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-black border border-white/10 cursor-pointer">
                <span className="text-xs text-zinc-200">توليد خلفية / عنصر بصري مدمج</span>
                <input
                  type="checkbox"
                  checked={includePosterVisuals}
                  onChange={(e) => setIncludePosterVisuals(e.target.checked)}
                  className="accent-white w-4 h-4"
                />
              </label>
            </>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleBuildProject()}
            className="w-full h-10 rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-40 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Wand2 className="w-4 h-4" />
            <span>صمّم الآن بالذكاء الاصطناعي</span>
          </button>
        </div>
      )}

      {/* TAB B: IN-CANVAS AI IMAGE & TRANSPARENT STICKER MAKER */}
      {subTab === 'visuals' && (
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              وصف الصورة أو الستيكر
            </label>
            <textarea
              rows={3}
              value={visualPrompt}
              onChange={(e) => setVisualPrompt(e.target.value)}
              placeholder="مثال: astronaut helmet with gold visor, or vintage espresso cup..."
              className="w-full p-2.5 rounded-lg bg-black border border-white/15 focus:border-white/40 text-xs text-white placeholder:text-zinc-600 outline-none resize-none"
            />
          </div>

          <div>
            <span className="block text-[11px] text-zinc-400 mb-1">أسلوب الرسم</span>
            <div className="flex flex-wrap gap-1">
              {VISUAL_STYLE_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setVisualStyleHint((cur) => (cur === chip ? '' : chip))}
                  className={`px-2 py-1 rounded border text-[10px] ${
                    visualStyleHint === chip
                      ? 'bg-white text-black border-white font-medium'
                      : 'bg-black text-zinc-400 border-white/10 hover:text-white'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-[11px] text-zinc-400 mb-1">الأبعاد</span>
            <div className="grid grid-cols-4 gap-1">
              {(['1:1', '16:9', '9:16', '4:3'] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setVisualAspect(ratio)}
                  className={`h-7 rounded border text-[11px] font-mono ${
                    visualAspect === ratio
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-black text-zinc-400 border-white/10 hover:text-white'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-black border border-white/15 cursor-pointer">
            <span className="text-xs text-white font-medium">
              تحويل تلقائي إلى ستيكر شفاف بحد أبيض
            </span>
            <input
              type="checkbox"
              checked={asStickerCutout}
              onChange={(e) => setAsStickerCutout(e.target.checked)}
              className="accent-white w-4 h-4"
            />
          </label>

          <div className="space-y-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleGenerateVisual(false)}
              className="w-full h-10 rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-40 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              {asStickerCutout ? (
                <Sticker className="w-4 h-4" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
              <span>توليد وإدراج في اللوحة</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleGenerateVisual(true)}
              className="w-full h-8 rounded-lg bg-black border border-white/15 hover:border-white/40 disabled:opacity-40 text-[11px] text-zinc-300 hover:text-white transition-colors"
            >
              توليد وتعيين كخلفية للصفحة
            </button>
          </div>
        </div>
      )}

      {/* TAB C: BRAND MOOD PALETTE & FONT PAIRING */}
      {subTab === 'palette' && (
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              وصف المزاج اللوني والهوية
            </label>
            <textarea
              rows={3}
              value={paletteMood}
              onChange={(e) => setPaletteMood(e.target.value)}
              placeholder="مثال: هوية فاخرة بأسود فحمي وذهبي هادئ مع خطوط عربية عريضة..."
              className="w-full p-2.5 rounded-lg bg-black border border-white/15 focus:border-white/40 text-xs text-white placeholder:text-zinc-600 outline-none resize-none"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {PALETTE_MOOD_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setPaletteMood(chip)}
                className={`px-2 py-1 rounded border text-[10px] ${
                  paletteMood === chip
                    ? 'bg-white text-black border-white font-medium'
                    : 'bg-black text-zinc-400 border-white/10 hover:text-white'
                }`}
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setPaletteScope('page')}
              className={`h-8 rounded-lg border text-xs ${
                paletteScope === 'page'
                  ? 'bg-white text-black border-white font-semibold'
                  : 'bg-black text-zinc-400 border-white/10'
              }`}
            >
              الصفحة الحالية
            </button>
            <button
              type="button"
              onClick={() => setPaletteScope('project')}
              className={`h-8 rounded-lg border text-xs ${
                paletteScope === 'project'
                  ? 'bg-white text-black border-white font-semibold'
                  : 'bg-black text-zinc-400 border-white/10'
              }`}
            >
              كل الصفحات
            </button>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleGenerateAndApplyPalette()}
            className="w-full h-10 rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-40 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Palette className="w-4 h-4" />
            <span>ابتكار وتطبيق الهوية</span>
          </button>

          {lastPalette && (
            <div className="p-2.5 rounded-lg bg-black border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">{lastPalette.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    applyDesignOperations([
                      {
                        op: 'applyPalette',
                        pageId: page.id,
                        scope: paletteScope,
                        palette: lastPalette,
                      },
                    ])
                  }
                  className="text-[11px] text-zinc-300 hover:text-white underline"
                >
                  إعادة التطبيق
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[
                  lastPalette.backgroundHex,
                  lastPalette.surfaceHex,
                  lastPalette.primaryTextHex,
                  lastPalette.mutedTextHex,
                  lastPalette.accentHex,
                ].map((hex, idx) => (
                  <div key={`${hex}-${idx}`} className="space-y-1 text-center">
                    <div
                      className="h-7 rounded border border-white/20"
                      style={{ backgroundColor: hex }}
                    />
                    <span className="block text-[9px] font-mono text-zinc-400">{hex}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
