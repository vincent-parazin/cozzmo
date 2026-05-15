import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { Colors } from '../../constants/colors';
import { Business, Deal } from '../../types';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${m.toString().padStart(2, '0')} ${ampm}`;
}

function formatSchedule(deal: Deal): string {
  const days = (deal.valid_days ?? []).map((d: number) => DAY_NAMES[d]).join(', ');
  const start = formatTime((deal.valid_start_time ?? '09:00:00'));
  const end = formatTime((deal.valid_end_time ?? '21:00:00'));
  return `${days} · ${start}–${end}`;
}

function isLiveNow(deal: Deal): boolean {
  if (!deal.is_active) return false;
  const now = new Date();
  const day = now.getDay();
  const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  const days: number[] = deal.valid_days ?? [];
  const start = (deal.valid_start_time ?? '00:00:00').slice(0, 5);
  const end = (deal.valid_end_time ?? '23:59:00').slice(0, 5);
  return days.includes(day) && timeStr >= start && timeStr <= end;
}

function formatDiscount(deal: Deal): string {
  switch (deal.deal_type) {
    case 'percent_off': return `${deal.discount_value}% OFF`;
    case 'fixed_amount': return `$${deal.discount_value} OFF`;
    case 'bogo': return 'BOGO';
    case 'free_item': return 'FREE ITEM';
    default: return 'DEAL';
  }
}

export default function DashboardScreen() {
  const [business, setBusiness] = useState<Business | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [todayRedemptions, setTodayRedemptions] = useState(0);

  const fetchData = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return setLoading(false);

    const { data: bizData } = await supabase
      .from('businesses')
      .select('*')
      .eq('owner_id', session.user.id)
      .maybeSingle();

    if (!bizData) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setBusiness(bizData as Business);

    const { data: dealData } = await supabase
      .from('deals')
      .select('*')
      .eq('business_id', bizData.id)
      .order('created_at', { ascending: false });

    const loadedDeals = (dealData ?? []) as Deal[];
    setDeals(loadedDeals);

    if (loadedDeals.length > 0) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const { count } = await supabase
        .from('redemptions')
        .select('id', { count: 'exact', head: true })
        .in('deal_id', loadedDeals.map(d => d.id))
        .gte('redeemed_at', today.toISOString());
      setTodayRedemptions(count ?? 0);
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const onRefresh = useCallback(() => { setRefreshing(true); fetchData(); }, [fetchData]);

  async function toggleDeal(dealId: string, current: boolean) {
    await supabase.from('deals').update({ is_active: !current }).eq('id', dealId);
    setDeals(prev => prev.map(d => d.id === dealId ? { ...d, is_active: !current } : d));
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!business) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.setupIcon}>🏪</Text>
          <Text style={styles.setupTitle}>No business profile yet</Text>
          <Text style={styles.setupText}>
            Head to the "My Deals" tab to set up your business profile and create your first deal.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const totalRedemptions = deals.reduce((sum, d) => sum + (d.current_redemptions ?? 0), 0);
  const activeDeals = deals.filter(d => d.is_active).length;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
    >
      <SafeAreaView>
        <View style={styles.header}>
          <Text style={styles.businessName}>{business.name}</Text>
          <Text style={styles.category}>{business.category}</Text>
          {business.is_verified && <Text style={styles.verified}>✓ Verified</Text>}
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{todayRedemptions}</Text>
            <Text style={styles.statLabel}>Today</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{totalRedemptions}</Text>
            <Text style={styles.statLabel}>All Time</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{activeDeals}</Text>
            <Text style={styles.statLabel}>Active Deals</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Your Deals</Text>

        {deals.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🏷️</Text>
            <Text style={styles.emptyText}>No deals yet. Create one in "My Deals".</Text>
          </View>
        ) : (
          deals.map(deal => {
            const live = isLiveNow(deal);
            return (
              <View key={deal.id} style={styles.dealCard}>
                <View style={styles.dealHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dealTitle}>{deal.title}</Text>
                    <Text style={styles.dealDiscount}>{formatDiscount(deal)}</Text>
                    <Text style={styles.dealSchedule}>{formatSchedule(deal)}</Text>
                  </View>
                  <View style={[
                    styles.statusBadge,
                    live ? styles.statusLive : deal.is_active ? styles.statusScheduled : styles.statusOff,
                  ]}>
                    <Text style={styles.statusText}>
                      {live ? '● LIVE' : deal.is_active ? 'Scheduled' : 'Off'}
                    </Text>
                  </View>
                </View>

                <View style={styles.dealFooter}>
                  <Text style={styles.redemptionCount}>
                    {deal.current_redemptions} redemption{deal.current_redemptions !== 1 ? 's' : ''}
                  </Text>
                  <TouchableOpacity onPress={() => toggleDeal(deal.id, deal.is_active)}>
                    <Text style={[styles.toggleText, deal.is_active ? styles.toggleOff : styles.toggleOn]}>
                      {deal.is_active ? 'Deactivate' : 'Activate'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </SafeAreaView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { paddingBottom: 40 },
  center: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  setupIcon: { fontSize: 64, marginBottom: 16 },
  setupTitle: { fontSize: 22, fontWeight: '700', color: Colors.textPrimary, marginBottom: 8, textAlign: 'center' },
  setupText: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22 },
  header: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 20 },
  businessName: { fontSize: 28, fontWeight: '900', color: Colors.textPrimary, marginBottom: 4 },
  category: { fontSize: 13, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 1 },
  verified: { fontSize: 12, color: Colors.success, fontWeight: '600', marginTop: 4 },
  statsRow: { flexDirection: 'row', paddingHorizontal: 24, gap: 10, marginBottom: 28 },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statValue: { fontSize: 26, fontWeight: '800', color: Colors.primary, marginBottom: 2 },
  statLabel: { fontSize: 11, color: Colors.textMuted, fontWeight: '600', textAlign: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, paddingHorizontal: 24, marginBottom: 12 },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 15, color: Colors.textSecondary },
  dealCard: {
    marginHorizontal: 24,
    marginBottom: 12,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dealHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  dealTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: 2 },
  dealDiscount: { fontSize: 13, color: Colors.primary, fontWeight: '700', marginBottom: 4 },
  dealSchedule: { fontSize: 12, color: Colors.textMuted },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, marginLeft: 8, alignSelf: 'flex-start' },
  statusLive: { backgroundColor: Colors.success },
  statusScheduled: { backgroundColor: Colors.info },
  statusOff: { backgroundColor: Colors.border },
  statusText: { fontSize: 11, fontWeight: '700', color: Colors.white },
  dealFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  redemptionCount: { fontSize: 13, color: Colors.textSecondary },
  toggleText: { fontSize: 13, fontWeight: '600' },
  toggleOn: { color: Colors.success },
  toggleOff: { color: Colors.error },
});
