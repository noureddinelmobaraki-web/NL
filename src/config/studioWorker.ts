/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zero-dependency Studio Cloudflare Worker base URL constant.
 * Extracted from `src/features/sub/audioChunker.ts` so callers that only need
 * the endpoint URL never pull `@breezystack/lamejs` (~165 KB) or `alignmentEngine.ts`
 * into the initial boot bundle or unrelated feature chunks.
 */

export const WORKER_STUDIO_BASE = 'https://broad-block-7bd7.nordinegb2018.workers.dev';
