import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { Colors, formatBytes } from '../../constants/theme';
import {
  getLatestScan,
  getReviewQueue,
  moveToReviewQueue,
  permanentlyDeleteFromReview,
  restoreFromReviewQueue,
  setLatestScan,
} from '../../lib/review-store';
import { MediaAssetItem, ReviewQueueItem, ScanResult } from '../../lib/types';

export default function ReviewScreen() {
  const [tab, setTab] = useState<'duplicates' | 'large' | 'queue'>('duplicates');
  const [scanResult, setScanResult] = useState<ScanResult | null>(() => getLatestScan());
  const [queue, setQueue] = useState<ReviewQueueItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    const latest = getLatestScan();
    setScanResult(latest);
    const q = await getReviewQueue();
    setQueue(q);

    if (latest) {
      const autoSelected = new Set<string>();
      for (const group of latest.duplicateGroups) {
        for (const dup of group.duplicates) {
          autoSelected.add(dup.id);
        }
      }
      setSelectedIds(autoSelected);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleMoveSelectedDuplicates = async () => {
    if (!scanResult) return;
    const allDuplicates: MediaAssetItem[] = [];
    for (const g of scanResult.duplicateGroups) {
      for (const d of g.duplicates) {
        if (selectedIds.has(d.id)) {
          allDuplicates.push(d);
        }
      }
    }

    if (allDuplicates.length === 0) {
      Alert.alert('لا توجد ملفات محددة', 'اختر ملفاً مكرراً واحداً على الأقل لنقله إلى المراجعة.');
      return;
    }

    const updatedQueue = await moveToReviewQueue(allDuplicates, 'duplicate');
    setQueue(updatedQueue);

    const movedSet = new Set(allDuplicates.map((x) => x.id));
    const updatedGroups = scanResult.duplicateGroups
      .map((g) => ({
        ...g,
        duplicates: g.duplicates.filter((d) => !movedSet.has(d.id)),
      }))
      .filter((g) => g.duplicates.length > 0);

    const nextScan = {
      ...scanResult,
      duplicateGroups: updatedGroups,
      reclaimableBytes: updatedGroups.reduce((s, g) => s + g.reclaimableBytes, 0),
    };
    setLatestScan(nextScan);
    setScanResult(nextScan);
    setTab('queue');
    Alert.alert('تم النقل بأمان', `تم نقل ${allDuplicates.length} ملف إلى مجلد المراجعة.`);
  };

  const handleConfirmDeleteAllQueue = () => {
    if (queue.length === 0) return;
    const totalSize = queue.reduce((s, x) => s + x.fileSize, 0);

    Alert.alert(
      'تأكيد الحذف النهائي',
      `سيتم حذف ${queue.length} ملف (${formatBytes(totalSize)}) نهائياً من الجهاز. هل أنت متأكد؟`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف نهائي',
          style: 'destructive',
          onPress: async () => {
            try {
              const ids = queue.map((q) => q.id);
              const res = await permanentlyDeleteFromReview(ids);
              setQueue(res.remainingQueue);
              Alert.alert('تم الحذف', `تم حذف ${res.deletedCount} ملف وتوفير المساحة بنجاح.`);
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              Alert.alert('تعذر الحذف', msg);
            }
          },
        },
      ]
    );
  };

  const handleRestoreItem = async (id: string) => {
    const remaining = await restoreFromReviewQueue([id]);
    setQueue(remaining);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>مراجعة الملفات</Text>
        <Text style={styles.subtitle}>لا يتم حذف أي ملف إلا بعد تأكيدك النهائي</Text>
      </View>

      {/* Sub-tabs */}
      <View style={styles.segmentRow}>
        <Pressable
          style={[styles.segmentBtn, tab === 'duplicates' && styles.segmentBtnActive]}
          onPress={() => setTab('duplicates')}
        >
          <Text style={[styles.segmentText, tab === 'duplicates' && styles.segmentTextActive]}>
            المكررات ({scanResult?.duplicateGroups.length || 0})
          </Text>
        </Pressable>

        <Pressable
          style={[styles.segmentBtn, tab === 'large' && styles.segmentBtnActive]}
          onPress={() => setTab('large')}
        >
          <Text style={[styles.segmentText, tab === 'large' && styles.segmentTextActive]}>
            فيديوهات كبيرة ({scanResult?.largeVideos.length || 0})
          </Text>
        </Pressable>

        <Pressable
          style={[styles.segmentBtn, tab === 'queue' && styles.segmentBtnActive]}
          onPress={() => setTab('queue')}
        >
          <Text style={[styles.segmentText, tab === 'queue' && styles.segmentTextActive]}>
            مجلد المراجعة ({queue.length})
          </Text>
        </Pressable>
      </View>

      {tab === 'duplicates' && (
        <View style={styles.flexOne}>
          <FlatList
            data={scanResult?.duplicateGroups || []}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="checkmark-done-circle-outline" size={44} color={Colors.success} />
                <Text style={styles.emptyTitle}>لا توجد تكرارات حالياً</Text>
                <Text style={styles.emptySub}>شغّل "فحص شامل للجوال" من الرئيسية للبحث عن التكرارات.</Text>
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.groupCard}>
                <View style={styles.groupHeader}>
                  <Text style={styles.groupSize}>{formatBytes(item.fileSize)} للنسخة</Text>
                  <Text style={styles.groupTitle}>
                    {item.mediaType === 'photo' ? 'صور متطابقة' : 'فيديوهات متطابقة'} ({item.duplicates.length + 1})
                  </Text>
                </View>

                {/* Original kept */}
                <View style={styles.itemRow}>
                  <Image source={{ uri: item.original.uri }} style={styles.thumb} />
                  <View style={styles.itemMeta}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {item.original.filename}
                    </Text>
                    <Text style={styles.keptBadge}>النسخة الأصلية (تُحفظ)</Text>
                  </View>
                </View>

                {/* Duplicates */}
                {item.duplicates.map((dup) => {
                  const checked = selectedIds.has(dup.id);
                  return (
                    <Pressable
                      key={dup.id}
                      style={styles.itemRow}
                      onPress={() => toggleSelect(dup.id)}
                    >
                      <Image source={{ uri: dup.uri }} style={styles.thumb} />
                      <View style={styles.itemMeta}>
                        <Text style={styles.itemName} numberOfLines={1}>
                          {dup.filename}
                        </Text>
                        <Text style={styles.dupSub}>نسخة مكررة • {formatBytes(dup.fileSize)}</Text>
                      </View>
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={checked ? Colors.primary : Colors.textMuted}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )}
          />

          {(scanResult?.duplicateGroups.length || 0) > 0 && (
            <View style={styles.footerBar}>
              <Pressable style={styles.primaryFooterBtn} onPress={handleMoveSelectedDuplicates}>
                <Text style={styles.footerBtnText}>نقل المحدد إلى مجلد المراجعة</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {tab === 'large' && (
        <FlatList
          data={scanResult?.largeVideos || []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="videocam-outline" size={44} color={Colors.textMuted} />
              <Text style={styles.emptyTitle}>لا توجد فيديوهات كبيرة (أكبر من 25 MB)</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.groupCard}>
              <View style={styles.itemRow}>
                <Image source={{ uri: item.uri }} style={styles.thumb} />
                <View style={styles.itemMeta}>
                  <Text style={styles.itemName} numberOfLines={1}>
                    {item.filename}
                  </Text>
                  <Text style={styles.dupSub}>{formatBytes(item.fileSize)}</Text>
                </View>
                <Pressable
                  style={styles.miniActionBtn}
                  onPress={async () => {
                    const updated = await moveToReviewQueue([item], 'large_video');
                    setQueue(updated);
                    Alert.alert('تم النقل', 'أُضيف الفيديو إلى مجلد المراجعة.');
                  }}
                >
                  <Text style={styles.miniActionText}>للمراجعة</Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      )}

      {tab === 'queue' && (
        <View style={styles.flexOne}>
          <FlatList
            data={queue}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="folder-open-outline" size={44} color={Colors.textMuted} />
                <Text style={styles.emptyTitle}>مجلد المراجعة فارغ</Text>
                <Text style={styles.emptySub}>الملفات المنقولة للمراجعة ستظهر هنا قبل حذفها نهائياً.</Text>
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.groupCard}>
                <View style={styles.itemRow}>
                  <Image source={{ uri: item.uri }} style={styles.thumb} />
                  <View style={styles.itemMeta}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {item.filename}
                    </Text>
                    <Text style={styles.dupSub}>{formatBytes(item.fileSize)}</Text>
                  </View>
                  <Pressable
                    style={styles.restoreBtn}
                    onPress={() => handleRestoreItem(item.id)}
                  >
                    <Text style={styles.restoreBtnText}>تراجع</Text>
                  </Pressable>
                </View>
              </View>
            )}
          />

          {queue.length > 0 && (
            <View style={styles.footerBar}>
              <Pressable style={styles.dangerFooterBtn} onPress={handleConfirmDeleteAllQueue}>
                <Text style={styles.footerBtnText}>
                  حذف نهائي للملفات ({queue.length})
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  flexOne: { flex: 1 },
  header: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 10 },
  title: { fontSize: 20, fontWeight: '800', color: Colors.textPrimary, textAlign: 'right' },
  subtitle: { fontSize: 12, color: Colors.textSecondary, textAlign: 'right', marginTop: 2 },
  segmentRow: {
    flexDirection: 'row-reverse',
    gap: 8,
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  segmentBtn: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 9,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  segmentText: { fontSize: 12, color: Colors.textSecondary, fontWeight: '600' },
  segmentTextActive: { color: Colors.primary, fontWeight: '700' },
  listContent: { padding: 18, paddingBottom: 90, gap: 12 },
  groupCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    gap: 10,
  },
  groupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  groupTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  groupSize: { fontSize: 12, color: Colors.primary, fontWeight: '600' },
  itemRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
  },
  thumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: Colors.surfaceElevated },
  itemMeta: { flex: 1, alignItems: 'flex-end' },
  itemName: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  keptBadge: { fontSize: 11, color: Colors.success, marginTop: 2 },
  dupSub: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  miniActionBtn: {
    backgroundColor: Colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  miniActionText: { color: Colors.primary, fontSize: 12, fontWeight: '700' },
  restoreBtn: {
    backgroundColor: Colors.successSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  restoreBtnText: { color: Colors.success, fontSize: 12, fontWeight: '700' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  emptySub: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 24 },
  footerBar: {
    padding: 14,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  primaryFooterBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  dangerFooterBtn: {
    backgroundColor: Colors.danger,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  footerBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
