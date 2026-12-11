import type { CompressLevel, CompressOptions } from '../shared/types';

export type OptimizeRunner = (source: Uint8Array, args: Record<string, unknown>) => Promise<Uint8Array>;

export interface CompressResult {
  bytes: Uint8Array;
  original: number;
  reachedTarget?: boolean;
  appliedPpi?: number;
  appliedQuality?: number;
}

const BASE_OPTIMIZE_FLAGS = {
  preset: 'standard',
  discard_thumbnails: true,
  discard_alternate_images: true,
  discard_print_settings: true,
  remove_invalid_links: true,
  remove_unreferenced_dests: true,
  object_streams: true,
  lzw_to_flate: true,
  flate_unencoded: true,
  merge_fragments: true,
} as const;

export const COMPRESS_LEVELS: Record<Exclude<CompressLevel, 'target'>, Record<string, unknown>> = {
  lossless: {
    color: { downsample: false, compression: 'retain' },
    gray: { downsample: false, compression: 'retain' },
  },
  high: {
    color: { downsample: true, ppi: 200, above_ppi: 200, compression: 'jpeg', quality: 82 },
    gray: { downsample: true, ppi: 200, above_ppi: 200, compression: 'jpeg', quality: 82 },
  },
  medium: {
    color: { downsample: true, ppi: 144, above_ppi: 144, compression: 'jpeg', quality: 58 },
    gray: { downsample: true, ppi: 144, above_ppi: 144, compression: 'jpeg', quality: 58 },
  },
  low: {
    discard_tags: true,
    color: { downsample: true, ppi: 100, above_ppi: 100, compression: 'jpeg', quality: 40 },
    gray: { downsample: true, ppi: 100, above_ppi: 100, compression: 'jpeg', quality: 40 },
  },
  extreme: {
    discard_tags: true,
    color: { downsample: true, ppi: 72, above_ppi: 72, compression: 'jpeg', quality: 25 },
    gray: { downsample: true, ppi: 72, above_ppi: 72, compression: 'jpeg', quality: 25 },
  },
};

export const TARGET_LADDER: ReadonlyArray<{ ppi: number; quality: number; aggressive: boolean }> = [
  { ppi: 220, quality: 88, aggressive: false },
  { ppi: 180, quality: 78, aggressive: false },
  { ppi: 150, quality: 68, aggressive: false },
  { ppi: 130, quality: 58, aggressive: false },
  { ppi: 110, quality: 48, aggressive: true },
  { ppi: 96, quality: 40, aggressive: true },
  { ppi: 84, quality: 32, aggressive: true },
  { ppi: 72, quality: 26, aggressive: true },
  { ppi: 60, quality: 20, aggressive: true },
  { ppi: 48, quality: 15, aggressive: true },
];

function buildDiscardList(options: CompressOptions, includePrivateData: boolean): string[] {
  const list = [
    options.metadata && 'metadata',
    options.bookmarks && 'bookmarks',
    options.attachments && 'attachments',
    options.comments && 'comments',
    options.comments && 'form-fields',
    includePrivateData && 'private-data',
  ].filter(Boolean) as string[];
  return [...new Set(list)];
}

