import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  Alert,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { supabase } from '../../lib/supabase';
import { Colors } from '../../constants/colors';

const API_URL = process.env.EXPO_PUBLIC_API_URL as string;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ScanResult = {
  success: boolean;
  message?: string;
  deal?: { title: string; discount_value: number; deal_type: string };
  student?: { full_name: string };
};

function formatDiscount(deal: ScanResult['deal']): string {
  if (!deal) return '';
  switch (deal.deal_type) {
    case 'percent_off': return `${deal.discount_value}% OFF`;
    case 'fixed_amount': return `$${deal.discount_value} OFF`;
    case 'bogo': return 'BOGO';
    case 'free_item': return 'FREE ITEM';
    default: return 'DEAL';
  }
}

export default function ScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);

  async function handleBarcodeScan({ data }: { data: string }) {
    if (scanned || scanning) return;
    if (!UUID_REGEX.test(data)) {
      Alert.alert('Invalid QR', 'This does not look like a valid student pass.');
      return;
    }

    setScanned(true);
    setScanning(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setResult({ success: false, message: 'You must be logged in.' });
        setScanning(false);
        return;
      }

      const res = await fetch(`${API_URL}/redemptions/scan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ student_id: data }),
      });

      const json = await res.json() as ScanResult & { error?: string };

      if (!res.ok) {
        setResult({ success: false, message: json.error ?? 'Something went wrong.' });
      } else {
        setResult(json);
      }
    } catch {
      setResult({ success: false, message: 'Network error. Please try again.' });
    }

    setScanning(false);
  }

  function reset() {
    setResult(null);
    setScanned(false);
    setScanning(false);
  }

  if (!permission) {
    return <View style={styles.center}><ActivityIndicator color={Colors.primary} /></View>;
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.permissionIcon}>📷</Text>
          <Text style={styles.permissionTitle}>Camera Access Needed</Text>
          <Text style={styles.permissionText}>Allow camera access to scan student passes.</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={requestPermission}>
            <Text style={styles.primaryButtonText}>Grant Access</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (result) {
    return (
      <SafeAreaView style={styles.resultContainer}>
        <View style={styles.resultCard}>
          {result.success ? (
            <>
              <Text style={styles.resultIcon}>✅</Text>
              <Text style={styles.resultTitle}>Deal Redeemed!</Text>
              <Text style={styles.resultStudentName}>{result.student?.full_name}</Text>
              <View style={styles.dealResultBadge}>
                <Text style={styles.dealResultTitle}>{result.deal?.title}</Text>
                <Text style={styles.dealResultDiscount}>{formatDiscount(result.deal)}</Text>
              </View>
              <Text style={styles.resultNote}>+10 points added to student's account</Text>
            </>
          ) : (
            <>
              <Text style={styles.resultIcon}>
                {result.message?.includes('already') ? '🚫' : '⏰'}
              </Text>
              <Text style={styles.resultTitle}>
                {result.message?.includes('already') ? 'Already Redeemed' : 'Not Available'}
              </Text>
              <Text style={styles.resultMessage}>{result.message}</Text>
            </>
          )}

          <TouchableOpacity style={styles.primaryButton} onPress={reset}>
            <Text style={styles.primaryButtonText}>Scan Another</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFill}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanned ? undefined : handleBarcodeScan}
      />

      <View style={styles.overlay}>
        <SafeAreaView style={styles.overlayHeader}>
          <Text style={styles.scanTitle}>Scan Student Pass</Text>
          <Text style={styles.scanSubtitle}>Point camera at the student's QR code</Text>
        </SafeAreaView>

        <View style={styles.frameWrapper}>
          <View style={styles.frame}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
          </View>
        </View>

        {scanning && (
          <View style={styles.scanningRow}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.scanningText}>Verifying...</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const CORNER_SIZE = 28;
const CORNER_BORDER = 3;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  center: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  permissionIcon: { fontSize: 56, marginBottom: 16 },
  permissionTitle: { fontSize: 22, fontWeight: '700', color: Colors.textPrimary, marginBottom: 8 },
  permissionText: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center', marginBottom: 24, lineHeight: 22 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.scannerOverlay,
  },
  overlayHeader: {
    alignItems: 'center',
    paddingTop: 20,
    paddingHorizontal: 24,
  },
  scanTitle: { fontSize: 22, fontWeight: '800', color: Colors.white, marginBottom: 6 },
  scanSubtitle: { fontSize: 14, color: 'rgba(255,255,255,0.7)' },
  frameWrapper: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { width: 240, height: 240, position: 'relative' },
  corner: { position: 'absolute', width: CORNER_SIZE, height: CORNER_SIZE, borderColor: Colors.primary },
  cornerTL: { top: 0, left: 0, borderTopWidth: CORNER_BORDER, borderLeftWidth: CORNER_BORDER },
  cornerTR: { top: 0, right: 0, borderTopWidth: CORNER_BORDER, borderRightWidth: CORNER_BORDER },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: CORNER_BORDER, borderLeftWidth: CORNER_BORDER },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: CORNER_BORDER, borderRightWidth: CORNER_BORDER },
  scanningRow: {
    position: 'absolute',
    bottom: 120,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 12,
  },
  scanningText: { color: Colors.white, fontSize: 16, fontWeight: '600' },
  resultContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  resultCard: {
    backgroundColor: Colors.surface,
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  resultIcon: { fontSize: 64, marginBottom: 16 },
  resultTitle: { fontSize: 24, fontWeight: '800', color: Colors.textPrimary, marginBottom: 8, textAlign: 'center' },
  resultStudentName: { fontSize: 17, color: Colors.textSecondary, marginBottom: 20 },
  dealResultBadge: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 16,
    width: '100%',
  },
  dealResultTitle: { fontSize: 15, fontWeight: '700', color: Colors.textOnPrimary, marginBottom: 4 },
  dealResultDiscount: { fontSize: 24, fontWeight: '900', color: Colors.textOnPrimary },
  resultMessage: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center', marginBottom: 24, lineHeight: 22 },
  resultNote: { fontSize: 13, color: Colors.textMuted, marginBottom: 24 },
  primaryButton: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 32,
    alignItems: 'center',
    width: '100%',
  },
  primaryButtonText: { color: Colors.textOnPrimary, fontWeight: '700', fontSize: 16 },
});
