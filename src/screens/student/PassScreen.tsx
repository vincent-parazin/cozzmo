import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, SafeAreaView } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { supabase } from '../../lib/supabase';
import { Colors } from '../../constants/colors';
import { User } from '../../types';

export default function PassScreen() {
  const [profile, setProfile] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return setLoading(false);
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();
      if (data) setProfile(data as User);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.inner}>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.brand}>COZZMO</Text>
            <Text style={styles.passLabel}>STUDENT PASS</Text>
          </View>

          <View style={styles.qrWrapper}>
            {profile ? (
              <QRCode
                value={profile.id}
                size={220}
                backgroundColor="#FFFFFF"
                color="#000000"
              />
            ) : (
              <ActivityIndicator size="large" color={Colors.primary} />
            )}
          </View>

          <View style={styles.info}>
            <Text style={styles.name}>{profile?.full_name || 'Student'}</Text>
            <Text style={styles.university}>{profile?.university}</Text>
            {profile?.major ? <Text style={styles.detail}>{profile.major}</Text> : null}
            {profile?.graduation_year ? (
              <Text style={styles.detail}>Class of {profile.graduation_year}</Text>
            ) : null}
          </View>

          <View style={styles.divider} />

          <Text style={styles.instruction}>
            Show this QR code at any participating business to redeem your deal
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  inner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    width: '100%',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  brand: {
    fontSize: 28,
    fontWeight: '900',
    color: Colors.primary,
    letterSpacing: 4,
  },
  passLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 3,
    marginTop: 4,
  },
  qrWrapper: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 16,
    marginBottom: 24,
  },
  info: {
    alignItems: 'center',
    marginBottom: 20,
  },
  name: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  university: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  detail: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  divider: {
    width: '100%',
    height: 1,
    backgroundColor: Colors.border,
    marginBottom: 16,
  },
  instruction: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
});
