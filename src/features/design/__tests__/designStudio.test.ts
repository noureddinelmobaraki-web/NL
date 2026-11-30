import { afterEach, describe, expect, it } from 'vitest';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import { ROOTS } from '../../../components/launcher/graph.config';
import { LAUNCHER } from '../../../components/launcher/launcher.config';
import { PAGE_META, buildNotchDestinations } from '../../../components/notch/notch.constants';
import {
  DESIGN_PRESETS,
  createDesignId,
  type DesignShapeElement,
  type DesignTextElement,
} from '../design.types';
import { computeSmartSnapGuides } from '../snapGuides';
import {
  DESIGN_TEMPLATES,
  createBlankProject,
} from '../designTemplates';
import {
  applyDesignOperationsToProject,
  useDesignStore,
} from '../useDesignStore';
import {
  buildPdfFromPageJpegs,
  exportPageToSvgString,
} from '../designExporter';
import {
  parseDesignProjectJson,
  serializeDesignProjectJson,
} from '../designStorage';
import { DESIGN_VECTOR_ICONS } from '../designIcons';

function makeSampleShape(id = 'shp_1', x = 100, y = 100): DesignShapeElement {
  return {
    id,
    kind: 'shape',
    shapeType: 'rect',
    x,
    y,
    width: 200,
    height: 120,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    fill: '#ffffff',
  };
}

function makeSampleText(id = 'txt_1', text = 'مرحبا NL'): DesignTextElement {
  return {
    id,
    kind: 'text',
    x: 80,
    y: 80,
    width: 400,
    height: 90,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    text,
    fontFamily: '"Cairo", sans-serif',
    fontSize: 48,
    fontWeight: 700,
    italic: false,
    underline: false,
    color: '#09090b',
    align: 'right',
    dir: 'rtl',
    lineHeight: 1.3,
    letterSpacing: 0,
  };
}

