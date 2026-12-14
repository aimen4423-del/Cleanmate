import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { Colors, formatBytes } from '../../constants/theme';
import { getHistoryBatches, restoreFromReviewQueue } from '../../lib/review-store';
import { HistoryBatch } from '../../lib/types';

export default function HistoryScreen() {
  const [batches, setBatches] = useState<HistoryBatch[]>([]);

  const load = useCallback(async () => {
    const data = await getHistoryBatches();
    setBatches(data);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const labelForAction = (action: HistoryBatch['action']) => {
    switch (action) {
      case 'moved_to_review':
        return 'نقل إلى مجلد المراجعة';
      case 'restored':
        return 'تراجع واستعادة';
      case 'deleted_permanently':
        return 'حذف نهائي مؤكد';
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>السجل والتراجع</Text>
        <Text style={styles.subtitle}>متابعة جميع عمليات النقل والحذف</Text>
      </View>

      <FlatList
        data={batches}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="time-outline" size={44} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>لا يوجد سجل عمليات بعد</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.rowTop}>
              <Text style={styles.dateText}>
                {new Date(item.createdAt).toLocaleString('ar-YE')}
              </Text>
              <Text style={styles.actionTitle}>{labelForAction(item.action)}</Text>
            </View>
            <Text style={styles.metaText}>
              {item.itemCount} ملف • {formatBytes(item.totalBytes)}
            </Text>
            {item.action === 'moved_to_review' && (
              <Pressable
                style={styles.undoBtn}
                onPress={async () => {
                  await restoreFromReviewQueue(item.itemIds);
                  await load();
                  Alert.alert('تم التراجع', 'أُعيدت الملفات من قائمة المراجعة.');
                }}
              >
                <Text style={styles.undoText}>تراجع عن النقل</Text>
              </Pressable>
            )}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 10 },
  title: { fontSize: 20, fontWeight: '800', color: Colors.textPrimary, textAlign: 'right' },
  subtitle: { fontSize: 12, color: Colors.textSecondary, textAlign: 'right', marginTop: 2 },
  listContent: { padding: 18, gap: 12 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    alignItems: 'flex-end',
    gap: 6,
  },
  rowTop: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  dateText: { fontSize: 11, color: Colors.textMuted },
  metaText: { fontSize: 12, color: Colors.textSecondary },
  undoBtn: {
    marginTop: 6,
    backgroundColor: Colors.successSoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  undoText: { color: Colors.success, fontSize: 12, fontWeight: '700' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: Colors.textSecondary },
});
