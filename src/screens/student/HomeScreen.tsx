import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Colors } from '../../constants/colors';

export default function HomeScreen() {
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <Text style={styles.header}>COZZMO</Text>
      <Text style={styles.subheader}>Deals near you</Text>

      <View style={styles.placeholder}>
        <Text style={styles.placeholderIcon}>🏷️</Text>
        <Text style={styles.placeholderTitle}>Deals Screen</Text>
        <Text style={styles.placeholderText}>
          Browse local Mizzou-area deals, filter by category, and redeem via QR code.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: Colors.background },
  container: { padding: 24 },
  header: {
    fontSize: 28,
    fontWeight: '900',
    color: Colors.primary,
    letterSpacing: 4,
    marginBottom: 4,
  },
  subheader: {
    fontSize: 16,
    color: Colors.textSecondary,
    marginBottom: 32,
  },
  placeholder: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  placeholderIcon: { fontSize: 48, marginBottom: 16 },
  placeholderTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  placeholderText: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
});