export async function optimizePdfBytes(
  source: Uint8Array,
  options: CompressOptions,
  runOptimize: OptimizeRunner,
): Promise<CompressResult> {
  if (!options || (options.level !== 'target' && !COMPRESS_LEVELS[options.level])) {
    throw new Error('Escolha um nível de compressão.');
  }

  if (options.level !== 'target') {
    const aggressive = options.level === 'low' || options.level === 'extreme';
    const discard = buildDiscardList(options, aggressive);
    let bytes = await runOptimize(source, {
      ...BASE_OPTIMIZE_FLAGS,
      ...COMPRESS_LEVELS[options.level],
      ...(discard.length ? { discard } : {}),
    });
    if (bytes.length >= source.length) bytes = source;
    return { bytes, original: source.length };
  }

  const targetMb = Number(options.targetMb);
  if (!Number.isFinite(targetMb) || targetMb < 0.05) {
    throw new Error('Informe um tamanho alvo válido em MB (mínimo 0,05 MB).');
  }
  const targetBytes = Math.floor(targetMb * 1024 * 1024);

  // Step 1: Try lossless first — if it already fits, preserve 100% quality.
  const losslessDiscard = buildDiscardList(options, false);
  const lossless = await runOptimize(source, {
    ...BASE_OPTIMIZE_FLAGS,
    ...COMPRESS_LEVELS.lossless,
    ...(losslessDiscard.length ? { discard: losslessDiscard } : {}),
  });
  let smallest = lossless.length < source.length ? lossless : source;
  if (smallest.length <= targetBytes) {
    return { bytes: smallest, original: source.length, reachedTarget: true };
  }

  // Step 2: Binary search along TARGET_LADDER for the highest quality step that fits <= targetBytes.
  let lo = 0;
  let hi = TARGET_LADDER.length - 1;
  let bestFit: { bytes: Uint8Array; ppi: number; quality: number } | undefined;
  let smallestInfo: { bytes: Uint8Array; ppi?: number; quality?: number } = { bytes: smallest };

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const step = TARGET_LADDER[mid]!;
    const discard = buildDiscardList(options, step.aggressive);
    const candidate = await runOptimize(source, {
      ...BASE_OPTIMIZE_FLAGS,
      ...(step.aggressive ? { discard_tags: true } : {}),
      color: { downsample: true, ppi: step.ppi, above_ppi: step.ppi, compression: 'jpeg', quality: step.quality },
      gray: { downsample: true, ppi: step.ppi, above_ppi: step.ppi, compression: 'jpeg', quality: step.quality },
      ...(discard.length ? { discard } : {}),
    });
    if (candidate.length < smallestInfo.bytes.length) {
      smallestInfo = { bytes: candidate, ppi: step.ppi, quality: step.quality };
    }
    if (candidate.length <= targetBytes) {
      bestFit = { bytes: candidate, ppi: step.ppi, quality: step.quality };
      hi = mid - 1; // Try higher quality (smaller index)
    } else {
      lo = mid + 1; // Need stronger compression (larger index)
    }
  }

  if (bestFit) {
    return {
      bytes: bestFit.bytes,
      original: source.length,
      reachedTarget: true,
      appliedPpi: bestFit.ppi,
      appliedQuality: bestFit.quality,
    };
  }

  return {
    bytes: smallestInfo.bytes,
    original: source.length,
    reachedTarget: false,
    appliedPpi: smallestInfo.ppi,
    appliedQuality: smallestInfo.quality,
  };
}

/**
 * Splits `pageCount` pages into contiguous parts whose byte size stays <= `limitBytes`,
 * using exponential probing + binary search per part to minimize PDF materializations.
 */
export async function splitPagesBySize(
  pageCount: number,
  limitBytes: number,
  renderRange: (start: number, endExclusive: number) => Promise<Uint8Array>,
  onProgress?: (part: number, coveredPages: number) => void,
): Promise<Uint8Array[]> {
  const parts: Uint8Array[] = [];
  let start = 0;
  let partNumber = 1;

  while (start < pageCount) {
    onProgress?.(partNumber, start + 1);
    let bestEnd = start + 1;
    let bestBytes = await renderRange(start, bestEnd);

    if (bestBytes.length <= limitBytes && bestEnd < pageCount) {
      // Exponentially grow range while under limit
      let step = 1;
      let upper = pageCount;
      while (bestEnd < pageCount) {
        const probe = Math.min(pageCount, bestEnd + step);
        const bytes = await renderRange(start, probe);
        if (bytes.length <= limitBytes) {
          bestEnd = probe;
          bestBytes = bytes;
          onProgress?.(partNumber, bestEnd);
          step *= 2;
        } else {
          upper = probe - 1;
          break;
        }
      }
      // Binary search exact boundary between bestEnd and upper
      let lo = bestEnd + 1;
      let hi = upper;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const bytes = await renderRange(start, mid);
        if (bytes.length <= limitBytes) {
          bestEnd = mid;
          bestBytes = bytes;
          onProgress?.(partNumber, bestEnd);
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
    }

    parts.push(bestBytes);
    start = bestEnd;
    partNumber++;
  }

  return parts;
}