describe('NL Design Studio — Schema, Store, Snap Guides, Templates, Export & Routing', () => {
  afterEach(() => {
    useDesignStore.getState().loadProjectFresh(createBlankProject('presentation'));
  });

  it('routes /NL/design and legacy view/query aliases cleanly', () => {
    const canonical = buildNlUrl({ page: 'design' });
    expect(canonical).toMatch(/\/design$/);
    expect(parseNlLocation({ pathname: canonical, search: '', hash: '' }).page).toBe('design');
    expect(parseNlLocation({ pathname: '/', search: '?view=design', hash: '' }).page).toBe('design');
    expect(parseNlLocation({ pathname: '/', search: '?view=canva', hash: '' }).page).toBe('design');
    expect(parseNlLocation({ pathname: '/', search: '?view=studio-design', hash: '' }).page).toBe('design');
    expect(parseNlLocation({ pathname: '/', search: '?design=1', hash: '' }).page).toBe('design');
  });

  it('registers Design in Launcher Entertainment->Tools and Dynamic Island Notch', () => {
    const entGraph = ROOTS.find((r) => r.id === 'ent');
    const toolsGraph = entGraph?.children?.find((b) => b.id === 'tools');
    expect(toolsGraph?.children?.some((c) => c.id === 'design')).toBe(true);

    const entConfig = LAUNCHER.find((c) => c.id === 'ent');
    const toolsConfig =
      entConfig && entConfig.kind === 'two-level'
        ? entConfig.branches.find((b) => b.id === 'tools')
        : undefined;
    const designItem = toolsConfig?.items.find((i) => i.id === 'design');
    expect(designItem).toMatchObject({
      id: 'design',
      label: 'Design',
      icon: 'layout-template',
      action: { kind: 'open', handler: 'openDesign' },
    });

    expect(PAGE_META.design.accent).toBe('#ffffff');

    const noop = () => {};
    const dests = buildNotchDestinations({
      pageKey: 'design',
      goHome: noop,
      goto: () => noop,
      isGamesOpen: false,
      openGames: noop,
      closeGames: noop,
      isMoviesOpen: false,
      openMovies: noop,
      closeMovies: noop,
      isTvOpen: false,
      openTv: noop,
      closeTv: noop,
      isRetroOpen: false,
      openRetro: noop,
      closeRetro: noop,
      isXpOpen: false,
      openXp: noop,
      closeXp: noop,
      isMusicOpen: false,
      openMusic: noop,
      closeMusic: noop,
      isAccountsOpen: false,
      openAccounts: noop,
      closeAccounts: noop,
      isLiquidGlassOpen: false,
      liquidGlassMode: 'orbs',
      openLiquidGlass: noop,
      closeLiquidGlass: noop,
      isDesignOpen: true,
      openDesign: noop,
      closeDesign: noop,
    });
    const designDest = dests.find((d) => d.id === 'design');
    expect(designDest?.label).toBe('Design');
    expect(designDest?.href).toMatch(/\/design$/);
    expect(designDest?.isActive).toBe(true);
  });

  it('provides curated multi-page decks, Arabic RTL CVs, social covers, stickers, and 60+ vector icons', () => {
    expect(DESIGN_PRESETS).toHaveLength(8);
    expect(DESIGN_TEMPLATES.length).toBeGreaterThanOrEqual(11);
    expect(DESIGN_VECTOR_ICONS.length).toBeGreaterThanOrEqual(60);

    const pitchDeck = DESIGN_TEMPLATES.find((t) => t.id === 'tpl-pitch-deck')?.build();
    expect(pitchDeck?.pages).toHaveLength(5);
    expect(pitchDeck?.width).toBe(1920);
    expect(pitchDeck?.height).toBe(1080);

    const arabicCv = DESIGN_TEMPLATES.find((t) => t.id === 'tpl-arabic-rtl-cv')?.build();
    expect(arabicCv?.presetKind).toBe('cv');
    expect(arabicCv?.width).toBe(1240);
    expect(arabicCv?.height).toBe(1754);
    expect(
      arabicCv?.pages[0].elements.some((el) => el.kind === 'text' && el.dir === 'rtl'),
    ).toBe(true);

    const sticker = DESIGN_TEMPLATES.find((t) => t.id === 'tpl-sticker-pack')?.build();
    expect(sticker?.presetKind).toBe('sticker');
    expect(sticker?.pages[0].background.type).toBe('transparent');
  });

  it('applies declarative design operations cleanly and enforces 60-step Undo/Redo history', () => {
    const blank = createBlankProject('instagram');
    useDesignStore.getState().loadProjectFresh(blank);
    const firstPageId = blank.pages[0].id;

    // Apply page & element ops cleanly via pure reducer
    const addedEl = makeSampleShape('shp_test', 40, 60);
    const step1 = applyDesignOperationsToProject(blank, firstPageId, [
      { op: 'setProjectMeta', title: 'Campaign v2' },
      { op: 'addElement', pageId: firstPageId, element: addedEl },
      { op: 'alignElementsToCanvas', pageId: firstPageId, elementIds: ['shp_test'], align: 'centerX' },
    ]);
    expect(step1.project.title).toBe('Campaign v2');
    const aligned = step1.project.pages[0].elements.find((e) => e.id === 'shp_test');
    expect(aligned?.x).toBe(Math.round((1080 - 200) / 2));

    // Add + duplicate + delete pages
    const step2 = applyDesignOperationsToProject(step1.project, firstPageId, [
      { op: 'addPage', page: { name: 'Slide B' } },
    ]);
    expect(step2.project.pages).toHaveLength(2);
    expect(step2.project.pages[1].name).toBe('Slide B');

    // Test 60-step history cap on Zustand store
    const store = useDesignStore.getState();
    for (let i = 0; i < 65; i++) {
      store.applyDesignOperations([
        {
          op: 'setProjectMeta',
          title: `Revision ${i}`,
        },
      ]);
    }
    expect(useDesignStore.getState().past).toHaveLength(60);
    expect(useDesignStore.getState().project.title).toBe('Revision 64');
    expect(useDesignStore.getState().canUndo()).toBe(true);

    useDesignStore.getState().undo();
    expect(useDesignStore.getState().project.title).toBe('Revision 63');
    expect(useDesignStore.getState().canRedo()).toBe(true);

    useDesignStore.getState().redo();
    expect(useDesignStore.getState().project.title).toBe('Revision 64');
  });

  it('snaps dragged elements magnetically to canvas center and sibling edges', () => {
    const sibling = makeSampleShape('sib_1', 300, 200);
    // Propose near artboard vertical center (1000/2 = 500; element width=200 -> x=400)
    const centerSnap = computeSmartSnapGuides({
      movingIds: new Set(['moving_1']),
      proposedRect: { x: 396, y: 50, width: 200, height: 100 },
      siblings: [],
      canvasWidth: 1000,
      canvasHeight: 1000,
      threshold: 7,
      enabled: true,
    });
    expect(centerSnap.snappedX).toBe(400);
    expect(centerSnap.guides.some((g) => g.axis === 'x' && g.kind === 'center')).toBe(true);

    // Propose near sibling left edge x=300 and top edge y=200
    const siblingSnap = computeSmartSnapGuides({
      movingIds: new Set(['moving_1']),
      proposedRect: { x: 304, y: 196, width: 120, height: 80 },
      siblings: [sibling],
      canvasWidth: 1000,
      canvasHeight: 1000,
      threshold: 7,
      enabled: true,
    });
    expect(siblingSnap.snappedX).toBe(300);
    expect(siblingSnap.snappedY).toBe(200);
    expect(siblingSnap.guides.some((g) => g.kind === 'sibling')).toBe(true);
  });

  it('exports standalone SVG XML, valid Multi-Page PDF 1.4, and roundtrips .nldesign.json', async () => {
    const project = createBlankProject('cv');
    project.pages[0].elements.push(makeSampleShape('shp_a'), makeSampleText('txt_a', 'تصميم احترافي'));

    const svg = exportPageToSvgString(project.pages[0], project.width, project.height, false);
    expect(svg).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(svg).toContain(`viewBox="0 0 ${project.width} ${project.height}"`);
    expect(svg).toContain('direction="rtl"');
    expect(svg).toContain('تصميم احترافي');

    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdfBlob = buildPdfFromPageJpegs([
      {
        widthPx: 1240,
        heightPx: 1754,
        pixelWidth: 1240,
        pixelHeight: 1754,
        jpegBytes: fakeJpeg,
      },
      {
        widthPx: 1240,
        heightPx: 1754,
        pixelWidth: 1240,
        pixelHeight: 1754,
        jpegBytes: fakeJpeg,
      },
    ]);
    expect(pdfBlob.type).toBe('application/pdf');
    const pdfText = new TextDecoder('latin1').decode(await pdfBlob.arrayBuffer());
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText).toContain('/Count 2');
    expect(pdfText).toContain('/MediaBox [0 0 595.28 841.89]');
    expect(pdfText.trimEnd().endsWith('%%EOF')).toBe(true);

    const json = serializeDesignProjectJson(project);
    const restored = parseDesignProjectJson(json);
    expect(restored.id).toBe(project.id);
    expect(restored.width).toBe(1240);
    expect(restored.height).toBe(1754);
    expect(restored.pages).toHaveLength(1);
    expect(createDesignId('test')).toMatch(/^test_/);
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';
import * as aiBgEngine from '../../bgRe/aiBgEngine';
import {
  executeDesignAiEditCommand,
  generateAiBrandPalette,
  generateAiCvProject,
  generateAiDesignVisual,
  generateAiPresentationProject,
  rewriteDesignText,
  snapStudioImageDims,
} from '../designAiClient';

describe('NL Design Studio Part 2 — AI Presentations, CVs, Stickers, Palettes & AI Editor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useDesignStore.getState().loadProjectFresh(createBlankProject('presentation'));
  });

  it('generates editable multi-slide Arabic presentation and hydrates aiImagePrompt slots as data URLs', async () => {
    const pngBytes = new Uint8Array(128).fill(7);
    pngBytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/studio/design-ai')) {
        return new Response(
          JSON.stringify({
            ok: true,
            mode: 'generate_presentation',
            title: 'منصة الذكاء العربي',
            palette: ['#09090b', '#18181b', '#ffffff', '#f59e0b'],
            pages: [
              {
                id: 'ai_slide_1',
                name: 'الغلاف',
                background: { type: 'solid', color: '#09090b' },
                elements: [
                  {
                    id: 'txt_hero',
                    kind: 'text',
                    x: 120,
                    y: 180,
                    width: 820,
                    height: 180,
                    rotation: 0,
                    opacity: 1,
                    locked: false,
                    hidden: false,
                    text: 'مستقبل التصميم الذكي',
                    fontFamily: '"Cairo", sans-serif',
                    fontSize: 72,
                    fontWeight: 800,
                    italic: false,
                    underline: false,
                    color: '#ffffff',
                    align: 'right',
                    dir: 'rtl',
                    lineHeight: 1.2,
                    letterSpacing: 0,
                  },
                  {
                    id: 'img_slot_1',
                    kind: 'image',
                    x: 1020,
                    y: 160,
                    width: 760,
                    height: 760,
                    rotation: 0,
                    opacity: 1,
                    locked: false,
                    hidden: false,
                    src: '',
                    aiImagePrompt: 'minimalist dark glass 3d geometric sculpture',
                    fit: 'cover',
                    borderRadius: 24,
                  },
                ],
              },
              {
                id: 'ai_slide_2',
                name: 'الرؤية',
                background: { type: 'solid', color: '#18181b' },
                elements: [makeSampleText('txt_s2', 'أتمتة كاملة بالعربية')],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/studio/image')) {
        return new Response(pngBytes, {
          status: 200,
          headers: { 'Content-Type': 'image/png', 'X-Studio-Image-Tier': 'design_covers', 'X-Image-Seed': '42' },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const proj = await generateAiPresentationProject({
      topic: 'منصة الذكاء العربي',
      language: 'ar',
      slideCount: 4,
      themeMood: 'داكن فاخر',
      includeAiVisuals: true,
    });

    expect(proj.presetKind).toBe('presentation');
    expect(proj.width).toBe(1920);
    expect(proj.height).toBe(1080);
    expect(proj.pages).toHaveLength(2);
    const hydratedImg = proj.pages[0].elements.find((e) => e.kind === 'image');
    expect(hydratedImg?.kind).toBe('image');
    if (hydratedImg?.kind === 'image') {
      expect(hydratedImg.src.startsWith('data:image/png;base64,')).toBe(true);
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const imageCallArgs = fetchMock.mock.calls.find((c) => String(c[0]).endsWith('/studio/image'));
    const imagePayload = imageCallArgs?.[1]?.body
      ? (JSON.parse(String(imageCallArgs[1].body)) as { tier?: string; enhancePrompt?: boolean })
      : {};
    expect(imagePayload.tier).toBe('fast_nextgen');
    expect(imagePayload.enhancePrompt).toBe(false);
  });

  it('generates Arabic A4 CV project and supports Multi-Page PDF export', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          mode: 'generate_cv',
          title: 'سيرة نورالدين الذاتية',
          pages: [
            {
              id: 'cv_p1',
              name: 'CV Page 1',
              background: { type: 'solid', color: '#ffffff' },
              elements: [makeSampleText('cv_name', 'نورالدين المباركي')],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const cvProj = await generateAiCvProject({
      userDetailsText: 'نورالدين المباركي - مهندس برمجيات',
      language: 'ar',
      style: 'modern_minimal',
    });
    expect(cvProj.presetKind).toBe('cv');
    expect(cvProj.width).toBe(1240);
    expect(cvProj.height).toBe(1754);
    expect(cvProj.pages[0].elements[0].kind).toBe('text');

    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdf = buildPdfFromPageJpegs([
      {
        widthPx: cvProj.width,
        heightPx: cvProj.height,
        pixelWidth: 1240,
        pixelHeight: 1754,
        jpegBytes: fakeJpeg,
      },
    ]);
    const pdfStr = new TextDecoder('latin1').decode(await pdf.arrayBuffer());
    expect(pdfStr.startsWith('%PDF-1.4')).toBe(true);
  });

  it('generates AI transparent sticker by chaining /studio/image with BG RE cutout', async () => {
    const rawBytes = new Uint8Array(128).fill(7);
    const cutoutBlob = new Blob([new Uint8Array(128).fill(9)], { type: 'image/png' });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(rawBytes, {
        status: 200,
        headers: { 'Content-Type': 'image/png', 'X-Studio-Image-Tier': 'design_covers' },
      }),
    );
    const bgSpy = vi.spyOn(aiBgEngine, 'removeImageBackground').mockResolvedValueOnce({
      cutoutBlob,
      maskImageData: {} as ImageData,
      width: 1024,
      height: 1024,
      usedEngine: 'smart_local',
      didFallback: false,
    });

    const dims = snapStudioImageDims(1920, 1080);
    expect(dims).toEqual({ width: 1024, height: 576 });

    const res = await generateAiDesignVisual({
      prompt: 'golden crescent moon sticker',
      width: 1024,
      height: 1024,
      asSticker: true,
    });

    expect(bgSpy).toHaveBeenCalledTimes(1);
    expect(res.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('applies AI palette & auto-align cleanly with full Undo restoration, and runs edit_design commands', async () => {
    const proj = createBlankProject('presentation');
    proj.pages[0].elements.push(
      makeSampleShape('shp_bg_card', 20, 40),
      makeSampleText('txt_title', 'عنوان قابل للتعديل'),
    );
    useDesignStore.getState().loadProjectFresh(proj);
    const pageId = proj.pages[0].id;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : {};
      if (url.endsWith('/studio/design-ai') && parsedBody.mode === 'create_palette_and_fonts') {
        return new Response(
          JSON.stringify({
            ok: true,
            mode: 'create_palette_and_fonts',
            name: 'ليلي ذهبي',
            backgroundHex: '#09090b',
            surfaceHex: '#18181b',
            primaryTextHex: '#ffffff',
            mutedTextHex: '#d4d4d8',
            accentHex: '#f59e0b',
            headingFont: '"Cairo", sans-serif',
            bodyFont: '"Tajawal", sans-serif',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/studio/design-ai') && parsedBody.mode === 'rewrite_text') {
        return new Response(
          JSON.stringify({ ok: true, mode: 'rewrite_text', text: 'عنوان احترافي مكثف' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/studio/design-ai') && parsedBody.mode === 'edit_design') {
        return new Response(
          JSON.stringify({
            ok: true,
            mode: 'edit_design',
            replyArabic: 'تم تحديث الخلفية وتكبير العنوان ومحاذاة العناصر.',
            operations: [
              { op: 'set_background', background: { type: 'solid', color: '#0f172a' } },
              { op: 'update_element', elementId: 'txt_title', patch: { fontSize: 84, color: '#f8fafc' } },
              { op: 'auto_align_layout', paddingPx: 80 },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const pal = await generateAiBrandPalette('فخامة ليلية ذهبية');
    useDesignStore.getState().applyDesignOperations([
      { op: 'applyPalette', pageId, scope: 'project', palette: pal },
    ]);
    expect(useDesignStore.getState().project.pages[0].background.color).toBe('#09090b');

    useDesignStore.getState().undo();
    expect(useDesignStore.getState().project.pages[0].background.color).not.toBe('#09090b');

    const rewritten = await rewriteDesignText({
      text: 'عنوان قابل للتعديل',
      intent: 'punchy_headline',
    });
    expect(rewritten).toBe('عنوان احترافي مكثف');

    const activeState = useDesignStore.getState();
    const editRes = await executeDesignAiEditCommand({
      project: activeState.project,
      page: activeState.project.pages[0],
      command: 'اجعل الخلفية كحلية وكبّر العنوان ورتب المحاذاة',
      applyDesignOperations: activeState.applyDesignOperations,
    });
    expect(editRes.appliedCount).toBe(3);
    const updatedPage = useDesignStore.getState().project.pages[0];
    expect(updatedPage.background.color).toBe('#0f172a');
    const updatedTitle = updatedPage.elements.find((e) => e.id === 'txt_title');
    expect(updatedTitle?.kind === 'text' ? updatedTitle.fontSize : 0).toBe(84);
    expect(updatedTitle?.x).toBeGreaterThanOrEqual(80);

    // Full atomic Undo reverts all 3 AI edit operations in 1 step
    useDesignStore.getState().undo();
    const revertedTitle = useDesignStore.getState().project.pages[0].elements.find((e) => e.id === 'txt_title');
    expect(revertedTitle?.kind === 'text' ? revertedTitle.fontSize : 0).toBe(48);
  });

  it('keeps zero provider branding in Design UI and exposes stateless /studio/design-ai in worker.js', () => {
    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    expect(workerSrc).toContain('/studio/design-ai');
    expect(workerSrc).toContain('"Cache-Control": "no-store"');
    expect(workerSrc).toContain('generate_presentation');
    expect(workerSrc).toContain('generate_cv');
    expect(workerSrc).toContain('generate_poster');
    expect(workerSrc).toContain('create_palette_and_fonts');
    expect(workerSrc).toContain('rewrite_text');
    expect(workerSrc).toContain('edit_design');

    const designFiles = [
      'src/features/design/designAiClient.ts',
      'src/features/design/components/DesignAiStudioPanel.tsx',
      'src/features/design/components/DesignAiCommandDock.tsx',
      'src/features/design/components/DesignTopInspector.tsx',
      'src/features/design/components/DesignLeftRail.tsx',
      'src/features/design/DesignPage.tsx',
    ];
    for (const rel of designFiles) {
      const code = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      expect(code).not.toMatch(/\b(nvidia|mistral|kimi|groq|cloudflare|flux|rmbg|modnet)\b/i);
    }
  });
});
