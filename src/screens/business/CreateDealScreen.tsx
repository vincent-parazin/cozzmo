import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  FlatList,
  Alert,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';
import { Colors } from '../../constants/colors';
import { Business, Deal, DealType } from '../../types';

// ─── Time utilities ───────────────────────────────────────────────────────────

const TIME_OPTIONS: string[] = [];
for (let h = 6; h <= 23; h++) {
  for (let m = 0; m < 60; m += 30) {
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hour = h % 12 || 12;
    TIME_OPTIONS.push(`${hour}:${m.toString().padStart(2, '0')} ${ampm}`);
  }
}
TIME_OPTIONS.push('12:00 AM');

function displayToTime(display: string): string {
  const [time, ampm] = display.split(' ');
  const [h, m] = time.split(':').map(Number);
  let hours = h;
  if (ampm === 'PM' && h !== 12) hours += 12;
  if (ampm === 'AM' && h === 12) hours = 0;
  return `${hours.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

function timeToDisplay(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${m.toString().padStart(2, '0')} ${ampm}`;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const CATEGORIES = ['Food', 'Coffee', 'Bars', 'Retail', 'Fitness', 'Services', 'Other'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DEAL_TYPES: { value: DealType; label: string }[] = [
  { value: 'percent_off', label: '% Off' },
  { value: 'fixed_amount', label: '$ Off' },
  { value: 'bogo', label: 'BOGO' },
  { value: 'free_item', label: 'Free Item' },
];

const MIZZOU_LAT = 38.9404;
const MIZZOU_LNG = -92.3277;

// ─── TimePicker Modal ─────────────────────────────────────────────────────────

function TimePicker({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: string;
  onSelect: (t: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={tp.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={tp.sheet}>
        <View style={tp.header}>
          <Text style={tp.title}>Select Time</Text>
          <TouchableOpacity onPress={onClose}><Text style={tp.done}>Done</Text></TouchableOpacity>
        </View>
        <FlatList
          data={TIME_OPTIONS}
          keyExtractor={item => item}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[tp.option, item === value && tp.optionSelected]}
              onPress={() => { onSelect(item); onClose(); }}
            >
              <Text style={[tp.optionText, item === value && tp.optionTextSelected]}>{item}</Text>
              {item === value && <Text style={tp.check}>✓</Text>}
            </TouchableOpacity>
          )}
          getItemLayout={(_, i) => ({ length: 52, offset: 52 * i, index: i })}
          initialScrollIndex={Math.max(0, TIME_OPTIONS.indexOf(value))}
        />
      </View>
    </Modal>
  );
}

const tp = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: Colors.overlay },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '60%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  done: { fontSize: 15, fontWeight: '600', color: Colors.primary },
  option: { height: 52, justifyContent: 'center', paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center' },
  optionSelected: { backgroundColor: Colors.surfaceElevated },
  optionText: { flex: 1, fontSize: 16, color: Colors.textPrimary },
  optionTextSelected: { color: Colors.primary, fontWeight: '600' },
  check: { fontSize: 16, color: Colors.primary },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

type Mode = 'list' | 'setup' | 'create';

export default function CreateDealScreen() {
  const [mode, setMode] = useState<Mode>('list');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [business, setBusiness] = useState<Business | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);

  // Business setup fields
  const [bizName, setBizName] = useState('');
  const [bizDescription, setBizDescription] = useState('');
  const [bizAddress, setBizAddress] = useState('');
  const [bizCategory, setBizCategory] = useState(CATEGORIES[0]);

  // Deal fields
  const [dealTitle, setDealTitle] = useState('');
  const [dealDescription, setDealDescription] = useState('');
  const [dealType, setDealType] = useState<DealType>('percent_off');
  const [discountValue, setDiscountValue] = useState('');
  const [dealTerms, setDealTerms] = useState('');
  const [validDays, setValidDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [startTime, setStartTime] = useState('11:00 AM');
  const [endTime, setEndTime] = useState('9:00 PM');
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const fetchData = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return setLoading(false);

    const { data: bizData } = await supabase
      .from('businesses')
      .select('*')
      .eq('owner_id', session.user.id)
      .maybeSingle();

    if (bizData) {
      setBusiness(bizData as Business);
      const { data: dealData } = await supabase
        .from('deals')
        .select('*')
        .eq('business_id', bizData.id)
        .order('created_at', { ascending: false });
      setDeals((dealData ?? []) as Deal[]);
      setMode('list');
    } else {
      setMode('setup');
    }

    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // ─── Business setup ─────────────────────────────────────────────────────────

  async function saveBusiness() {
    if (!bizName.trim() || !bizAddress.trim()) {
      Alert.alert('Missing info', 'Business name and address are required.');
      return;
    }
    setSaving(true);

    let lat = MIZZOU_LAT, lng = MIZZOU_LNG;
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === 'granted') {
      try {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = loc.coords.latitude;
        lng = loc.coords.longitude;
      } catch { /* use defaults */ }
    }

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setSaving(false); return; }

    const { data, error } = await supabase
      .from('businesses')
      .insert({
        owner_id: session.user.id,
        name: bizName.trim(),
        description: bizDescription.trim() || null,
        address: bizAddress.trim(),
        category: bizCategory,
        lat,
        lng,
      })
      .select()
      .single();

    if (error) {
      Alert.alert('Error', error.message);
    } else {
      setBusiness(data as Business);
      setMode('list');
    }
    setSaving(false);
  }

  // ─── Deal creation ──────────────────────────────────────────────────────────

  function toggleDay(day: number) {
    setValidDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day].sort()
    );
  }

  async function saveDeal() {
    if (!dealTitle.trim()) {
      Alert.alert('Missing info', 'Deal title is required.');
      return;
    }
    if (validDays.length === 0) {
      Alert.alert('Missing info', 'Select at least one day.');
      return;
    }
    if (!business) return;
    setSaving(true);

    const value = parseFloat(discountValue) || 0;
    const { error } = await supabase.from('deals').insert({
      business_id: business.id,
      title: dealTitle.trim(),
      description: dealDescription.trim() || null,
      deal_type: dealType,
      discount_value: value,
      terms: dealTerms.trim() || null,
      valid_days: validDays,
      valid_start_time: displayToTime(startTime),
      valid_end_time: displayToTime(endTime),
      is_active: true,
    });

    if (error) {
      Alert.alert('Error', error.message);
    } else {
      // Reset form
      setDealTitle(''); setDealDescription(''); setDealType('percent_off');
      setDiscountValue(''); setDealTerms(''); setValidDays([1, 2, 3, 4, 5]);
      setStartTime('11:00 AM'); setEndTime('9:00 PM');
      await fetchData();
      setMode('list');
    }
    setSaving(false);
  }

  async function toggleDeal(dealId: string, current: boolean) {
    await supabase.from('deals').update({ is_active: !current }).eq('id', dealId);
    setDeals(prev => prev.map(d => d.id === dealId ? { ...d, is_active: !current } : d));
  }

  // ─── Render ──────────────────────────────────────────────────────────────────

  if (loading) {
    return <View style={s.center}><ActivityIndicator size="large" color={Colors.primary} /></View>;
  }

  // ── Business setup screen ──
  if (mode === 'setup') {
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={s.container} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <SafeAreaView>
            <Text style={s.pageTitle}>Set Up Your Business</Text>
            <Text style={s.pageSubtitle}>Tell students about your business</Text>

            <Text style={s.label}>Business Name *</Text>
            <TextInput
              style={s.input}
              value={bizName}
              onChangeText={setBizName}
              placeholder="e.g. Campus Coffee Co."
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={s.label}>Description</Text>
            <TextInput
              style={[s.input, s.textarea]}
              value={bizDescription}
              onChangeText={setBizDescription}
              placeholder="What makes your spot great?"
              placeholderTextColor={Colors.textMuted}
              multiline
              numberOfLines={3}
            />

            <Text style={s.label}>Address *</Text>
            <TextInput
              style={s.input}
              value={bizAddress}
              onChangeText={setBizAddress}
              placeholder="123 College Ave, Columbia, MO"
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={s.label}>Category</Text>
            <View style={s.chipRow}>
              {CATEGORIES.map(cat => (
                <TouchableOpacity
                  key={cat}
                  style={[s.chip, bizCategory === cat && s.chipActive]}
                  onPress={() => setBizCategory(cat)}
                >
                  <Text style={[s.chipText, bizCategory === cat && s.chipTextActive]}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={s.locationNote}>📍 Your current location will be used for map discovery</Text>

            <TouchableOpacity style={[s.primaryButton, saving && s.buttonDisabled]} onPress={saveBusiness} disabled={saving}>
              {saving ? <ActivityIndicator color={Colors.textOnPrimary} /> : <Text style={s.primaryButtonText}>Create Business Profile</Text>}
            </TouchableOpacity>
          </SafeAreaView>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Deal creation screen ──
  if (mode === 'create') {
    const showValue = dealType === 'percent_off' || dealType === 'fixed_amount';
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={s.container} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <SafeAreaView>
            <View style={s.createHeader}>
              <TouchableOpacity onPress={() => setMode('list')}>
                <Text style={s.backButton}>← Back</Text>
              </TouchableOpacity>
              <Text style={s.pageTitle}>New Deal</Text>
            </View>

            <Text style={s.label}>Deal Title *</Text>
            <TextInput
              style={s.input}
              value={dealTitle}
              onChangeText={setDealTitle}
              placeholder="e.g. Student Happy Hour"
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={s.label}>Description</Text>
            <TextInput
              style={[s.input, s.textarea]}
              value={dealDescription}
              onChangeText={setDealDescription}
              placeholder="What's included?"
              placeholderTextColor={Colors.textMuted}
              multiline
              numberOfLines={3}
            />

            <Text style={s.label}>Deal Type</Text>
            <View style={s.chipRow}>
              {DEAL_TYPES.map(dt => (
                <TouchableOpacity
                  key={dt.value}
                  style={[s.chip, dealType === dt.value && s.chipActive]}
                  onPress={() => setDealType(dt.value)}
                >
                  <Text style={[s.chipText, dealType === dt.value && s.chipTextActive]}>{dt.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {showValue && (
              <>
                <Text style={s.label}>
                  {dealType === 'percent_off' ? 'Discount %' : 'Amount Off ($)'}
                </Text>
                <TextInput
                  style={s.input}
                  value={discountValue}
                  onChangeText={setDiscountValue}
                  placeholder={dealType === 'percent_off' ? '15' : '5.00'}
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="decimal-pad"
                />
              </>
            )}

            <Text style={s.label}>Active Days</Text>
            <View style={s.dayRow}>
              {DAYS.map((day, idx) => (
                <TouchableOpacity
                  key={day}
                  style={[s.dayChip, validDays.includes(idx) && s.dayChipActive]}
                  onPress={() => toggleDay(idx)}
                >
                  <Text style={[s.dayText, validDays.includes(idx) && s.dayTextActive]}>{day}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={s.label}>Time Window</Text>
            <View style={s.timeRow}>
              <TouchableOpacity style={s.timeButton} onPress={() => setShowStartPicker(true)}>
                <Text style={s.timeLabel}>Start</Text>
                <Text style={s.timeValue}>{startTime}</Text>
              </TouchableOpacity>
              <Text style={s.timeDash}>→</Text>
              <TouchableOpacity style={s.timeButton} onPress={() => setShowEndPicker(true)}>
                <Text style={s.timeLabel}>End</Text>
                <Text style={s.timeValue}>{endTime}</Text>
              </TouchableOpacity>
            </View>

            <Text style={s.label}>Terms & Conditions</Text>
            <TextInput
              style={[s.input, s.textarea]}
              value={dealTerms}
              onChangeText={setDealTerms}
              placeholder="Optional — any restrictions or fine print"
              placeholderTextColor={Colors.textMuted}
              multiline
              numberOfLines={2}
            />

            <TouchableOpacity style={[s.primaryButton, saving && s.buttonDisabled]} onPress={saveDeal} disabled={saving}>
              {saving ? <ActivityIndicator color={Colors.textOnPrimary} /> : <Text style={s.primaryButtonText}>Create Deal</Text>}
            </TouchableOpacity>
          </SafeAreaView>
        </ScrollView>

        <TimePicker
          visible={showStartPicker}
          value={startTime}
          onSelect={setStartTime}
          onClose={() => setShowStartPicker(false)}
        />
        <TimePicker
          visible={showEndPicker}
          value={endTime}
          onSelect={setEndTime}
          onClose={() => setShowEndPicker(false)}
        />
      </KeyboardAvoidingView>
    );
  }

  // ── Deal list screen ──
  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      <SafeAreaView>
        <View style={s.listHeader}>
          <View>
            <Text style={s.pageTitle}>My Deals</Text>
            <Text style={s.pageSubtitle}>{business?.name}</Text>
          </View>
          <TouchableOpacity style={s.newButton} onPress={() => setMode('create')}>
            <Text style={s.newButtonText}>+ New Deal</Text>
          </TouchableOpacity>
        </View>

        {deals.length === 0 ? (
          <View style={s.emptyState}>
            <Text style={s.emptyIcon}>🏷️</Text>
            <Text style={s.emptyTitle}>No deals yet</Text>
            <Text style={s.emptyText}>Create your first deal to start attracting students.</Text>
            <TouchableOpacity style={s.primaryButton} onPress={() => setMode('create')}>
              <Text style={s.primaryButtonText}>Create First Deal</Text>
            </TouchableOpacity>
          </View>
        ) : (
          deals.map(deal => (
            <View key={deal.id} style={s.dealCard}>
              <View style={s.dealCardHeader}>
                <Text style={s.dealCardTitle}>{deal.title}</Text>
                <View style={[s.statusDot, deal.is_active ? s.dotActive : s.dotOff]} />
              </View>
              <Text style={s.dealCardSchedule}>
                {(deal.valid_days ?? []).map((d: number) => ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d]).join(', ')}
                {' · '}
                {timeToDisplay((deal.valid_start_time ?? '09:00:00'))}–{timeToDisplay((deal.valid_end_time ?? '21:00:00'))}
              </Text>
              <Text style={s.dealCardRedemptions}>{deal.current_redemptions} redemptions</Text>
              <TouchableOpacity onPress={() => toggleDeal(deal.id, deal.is_active)}>
                <Text style={[s.toggleText, deal.is_active ? s.toggleOff : s.toggleOn]}>
                  {deal.is_active ? 'Deactivate' : 'Activate'}
                </Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </SafeAreaView>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 24, paddingBottom: 48 },
  center: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center' },
  pageTitle: { fontSize: 26, fontWeight: '900', color: Colors.textPrimary, marginBottom: 4 },
  pageSubtitle: { fontSize: 14, color: Colors.textSecondary, marginBottom: 24 },
  createHeader: { marginBottom: 8 },
  backButton: { fontSize: 15, color: Colors.primary, fontWeight: '600', marginBottom: 8 },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  newButton: {
    backgroundColor: Colors.primary, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8,
  },
  newButtonText: { color: Colors.textOnPrimary, fontWeight: '700', fontSize: 14 },
  label: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, marginBottom: 8, marginTop: 16, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    backgroundColor: Colors.surface, borderRadius: 12, borderWidth: 1, borderColor: Colors.border,
    color: Colors.textPrimary, fontSize: 16, padding: 14,
  },
  textarea: { height: 88, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 14, color: Colors.textSecondary, fontWeight: '600' },
  chipTextActive: { color: Colors.textOnPrimary },
  dayRow: { flexDirection: 'row', gap: 6 },
  dayChip: {
    flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
  },
  dayChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  dayText: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  dayTextActive: { color: Colors.textOnPrimary },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  timeButton: {
    flex: 1, backgroundColor: Colors.surface, borderRadius: 12, borderWidth: 1,
    borderColor: Colors.border, padding: 14, alignItems: 'center',
  },
  timeLabel: { fontSize: 11, color: Colors.textMuted, fontWeight: '600', marginBottom: 4, textTransform: 'uppercase' },
  timeValue: { fontSize: 16, color: Colors.textPrimary, fontWeight: '700' },
  timeDash: { fontSize: 18, color: Colors.textMuted },
  locationNote: { fontSize: 13, color: Colors.textMuted, marginTop: 16, textAlign: 'center' },
  primaryButton: {
    backgroundColor: Colors.primary, borderRadius: 12, paddingVertical: 15,
    alignItems: 'center', marginTop: 24,
  },
  buttonDisabled: { opacity: 0.6 },
  primaryButtonText: { color: Colors.textOnPrimary, fontWeight: '700', fontSize: 16 },
  emptyState: { alignItems: 'center', paddingVertical: 40 },
  emptyIcon: { fontSize: 56, marginBottom: 16 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: Colors.textPrimary, marginBottom: 8 },
  emptyText: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center', marginBottom: 24, lineHeight: 22 },
  dealCard: {
    backgroundColor: Colors.surface, borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: Colors.border, marginBottom: 12,
  },
  dealCardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  dealCardTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  dotActive: { backgroundColor: Colors.success },
  dotOff: { backgroundColor: Colors.border },
  dealCardSchedule: { fontSize: 13, color: Colors.textMuted, marginBottom: 4 },
  dealCardRedemptions: { fontSize: 13, color: Colors.textSecondary, marginBottom: 8 },
  toggleText: { fontSize: 13, fontWeight: '600' },
  toggleOn: { color: Colors.success },
  toggleOff: { color: Colors.error },
});
