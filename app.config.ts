
import * as MediaLibrary from 'expo-media-library';
import { File } from 'expo-file-system';
import * as LegacyFS from 'expo-file-system/legacy';
import * as Crypto from 'expo-crypto';
import { DuplicateGroup, MediaAssetItem, MediaKind, ScanProgress, ScanResult } from './types';

export interface PermissionCheckResult {
  ok: boolean;
  accessPrivileges: 'all' | 'limited' | 'none';
  errorMessage?: string;
}

const LARGE_VIDEO_THRESHOLD_BYTES = 25 * 1024 * 1024; // 25 MB

export async function requestMediaPermissions(): Promise<PermissionCheckResult> {
  try {
    const isAvailable = await MediaLibrary.isAvailableAsync();
    if (!isAvailable) {
      return {
        ok: false,
        accessPrivileges: 'none',
        errorMessage: 'مكتبة الوسائط غير متاحة في هذه البيئة.',
      };
    }

    const current = await MediaLibrary.getPermissionsAsync(false, ['photo', 'video']);
    if (current.granted || current.accessPrivileges === 'limited') {
      return {
        ok: true,
        accessPrivileges: current.accessPrivileges === 'limited' ? 'limited' : 'all',
      };
    }

    const requested = await MediaLibrary.requestPermissionsAsync(false, ['photo', 'video']);
    if (requested.granted || requested.accessPrivileges === 'limited') {
      return {
        ok: true,
        accessPrivileges: requested.accessPrivileges === 'limited' ? 'limited' : 'all',
      };
    }

    return {
      ok: false,
      accessPrivileges: 'none',
      errorMessage: 'تم رفض صلاحية الوصول للصور والفيديوهات.',
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      accessPrivileges: 'none',
      errorMessage: `خطأ تقني في الصلاحيات: ${detail}`,
    };
  }
}

async function readFileSizeSafe(uris: string[]): Promise<number> {
  for (const uri of uris) {
    if (!uri) continue;
    try {
      const f = new File(uri);
      if (typeof f.size === 'number' && f.size > 0) {
        return f.size;
      }
    } catch {
      // نجرب الطريقة الاحتياطية أدناه
    }
    try {
      const info = await LegacyFS.getInfoAsync(uri);
      if (info.exists && typeof info.size === 'number' && info.size > 0) {
        return info.size;
      }
    } catch {
      // نتابع للمسار التالي
    }
  }
  return 0;
}

async function resolveAssetDetails(asset: MediaLibrary.Asset): Promise<MediaAssetItem> {
  let localUri = asset.uri;

  try {
    const info = await MediaLibrary.getAssetInfoAsync(asset.id, {
      shouldDownloadFromNetwork: false,
    });
    if (info.localUri) {
      localUri = info.localUri;
    }
  } catch {
    // نتابع بالـ uri الأساسي
  }

  const fileSize = await readFileSizeSafe([localUri, asset.uri]);
  const mediaType: MediaKind =
    asset.mediaType === MediaLibrary.MediaType.video ? 'video' : 'photo';

  return {
    id: asset.id,
    filename: asset.filename || `file_${asset.id}`,
    uri: asset.uri,
    localUri,
    mediaType,
    fileSize,
    width: asset.width,
    height: asset.height,
    duration: asset.duration || 0,
    creationTime: asset.creationTime || 0,
  };
}

async function computeContentFingerprint(item: MediaAssetItem): Promise<string> {
  const candidates = [item.localUri || '', item.uri];
  for (const targetUri of candidates) {
    if (!targetUri) continue;
    try {
      const info = await LegacyFS.getInfoAsync(targetUri, { md5: true } as any);
      if (info.exists && (info as any).md5) {
        return (info as any).md5 as string;
      }
    } catch {
      // fallback
    }
    try {
      if (item.fileSize > 0 && item.fileSize <= 8 * 1024 * 1024) {
        const base64 = await LegacyFS.readAsStringAsync(targetUri, {
          encoding: LegacyFS.EncodingType.Base64,
        });
        return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, base64);
      }
    } catch {
      // fallback
    }
  }

  return `${item.mediaType}_${item.fileSize}_${item.width}x${item.height}_${Math.round(item.duration)}`;
}

