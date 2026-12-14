import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Colors, formatBytes } from '../../constants/theme';
import { scanDeviceMedia } from '../../lib/real-file-service';
import { getLatestScan, getReviewQueue, setLatestScan } from '../../lib/review-store';
import { ScanProgress, ScanResult } from '../../lib/types';

export default function HomeScreen() {
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(() => getLatestScan());
  const [reviewCount, setReviewCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setScanResult(getLatestScan());
      getReviewQueue().then((q) => setReviewCount(q.length));
    }, [])
  );

  const handleScan = async (mode: 'all' | 'photos' | 'videos' = 'all') => {
    if (scanning) return;
    setScanning(true);
    setProgress({
      phase: 'permissions',
      processed: 0,
      total: 0,
      message: 'جاري بدء الفحص...',
    });

    try {
      const result = await scanDeviceMedia((p) => setProgress(p), mode);
      setLatestScan(result);
      setScanResult(result);

      if (result.duplicateGroups.length > 0 || result.largeVideos.length > 0) {
        Alert.alert(
          'اكتمل الفحص بنجاح',
          `تم فحص ${result.totalAssets} ملف. تم العثور على ${result.duplicateGroups.length} مجموعة مكررة (${formatBytes(result.reclaimableBytes)}) و ${result.largeVideos.length} فيديو كبير.`,
          [
            { text: 'مراجعة النتائج', onPress: () => router.push('/(tabs)/review') },
            { text: 'حسناً', style: 'cancel' },
          ]
        );
      } else {
        Alert.alert(
          'جهازك نظيف!',
          `تم فحص ${result.totalAssets} ملف ولم يتم العثور على تكرارات مطابقة.`
        );
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      Alert.alert(
        'تعذر إتمام الفحص',
        detail,
        [
          { text: 'فتح إعدادات التطبيق', onPress: () => Linking.openSettings() },
          { text: 'إغلاق', style: 'cancel' },
        ]
      );
    } finally {
      setScanning(false);
    }
  };

  const duplicateCount = scanResult
    ? scanResult.duplicateGroups.reduce((sum, g) => sum + g.duplicates.length, 0)
    : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.logoBadge}>
            <Ionicons name="sparkles" size={22} color={Colors.primary} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.brandTitle}>CleanMate</Text>
            <Text style={styles.brandSubtitle}>منظم الملفات الآمن</Text>
          </View>
        </View>

        {/* Hero */}
        <View style={styles.heroCard}>
          <Text style={styles.heroTitle}>ملفاتك تحت السيطرة</Text>
          <Text style={styles.heroDesc}>
            اكشف التكرارات، رتب ملفاتك، وراجع كل تغيير قبل تنفيذه.
          </Text>

          <Pressable
            style={({ pressed }) => [
              styles.scanButton,
              pressed && styles.scanButtonPressed,
              scanning && styles.scanButtonDisabled,
            ]}
            onPress={() => handleScan('all')}
            disabled={scanning}
          >
            {scanning ? (
              <View style={styles.scanningRow}>
                <ActivityIndicator color="#FFFFFF" size="small" />
                <Text style={styles.scanButtonText}>
                  {progress?.message || 'جاري الفحص...'}
                </Text>
              </View>
            ) : (
              <Text style={styles.scanButtonText}>فحص شامل للجوال</Text>
            )}
          </Pressable>

          <Text style={styles.scanCaption}>
            صور وفيديوهات الجهاز — لا حذف قبل اختيارك وتأكيدك
          </Text>
        </View>

        {/* Stats Row */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Ionicons name="images-outline" size={20} color={Colors.textSecondary} />
            <Text style={styles.statValue}>
              {scanResult ? scanResult.totalAssets : '--'}
            </Text>
            <Text style={styles.statLabel}>إجمالي الملفات</Text>
          </View>

          <View style={styles.statCard}>
            <Ionicons name="copy-outline" size={20} color={Colors.primary} />
            <Text style={styles.statValue}>{scanResult ? duplicateCount : '--'}</Text>
            <Text style={styles.statLabel}>تكرارات</Text>
          </View>

          <View style={styles.statCard}>
            <Ionicons name="trending-up-outline" size={20} color={Colors.success} />
            <Text style={styles.statValue}>
              {scanResult ? formatBytes(scanResult.reclaimableBytes) : '--'}
            </Text>
            <Text style={styles.statLabel}>مساحة قابلة للتوفير</Text>
          </View>
        </View>

        {/* Safety Guarantees */}
        <View style={styles.guaranteesCard}>
          <View style={styles.guaranteeRow}>
            <View style={styles.checkCircle}>
              <Ionicons name="checkmark" size={16} color={Colors.success} />
            </View>
            <View style={styles.guaranteeText}>
              <Text style={styles.guaranteeTitle}>لا رفع للسحابة</Text>
              <Text style={styles.guaranteeSub}>المعالجة تتم بالكامل على جهازك</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.guaranteeRow}>
            <View style={styles.checkCircle}>
              <Ionicons name="checkmark" size={16} color={Colors.success} />
            </View>
            <View style={styles.guaranteeText}>
              <Text style={styles.guaranteeTitle}>الحذف غير المباشر</Text>
              <Text style={styles.guaranteeSub}>المكررات تذهب إلى مجلد مراجعة أولاً</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.guaranteeRow}>
            <View style={styles.checkCircle}>
              <Ionicons name="checkmark" size={16} color={Colors.success} />
            </View>
            <View style={styles.guaranteeText}>
              <Text style={styles.guaranteeTitle}>تراجع متاح</Text>
              <Text style={styles.guaranteeSub}>سجل مؤقت لكل عملية نقل</Text>
            </View>
          </View>
        </View>

        {/* Quick Actions */}
        <Text style={styles.sectionTitle}>الإجراءات السريعة</Text>
        <View style={styles.actionsRow}>
          <Pressable
            style={styles.actionCard}
            onPress={() => handleScan('photos')}
            disabled={scanning}
          >
            <Ionicons name="search-outline" size={22} color={Colors.primary} />
            <Text style={styles.actionTitle}>فحص الصور</Text>
            <Text style={styles.actionSub}>كشف الصور المتطابقة</Text>
          </Pressable>

          <Pressable
            style={styles.actionCard}
            onPress={() => router.push('/(tabs)/review')}
          >
            <Ionicons name="folder-open-outline" size={22} color={Colors.success} />
            <Text style={styles.actionTitle}>مجلد المراجعة</Text>
            <Text style={styles.actionSub}>{reviewCount} ملف بانتظار التأكيد</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    padding: 18,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 24,
  },
  logoBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  headerTextWrap: {
    flex: 1,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  brandSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  heroCard: {
    marginBottom: 20,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'right',
    marginBottom: 6,
  },
  heroDesc: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'right',
    lineHeight: 21,
    marginBottom: 18,
  },
  scanButton: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanButtonPressed: {
    backgroundColor: Colors.primaryPressed,
  },
  scanButtonDisabled: {
    opacity: 0.85,
  },
  scanningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scanButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  scanCaption: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 10,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 4,
  },
  statLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  guaranteesCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    marginBottom: 22,
  },
  guaranteeRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  checkCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guaranteeText: {
    flex: 1,
  },
  guaranteeTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'right',
  },
  guaranteeSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'right',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'right',
    marginBottom: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  actionCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    alignItems: 'flex-end',
    gap: 6,
  },
  actionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  actionSub: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
});
