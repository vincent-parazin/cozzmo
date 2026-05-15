import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  FlatList,
} from 'react-native';
import { Colors } from '../../constants/colors';
import { supabase } from '../../lib/supabase';

type DealWithBusiness = {
  id: string;
  title: string;
  description: string | null;
  discount_value: number;
  deal_type: string;
  image_url: string | null;
  expires_at: string | null;
  valid_days: number[] | null;
  valid_start_time: string | null;
  valid_end_time: string | null;
  business: {
    id: string;
    name: string;
    category: string;
    logo_url: string | null;
    address: string;
  } | null;
};

const CATEGORIES = ['All', 'Food', 'Coffee', 'Bars', 'Retail', 'Fitness', 'Services'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${m.toString().padStart(2, '0')} ${ampm}`;
}

function isLiveNow(deal: DealWithBusiness): boolean {
  if (!deal.valid_days || !deal.valid_start_time || !deal.valid_end_time) return false;
  const now = new Date();
  const day = now.getDay();
  const time = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  const start = deal.valid_start_time.slice(0, 5);
  const end = deal.valid_end_time.slice(0, 5);
  return deal.valid_days.includes(day) && time >= start && time <= end;
}

function scheduleLabel(deal: DealWithBusiness): string {
  if (!deal.valid_days || !deal.valid_start_time || !deal.valid_end_time) return '';
  const days = deal.valid_days.map(d => DAY_NAMES[d]).join(', ');
  const start = formatTime(deal.valid_start_time);
  const end = formatTime(deal.valid_end_time);
  return `${days} · ${start}–${end}`;
}

function formatDiscount(d: DealWithBusiness): string {
  switch (d.deal_type) {
    case 'percent_off': return `${d.discount_value}% OFF`;
    case 'fixed_amount': return `$${d.discount_value} OFF`;
    case 'bogo': return 'BOGO';
    case 'free_item': return 'FREE';
    default: return 'DEAL';
  }
}

export default function HomeScreen() {
  const [deals, setDeals] = useState<DealWithBusiness[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [category, setCategory] = useState<string>('All');

  const fetchDeals = useCallback(async () => {
    const { data, error } = await supabase
      .from('deals')
      .select(`
        id, title, description, discount_value, deal_type, image_url, expires_at,
        valid_days, valid_start_time, valid_end_time,
        business:businesses ( id, name, category, logo_url, address )
      `)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setDeals(data as unknown as DealWithBusiness[]);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { fetchDeals(); }, [fetchDeals]);

  const onRefresh = useCallback(() => { setRefreshing(true); fetchDeals(); }, [fetchDeals]);

  const filtered = category === 'All'
    ? deals
    : deals.filter(d => d.business?.category === category);

  return (
    <View style={styles.scroll}>
      <View style={styles.header}>
        <Text style={styles.brand}>COZZMO</Text>
        <Text style={styles.subheader}>Deals near Mizzou 🐯</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsRow}
        contentContainerStyle={styles.chipsContent}
      >
        {CATEGORIES.map(c => (
          <TouchableOpacity
            key={c}
            onPress={() => setCategory(c)}
            style={[styles.chip, category === c && styles.chipActive]}
          >
            <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>🏷️</Text>
              <Text style={styles.emptyText}>No deals in {category} yet.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const live = isLiveNow(item);
            const schedule = scheduleLabel(item);
            return (
              <View style={styles.card}>
                {item.image_url ? (
                  <Image source={{ uri: item.image_url }} style={styles.cardImage} />
                ) : (
                  <View style={[styles.cardImage, styles.cardImageFallback]}>
                    <Text style={styles.cardImageEmoji}>🎟️</Text>
                  </View>
                )}
                <View style={styles.cardBody}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardBusiness}>{item.business?.name ?? 'Unknown'}</Text>
                      <Text style={styles.cardCategory}>{item.business?.category}</Text>
                    </View>
                    <View style={styles.discountBadge}>
                      <Text style={styles.discountText}>{formatDiscount(item)}</Text>
                    </View>
                  </View>

                  <Text style={styles.cardTitle}>{item.title}</Text>

                  {item.description ? (
                    <Text style={styles.cardDescription} numberOfLines={2}>
                      {item.description}
                    </Text>
                  ) : null}

                  {schedule ? (
                    <View style={styles.scheduleRow}>
                      {live && (
                        <View style={styles.liveBadge}>
                          <Text style={styles.liveText}>● LIVE NOW</Text>
                        </View>
                      )}
                      <Text style={[styles.scheduleText, !live && styles.scheduleTextDim]}>
                        {schedule}
                      </Text>
                    </View>
                  ) : null}

                  <View style={[styles.passButton, !live && styles.passButtonDim]}>
                    <Text style={styles.passButtonText}>
                      {live ? 'Show your Pass to redeem' : 'Not active right now'}
                    </Text>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: 24, paddingTop: 60, paddingBottom: 12 },
  brand: { fontSize: 32, fontWeight: '900', color: Colors.primary, letterSpacing: 4 },
  subheader: { fontSize: 15, color: Colors.textSecondary, marginTop: 4 },
  chipsRow: { flexGrow: 0, marginBottom: 16 },
  chipsContent: { paddingHorizontal: 24, paddingVertical: 8, alignItems: 'center' },
  chip: {
    paddingHorizontal: 20, height: 40, borderRadius: 20,
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
    marginRight: 10, justifyContent: 'center', alignItems: 'center',
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600' },
  chipTextActive: { color: Colors.textOnPrimary },
  list: { paddingHorizontal: 24, paddingBottom: 40 },
  card: {
    backgroundColor: Colors.surface, borderRadius: 16, marginBottom: 16,
    overflow: 'hidden', borderWidth: 1, borderColor: Colors.border,
  },
  cardImage: { width: '100%', height: 160 },
  cardImageFallback: { backgroundColor: Colors.primary, justifyContent: 'center', alignItems: 'center' },
  cardImageEmoji: { fontSize: 64 },
  cardBody: { padding: 16 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  cardBusiness: { fontSize: 13, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 1 },
  cardCategory: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  discountBadge: { backgroundColor: Colors.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  discountText: { color: Colors.textOnPrimary, fontWeight: '800', fontSize: 13 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },
  cardDescription: { fontSize: 14, color: Colors.textSecondary, lineHeight: 20, marginBottom: 10 },
  scheduleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  liveBadge: { backgroundColor: Colors.success, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  liveText: { fontSize: 11, fontWeight: '800', color: Colors.white },
  scheduleText: { fontSize: 12, color: Colors.textSecondary, fontWeight: '500' },
  scheduleTextDim: { color: Colors.textMuted },
  passButton: {
    backgroundColor: Colors.primary, borderRadius: 10, paddingVertical: 12, alignItems: 'center',
  },
  passButtonDim: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  passButtonText: { color: Colors.textOnPrimary, fontWeight: '700', fontSize: 15 },
  empty: { alignItems: 'center', paddingVertical: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 15, color: Colors.textSecondary },
});