export async function scanDeviceMedia(
  onProgress?: (progress: ScanProgress) => void,
  mode: 'all' | 'photos' | 'videos' = 'all'
): Promise<ScanResult> {
  onProgress?.({
    phase: 'permissions',
    processed: 0,
    total: 0,
    message: 'جاري التحقق من صلاحيات مكتبة الوسائط...',
  });

  const perm = await requestMediaPermissions();
  if (!perm.ok) {
    throw new Error(perm.errorMessage || 'تعذر الحصول على صلاحية الوصول للوسائط.');
  }

  const mediaTypes =
    mode === 'photos'
      ? [MediaLibrary.MediaType.photo]
      : mode === 'videos'
      ? [MediaLibrary.MediaType.video]
      : [MediaLibrary.MediaType.photo, MediaLibrary.MediaType.video];

  const rawAssets: MediaLibrary.Asset[] = [];
  let hasNextPage = true;
  let after: string | undefined = undefined;
  let totalCount = 0;

  while (hasNextPage) {
    const page = await MediaLibrary.getAssetsAsync({
      mediaType: mediaTypes,
      first: 100,
      after,
      sortBy: [[MediaLibrary.SortBy.creationTime, false]],
    });

    totalCount = page.totalCount || rawAssets.length + page.assets.length;
    rawAssets.push(...page.assets);
    hasNextPage = page.hasNextPage;
    after = page.endCursor;

    onProgress?.({
      phase: 'listing',
      processed: rawAssets.length,
      total: totalCount,
      message: `تم فهرسة ${rawAssets.length} من ${totalCount} ملف...`,
    });

    if (rawAssets.length >= 5000) break;
  }

  const detailedItems: MediaAssetItem[] = [];
  const BATCH_SIZE = 15;
  for (let i = 0; i < rawAssets.length; i += BATCH_SIZE) {
    const slice = rawAssets.slice(i, i + BATCH_SIZE);
    const resolved = await Promise.all(slice.map(resolveAssetDetails));
    detailedItems.push(...resolved);

    onProgress?.({
      phase: 'hashing',
      processed: detailedItems.length,
      total: rawAssets.length,
      message: `جاري تحليل الأحجام والبصمات (${detailedItems.length}/${rawAssets.length})...`,
    });
  }

  const sizedCount = detailedItems.filter((i) => i.fileSize > 0).length;

  // تجميع حسب الحجم والنوع والأبعاد
  const sizeBuckets = new Map<string, MediaAssetItem[]>();
  for (const item of detailedItems) {
    if (item.fileSize <= 0) continue;
    const key = `${item.mediaType}:${item.fileSize}:${item.width}x${item.height}`;
    const bucket = sizeBuckets.get(key) || [];
    bucket.push(item);
    sizeBuckets.set(key, bucket);
  }

  const duplicateGroups: DuplicateGroup[] = [];
  for (const bucket of sizeBuckets.values()) {
    if (bucket.length < 2) continue;

    const hashMap = new Map<string, MediaAssetItem[]>();
    for (const candidate of bucket) {
      const hash = await computeContentFingerprint(candidate);
      candidate.hash = hash;
      const list = hashMap.get(hash) || [];
      list.push(candidate);
      hashMap.set(hash, list);
    }

    for (const [hash, matched] of hashMap.entries()) {
      if (matched.length < 2) continue;
      const sorted = [...matched].sort((a, b) => b.creationTime - a.creationTime);
      const [original, ...duplicates] = sorted;
      const reclaimableBytes = duplicates.reduce((sum, d) => sum + d.fileSize, 0);

      duplicateGroups.push({
        id: `dup_${hash.slice(0, 12)}_${original.id}`,
        hash,
        fileSize: original.fileSize,
        mediaType: original.mediaType,
        original,
        duplicates,
        reclaimableBytes,
      });
    }
  }

  duplicateGroups.sort((a, b) => b.reclaimableBytes - a.reclaimableBytes);

  const largeVideos = detailedItems
    .filter((item) => item.mediaType === 'video' && item.fileSize >= LARGE_VIDEO_THRESHOLD_BYTES)
    .sort((a, b) => b.fileSize - a.fileSize);

  const totalPhotos = detailedItems.filter((i) => i.mediaType === 'photo').length;
  const totalVideos = detailedItems.filter((i) => i.mediaType === 'video').length;
  const reclaimableBytes = duplicateGroups.reduce((sum, g) => sum + g.reclaimableBytes, 0);

  if (sizedCount === 0 && detailedItems.length > 0) {
    throw new Error(
      `تم فهرسة ${detailedItems.length} ملف، لكن النظام لم يرجع حجم أي ملف (URI مثال: ${detailedItems[0]?.localUri || detailedItems[0]?.uri}).`
    );
  }

  onProgress?.({
    phase: 'done',
    processed: detailedItems.length,
    total: detailedItems.length,
    message: 'اكتمل الفحص بنجاح',
  });

  return {
    scannedAt: Date.now(),
    totalAssets: detailedItems.length,
    totalPhotos,
    totalVideos,
    duplicateGroups,
    largeVideos,
    reclaimableBytes,
    accessPrivileges: perm.accessPrivileges,
  };
}
