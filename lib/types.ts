export type MediaKind = 'photo' | 'video';

export interface MediaAssetItem {
  id: string;
  filename: string;
  uri: string;
  localUri?: string;
  mediaType: MediaKind;
  fileSize: number;
  width: number;
  height: number;
  duration: number;
  creationTime: number;
  hash?: string;
}

export interface DuplicateGroup {
  id: string;
  hash: string;
  fileSize: number;
  mediaType: MediaKind;
  original: MediaAssetItem;
  duplicates: MediaAssetItem[];
  reclaimableBytes: number;
}

export interface ScanProgress {
  phase: 'permissions' | 'listing' | 'hashing' | 'done';
  processed: number;
  total: number;
  message: string;
}

export interface ScanResult {
  scannedAt: number;
  totalAssets: number;
  totalPhotos: number;
  totalVideos: number;
  duplicateGroups: DuplicateGroup[];
  largeVideos: MediaAssetItem[];
  reclaimableBytes: number;
  accessPrivileges: 'all' | 'limited' | 'none';
}

export interface ReviewQueueItem extends MediaAssetItem {
  addedAt: number;
  reason: 'duplicate' | 'large_video';
}

export interface HistoryBatch {
  id: string;
  createdAt: number;
  action: 'moved_to_review' | 'restored' | 'deleted_permanently';
  itemCount: number;
  totalBytes: number;
  itemIds: string[];
  undone?: boolean;
}
