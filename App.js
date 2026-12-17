import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  SafeAreaView,
  StatusBar,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@fraisiertrack_biobizz_save_v1';

const BASE_GROWTH = [
  { phase: 'growth', grow: 1, bloom: 0, top: 0, note: 'Début croissance' },
  { phase: 'growth', grow: 1, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 2, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 2, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 2, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 3, bloom: 0, top: 0, note: 'Pic croissance' },
  { phase: 'growth', grow: 3, bloom: 0, top: 0, note: 'Pré-flo' },
  { phase: 'growth', grow: 3, bloom: 0, top: 0, note: 'Fin croissance' },
];

const BLOOM_AND_FLUSH = [
  { phase: 'bloom', grow: 2, bloom: 1, top: 1, note: 'Transition flo' },
  { phase: 'bloom', grow: 2, bloom: 1, top: 1, note: 'Début flo' },
  { phase: 'bloom', grow: 2, bloom: 2, top: 1, note: 'Floraison' },
  { phase: 'bloom', grow: 1, bloom: 2, top: 2, note: 'Floraison' },
  { phase: 'bloom', grow: 1, bloom: 3, top: 2, note: 'Pleine flo' },
  { phase: 'bloom', grow: 1, bloom: 3, top: 3, note: 'Pleine flo' },
  { phase: 'bloom', grow: 0, bloom: 3, top: 3, note: 'Fin flo' },
  { phase: 'bloom', grow: 0, bloom: 3, top: 3, note: 'Fin flo' },
  { phase: 'flush', grow: 0, bloom: 0, top: 0, note: 'Rinçage eau claire' },
  { phase: 'flush', grow: 0, bloom: 0, top: 0, note: 'Rinçage final' },
];

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(dateStr, days) {
  const clean = (dateStr || '').trim();
  const d = new Date(`${clean}T09:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setTime(d.getTime() + days * 24 * 60 * 60 * 1000);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function getPhaseLabel(phase) {
  if (phase === 'growth') return 'Croissance';
  if (phase === 'bloom') return 'Floraison';
  return 'Rinçage';
}

function getPhaseColor(phase) {
  if (phase === 'growth') return '#15803d';
  if (phase === 'bloom') return '#be123c';
  return '#0369a1';
}

export default function App() {
  const [startDate, setStartDate] = useState(getTodayStr);
  const [liters, setLiters] = useState('15');
  const [intervalDays, setIntervalDays] = useState(3.5);
  const [extraGrowth, setExtraGrowth] = useState(0);
  const [doneMap, setDoneMap] = useState({});
  const [filter, setFilter] = useState('all');
  const isLoadedRef = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const saved = JSON.parse(raw);
        if (typeof saved.startDate === 'string' && saved.startDate.length > 0) {
          setStartDate(saved.startDate);
        }
        if (typeof saved.liters === 'string' && saved.liters.length > 0) {
          setLiters(saved.liters);
        }
        if (typeof saved.intervalDays === 'number') {
          setIntervalDays(saved.intervalDays);
        }
        if (typeof saved.extraGrowth === 'number' && saved.extraGrowth >= 0) {
          setExtraGrowth(saved.extraGrowth);
        }
        if (saved.doneMap && typeof saved.doneMap === 'object') {
          setDoneMap(saved.doneMap);
        }
        if (typeof saved.filter === 'string') {
          setFilter(saved.filter);
        }
      })
      .catch((err) => {
        console.log('AsyncStorage load error:', err);
      })
      .finally(() => {
        if (active) {
          isLoadedRef.current = true;
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoadedRef.current) return;
    const payload = JSON.stringify({
      startDate,
      liters,
      intervalDays,
      extraGrowth,
      doneMap,
      filter,
    });
    AsyncStorage.setItem(STORAGE_KEY, payload).catch((err) => {
      console.log('AsyncStorage save error:', err);
    });
  }, [startDate, liters, intervalDays, extraGrowth, doneMap, filter]);

  const vol = useMemo(() => {
    const parsed = parseFloat(String(liters).replace(',', '.'));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 15;
  }, [liters]);

  const schedule = useMemo(() => {
    const extra = Array.from({ length: extraGrowth }, (_, i) => ({
      phase: 'growth',
      grow: 3,
      bloom: 0,
      top: 0,
      isExtra: true,
      note: `Palissage +${i + 1}`,
    }));

    return [...BASE_GROWTH, ...extra, ...BLOOM_AND_FLUSH].map((item, idx) => ({
      ...item,
      id: `A${idx + 1}`,
      index: idx,
      week: Math.floor(idx / 2) + 1,
      dateLabel: addDays(startDate, idx * intervalDays),
    }));
  }, [startDate, intervalDays, extraGrowth]);

  const totals = useMemo(() => {
    return schedule.reduce(
      (acc, s) => ({
        grow: acc.grow + s.grow * vol,
        bloom: acc.bloom + s.bloom * vol,
        top: acc.top + s.top * vol,
      }),
      { grow: 0, bloom: 0, top: 0 }
    );
  }, [schedule, vol]);

  const filtered = useMemo(() => {
    if (filter === 'all') return schedule;
    return schedule.filter((s) => s.phase === filter);
  }, [schedule, filter]);

  const toggleDone = (id) => {
    setDoneMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetCulture = () => {
    Alert.alert(
      'Nouvelle culture',
      'Réinitialiser les sessions cochées, prolongations et paramètres pour démarrer une nouvelle culture ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Réinitialiser',
          style: 'destructive',
          onPress: () => {
            const freshDate = getTodayStr();
            const cleanState = {
              startDate: freshDate,
              liters: '15',
              intervalDays: 3.5,
              extraGrowth: 0,
              doneMap: {},
              filter: 'all',
            };
            setStartDate(cleanState.startDate);
            setLiters(cleanState.liters);
            setIntervalDays(cleanState.intervalDays);
            setExtraGrowth(cleanState.extraGrowth);
            setDoneMap(cleanState.doneMap);
            setFilter(cleanState.filter);
            AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cleanState)).catch(
              (err) => console.log('AsyncStorage reset error:', err)
            );
          },
        },
      ]
    );
  };

  const completedCount = Object.values(doneMap).filter(Boolean).length;
  const lastGrowthIndex = 7 + extraGrowth;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#f0fdf4" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>🍓 FraisierTrack Biobizz</Text>
          <TouchableOpacity style={styles.resetBtn} onPress={resetCulture}>
            <Text style={styles.resetBtnText}>Réinitialiser</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.subtitle}>
          5 pots • {vol} L / arrosage • {schedule.length} sessions (
          {Math.ceil(schedule.length / 2)} semaines)
        </Text>

        {/* Paramètres */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Paramètres</Text>
          <View style={styles.row}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Volume (L)</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                value={liters}
                onChangeText={setLiters}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Début (AAAA-MM-JJ)</Text>
              <TextInput
                style={styles.input}
                value={startDate}
                onChangeText={setStartDate}
              />
            </View>
          </View>
          <Text style={[styles.label, { marginTop: 10 }]}>
            Intervalle d'arrosage
          </Text>
          <View style={styles.chipRow}>
            {[3, 3.5, 4].map((val) => (
              <TouchableOpacity
                key={String(val)}
                style={[styles.chip, intervalDays === val && styles.chipActive]}
                onPress={() => setIntervalDays(val)}
              >
                <Text
                  style={[
                    styles.chipText,
                    intervalDays === val && styles.chipTextActive,
                  ]}
                >
                  {val} jours
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Totaux */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Totaux d'engrais ({completedCount}/{schedule.length} faits)
          </Text>
          <View style={styles.totalsRow}>
            <View style={[styles.totalBox, { backgroundColor: '#dcfce7' }]}>
              <Text style={styles.totalLabel}>Bio·Grow</Text>
              <Text style={[styles.totalValue, { color: '#15803d' }]}>
                {Math.round(totals.grow)} ml
              </Text>
            </View>
            <View style={[styles.totalBox, { backgroundColor: '#ffe4e6' }]}>
              <Text style={styles.totalLabel}>Bio·Bloom</Text>
              <Text style={[styles.totalValue, { color: '#be123c' }]}>
                {Math.round(totals.bloom)} ml
              </Text>
            </View>
            <View style={[styles.totalBox, { backgroundColor: '#fef3c7' }]}>
              <Text style={styles.totalLabel}>Top·Max</Text>
              <Text style={[styles.totalValue, { color: '#b45309' }]}>
                {Math.round(totals.top)} ml
              </Text>
            </View>
          </View>
        </View>

        {/* Filtres */}
        <View style={styles.chipRow}>
          {[
            { k: 'all', l: 'Tout' },
            { k: 'growth', l: 'Croissance' },
            { k: 'bloom', l: 'Floraison' },
            { k: 'flush', l: 'Rinçage' },
          ].map((f) => (
            <TouchableOpacity
              key={f.k}
              style={[styles.chip, filter === f.k && styles.chipActive]}
              onPress={() => setFilter(f.k)}
            >
              <Text
                style={[
                  styles.chipText,
                  filter === f.k && styles.chipTextActive,
                ]}
              >
                {f.l}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Liste des arrosages */}
        {filtered.map((s) => {
          const isDone = Boolean(doneMap[s.id]);
          return (
            <View key={s.id}>
              <TouchableOpacity
                style={[styles.sessionCard, isDone && styles.sessionDone]}
                onPress={() => toggleDone(s.id)}
              >
                <View style={styles.sessionHeader}>
                  <View style={styles.rowCenter}>
                    <Text style={styles.checkbox}>{isDone ? '✅' : '⬜'}</Text>
                    <Text style={styles.sessionTitle}>
                      {s.id} • Sem. {s.week} ({s.dateLabel})
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: getPhaseColor(s.phase) },
                    ]}
                  >
                    <Text style={styles.badgeText}>{getPhaseLabel(s.phase)}</Text>
                  </View>
                </View>

                <Text style={styles.sessionNote}>{s.note}</Text>

                {s.phase === 'flush' ? (
                  <Text style={styles.flushText}>
                    💧 Eau claire uniquement ({vol} L)
                  </Text>
                ) : (
                  <View style={styles.doseRow}>
                    <Text style={styles.doseText}>
                      Grow: {s.grow} ml/L ({(s.grow * vol).toFixed(0)} ml)
                    </Text>
                    <Text style={styles.doseText}>
                      Bloom: {s.bloom} ml/L ({(s.bloom * vol).toFixed(0)} ml)
                    </Text>
                    <Text style={styles.doseText}>
                      Top: {s.top} ml/L ({(s.top * vol).toFixed(0)} ml)
                    </Text>
                  </View>
                )}

                {s.isExtra && (
                  <TouchableOpacity
                    style={styles.removeBtn}
                    onPress={() =>
                      setExtraGrowth((prev) => Math.max(0, prev - 1))
                    }
                  >
                    <Text style={styles.removeBtnText}>× Retirer</Text>
                  </TouchableOpacity>
                )}
              </TouchableOpacity>

              {s.index === lastGrowthIndex &&
                filter !== 'bloom' &&
                filter !== 'flush' && (
                  <TouchableOpacity
                    style={styles.addGrowthBtn}
                    onPress={() => setExtraGrowth((prev) => prev + 1)}
                  >
                    <Text style={styles.addGrowthText}>
                      + Prolonger croissance (palissage • 3 ml/L Grow)
                    </Text>
                  </TouchableOpacity>
                )}
            </View>
          );
        })}

        {/* Tableau récapitulatif */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Récapitulatif calendrier</Text>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, { flex: 1 }]}>ID</Text>
            <Text style={[styles.th, { flex: 1.2 }]}>Date</Text>
            <Text style={[styles.th, { flex: 1 }]}>Grow</Text>
            <Text style={[styles.th, { flex: 1 }]}>Bloom</Text>
            <Text style={[styles.th, { flex: 1 }]}>Top</Text>
          </View>
          {schedule.map((s) => (
            <View key={`t-${s.id}`} style={styles.tableRow}>
              <Text style={[styles.td, { flex: 1, fontWeight: '700' }]}>
                {s.id}
              </Text>
              <Text style={[styles.td, { flex: 1.2 }]}>{s.dateLabel}</Text>
              <Text style={[styles.td, { flex: 1 }]}>{s.grow * vol} ml</Text>
              <Text style={[styles.td, { flex: 1 }]}>{s.bloom * vol} ml</Text>
              <Text style={[styles.td, { flex: 1 }]}>{s.top * vol} ml</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { padding: 14, paddingBottom: 40 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: { fontSize: 22, fontWeight: '800', color: '#14532d' },
  resetBtn: {
    backgroundColor: '#be123c',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  resetBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  subtitle: { fontSize: 13, color: '#166534', marginTop: 2, marginBottom: 12 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  row: { flexDirection: 'row', gap: 10 },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  inputGroup: { flex: 1 },
  label: { fontSize: 12, color: '#4b5563', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    backgroundColor: '#f9fafb',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#e5e7eb',
  },
  chipActive: { backgroundColor: '#15803d' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  chipTextActive: { color: '#fff' },
  totalsRow: { flexDirection: 'row', gap: 8 },
  totalBox: { flex: 1, borderRadius: 8, padding: 8, alignItems: 'center' },
  totalLabel: { fontSize: 11, fontWeight: '600', color: '#374151' },
  totalValue: { fontSize: 15, fontWeight: '800', marginTop: 2 },
  sessionCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#15803d',
  },
  sessionDone: { opacity: 0.6 },
  sessionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  checkbox: { fontSize: 16, marginRight: 6 },
  sessionTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  sessionNote: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  doseRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  doseText: { fontSize: 12, fontWeight: '600', color: '#1f2937' },
  flushText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369a1',
    marginTop: 6,
  },
  removeBtn: { alignSelf: 'flex-end', marginTop: 6 },
  removeBtnText: { fontSize: 12, color: '#be123c', fontWeight: '700' },
  addGrowthBtn: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#15803d',
    borderStyle: 'dashed',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    marginBottom: 10,
  },
  addGrowthText: { color: '#15803d', fontWeight: '700', fontSize: 12 },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#d1d5db',
    paddingBottom: 4,
    marginBottom: 4,
  },
  th: { fontSize: 11, fontWeight: '700', color: '#374151' },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 4,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f3f4f6',
  },
  td: { fontSize: 11, color: '#1f2937' },
});
