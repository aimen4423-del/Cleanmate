import AsyncStorage from '@react-native-async-storage/async-storage';
import * as MediaLibrary from 'expo-media-library';
import { HistoryBatch, MediaAssetItem, ReviewQueueItem, ScanResult } from './types';

const REVIEW_QUEUE_KEY = '@cleanmate/review_queue_v1';
const HISTORY_KEY = '@cleanmate/history_batches_v1';
const REVIEW_ALBUM_NAME = 'CleanMate_Review';

let latestScanCache: ScanResult | null = null;

export function setLatestScan(result: ScanResult | null) {
  latestScanCache = result;
}

export function getLatestScan(): ScanResult | null {
  return latestScanCache;
}

export async function getReviewQueue(): Promise<ReviewQueueItem[]> {
  const raw = await AsyncStorage.getItem(REVIEW_QUEUE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as ReviewQueueItem[];
  } catch {
    return [];
  }
}

export async function getHistoryBatches(): Promise<HistoryBatch[]> {
  const raw = await AsyncStorage.getItem(HISTORY_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as HistoryBatch[];
  } catch {
    return [];
  }
}

async function appendHistory(batch: HistoryBatch) {
  const history = await getHistoryBatches();
  const updated = [batch, ...history].slice(0, 50);
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
}

export async function moveToReviewQueue(
  items: MediaAssetItem[],
  reason: 'duplicate' | 'large_video'
): Promise<ReviewQueueItem[]> {
  if (items.length === 0) return getReviewQueue();

  // محاولة نقل نسخة/مرجع إلى ألبوم المراجعة على الجهاز بشكل غير مدمر
  try {
    const existingAlbum = await MediaLibrary.getAlbumAsync(REVIEW_ALBUM_NAME);
    const assetIds = items.map((i) => i.id);
    if (existingAlbum) {
      await MediaLibrary.addAssetsToAlbumAsync(assetIds, existingAlbum, false);
    } else if (assetIds.length > 0) {
      const created = await MediaLibrary.createAlbumAsync(REVIEW_ALBUM_NAME, assetIds[0], false);
      if (assetIds.length > 1) {
        await MediaLibrary.addAssetsToAlbumAsync(assetIds.slice(1), created, false);
      }
    }
  } catch {
    // حتى لو منع النظام النقل بين الألبومات في Android 11+، نحفظها في قائمة المراجعة الداخلية بأمان
  }

  const current = await getReviewQueue();
  const existingIds = new Set(current.map((c) => c.id));
  const now = Date.now();
  const additions: ReviewQueueItem[] = items
    .filter((i) => !existingIds.has(i.id))
    .map((i) => ({ ...i, addedAt: now, reason }));

  const nextQueue = [...additions, ...current];
  await AsyncStorage.setItem(REVIEW_QUEUE_KEY, JSON.stringify(nextQueue));

  if (additions.length > 0) {
    await appendHistory({
      id: `batch_${now}`,
      createdAt: now,
      action: 'moved_to_review',
      itemCount: additions.length,
      totalBytes: additions.reduce((s, x) => s + x.fileSize, 0),
      itemIds: additions.map((x) => x.id),
    });
  }

  return nextQueue;
}

export async function restoreFromReviewQueue(itemIds: string[]): Promise<ReviewQueueItem[]> {
  const idSet = new Set(itemIds);
  const current = await getReviewQueue();
  const restored = current.filter((i) => idSet.has(i.id));
  const remaining = current.filter((i) => !idSet.has(i.id));

  await AsyncStorage.setItem(REVIEW_QUEUE_KEY, JSON.stringify(remaining));

  if (restored.length > 0) {
    await appendHistory({
      id: `restore_${Date.now()}`,
      createdAt: Date.now(),
      action: 'restored',
      itemCount: restored.length,
      totalBytes: restored.reduce((s, x) => s + x.fileSize, 0),
      itemIds: restored.map((x) => x.id),
    });
  }

  return remaining;
}

export async function permanentlyDeleteFromReview(itemIds: string[]): Promise<{
  deletedCount: number;
  remainingQueue: ReviewQueueItem[];
}> {
  if (itemIds.length === 0) {
    return { deletedCount: 0, remainingQueue: await getReviewQueue() };
  }

  const success = await MediaLibrary.deleteAssetsAsync(itemIds);
  if (!success) {
    throw new Error('لم يوافق المستخدم على الحذف النهائي أو تعذر حذف الملفات.');
  }

  const idSet = new Set(itemIds);
  const current = await getReviewQueue();
  const deletedItems = current.filter((i) => idSet.has(i.id));
  const remaining = current.filter((i) => !idSet.has(i.id));

  await AsyncStorage.setItem(REVIEW_QUEUE_KEY, JSON.stringify(remaining));

  await appendHistory({
    id: `del_${Date.now()}`,
    createdAt: Date.now(),
    action: 'deleted_permanently',
    itemCount: deletedItems.length || itemIds.length,
    totalBytes: deletedItems.reduce((s, x) => s + x.fileSize, 0),
    itemIds,
  });

  return { deletedCount: itemIds.length, remainingQueue: remaining };
}
