import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  TextInput, SafeAreaView, StatusBar, Alert, Modal,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@fraisiertrack_biobizz_v4';

const GROWTH = [
  { phase: 'growth', grow: 1, bloom: 0, top: 0, note: 'Debut croissance' },
  { phase: 'growth', grow: 1, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 2, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 2, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 2, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 3, bloom: 0, top: 0, note: 'Pic croissance' },
  { phase: 'growth', grow: 3, bloom: 0, top: 0, note: 'Pre-flo' },
  { phase: 'growth', grow: 3, bloom: 0, top: 0, note: 'Fin croissance' },
];

const BLOOM_FLUSH = [
  { phase: 'bloom', grow: 2, bloom: 1, top: 1, note: 'Transition flo' },
  { phase: 'bloom', grow: 2, bloom: 1, top: 1, note: 'Debut flo' },
  { phase: 'bloom', grow: 2, bloom: 2, top: 1, note: 'Floraison' },
  { phase: 'bloom', grow: 1, bloom: 2, top: 2, note: 'Floraison' },
  { phase: 'bloom', grow: 1, bloom: 3, top: 2, note: 'Pleine flo' },
  { phase: 'bloom', grow: 1, bloom: 3, top: 3, note: 'Pleine flo' },
  { phase: 'bloom', grow: 0, bloom: 3, top: 3, note: 'Fin flo' },
  { phase: 'bloom', grow: 0, bloom: 3, top: 3, note: 'Fin flo' },
  { phase: 'flush', grow: 0, bloom: 0, top: 0, note: 'Rincage eau claire' },
  { phase: 'flush', grow: 0, bloom: 0, top: 0, note: 'Rincage final' },
];

const todayStr = () => new Date().toISOString().slice(0, 10);

function addDays(dateStr, days) {
  const d = new Date(`${(dateStr || '').trim()}T09:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setTime(d.getTime() + days * 86400000);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

const getHum = (week, phase) =>
  phase === 'bloom' || phase === 'flush' ? 55 : week <= 4 ? 80 : 65;

function getSugVol(idx, growthCount, maxVol) {
  if (idx < 6) return Math.min(5, maxVol);
  if (idx < Math.max(6, Math.ceil(growthCount / 2))) return Math.min(10, maxVol);
  return maxVol;
}

const fmtL = (v) => `${Math.round(v * 10) / 10} L`;
const fmtMl = (v) => `${Math.round(v * 10) / 10} ml`;

export default function App() {
  const [tab, setTab] = useState('track');
  const [name, setName] = useState('Culture #1');
  const [startDate, setStartDate] = useState(todayStr);
  const [liters, setLiters] = useState('15');
  const [intervalDays, setIntervalDays] = useState(3.5);
  const [extraGrowth, setExtraGrowth] = useState(0);
  const [doneMap, setDoneMap] = useState({});
  const [unlockedSteps, setUnlockedSteps] = useState(0);
  const [filter, setFilter] = useState('all');
  const [cultures, setCultures] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [harvestInput, setHarvestInput] = useState('');
  const [nextNameInput, setNextNameInput] = useState('');
  const loaded = useRef(false);

  useEffect(() => {
    let ok = true;
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!ok || !raw) return;
        const s = JSON.parse(raw);
        if (s.name) setName(s.name);
        if (s.startDate) setStartDate(s.startDate);
        if (s.liters) setLiters(s.liters);
        if (typeof s.intervalDays === 'number') setIntervalDays(s.intervalDays);
        if (typeof s.extraGrowth === 'number') setExtraGrowth(s.extraGrowth);
        if (s.doneMap && typeof s.doneMap === 'object') setDoneMap(s.doneMap);
        if (typeof s.unlockedSteps === 'number') setUnlockedSteps(s.unlockedSteps);
        if (s.filter) setFilter(s.filter);
        if (Array.isArray(s.cultures)) setCultures(s.cultures);
      })
      .catch(() => {})
      .finally(() => { if (ok) loaded.current = true; });
    return () => { ok = false; };
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem(
      KEY,
      JSON.stringify({
        name, startDate, liters, intervalDays,
        extraGrowth, doneMap, unlockedSteps, filter, cultures,
      })
    ).catch(() => {});
  }, [name, startDate, liters, intervalDays, extraGrowth, doneMap, unlockedSteps, filter, cultures]);

  const maxVol = useMemo(() => {
    const n = parseFloat(String(liters).replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 15;
  }, [liters]);

  const schedule = useMemo(() => {
    const extra = Array.from({ length: extraGrowth }, (_, i) => ({
      phase: 'growth', grow: 3, bloom: 0, top: 0, isExtra: true, note: `Palissage +${i + 1}`,
    }));
    const list = [...GROWTH, ...extra, ...BLOOM_FLUSH];
    const gCount = GROWTH.length + extra.length;
    const planned = list.map((_, i) => getSugVol(i, gCount, maxVol));

    const steps = [];
    for (let i = 1; i < planned.length; i += 1) {
      if (planned[i] > planned[i - 1]) {
        steps.push({ index: i, fromVol: planned[i - 1], toVol: planned[i] });
      }
    }

    let curVol = planned[0] || maxVol;
    let cursor = 0;

    return list.map((item, idx) => {
      const week = Math.floor(idx / 2) + 1;
      const st = steps[cursor] || null;
      if (st && idx >= st.index && cursor < unlockedSteps) {
        curVol = st.toVol;
        cursor += 1;
      }
      const nextSt = steps[cursor] || null;
      const pendingStep =
        nextSt && idx === nextSt.index && cursor >= unlockedSteps ? nextSt : null;

      return {
        ...item,
        id: `A${idx + 1}`,
        index: idx,
        week,
        humidity: getHum(week, item.phase),
        sessionVol: curVol,
        pendingStep,
        dateLabel: addDays(startDate, idx * intervalDays),
      };
    });
  }, [startDate, intervalDays, extraGrowth, maxVol, unlockedSteps]);

  const totals = useMemo(
    () =>
      schedule.reduce(
        (acc, s) => ({
          grow: acc.grow + s.grow * s.sessionVol,
          bloom: acc.bloom + s.bloom * s.sessionVol,
          top: acc.top + s.top * s.sessionVol,
        }),
        { grow: 0, bloom: 0, top: 0 }
      ),
    [schedule]
  );

  const filtered = useMemo(
    () => (filter === 'all' ? schedule : schedule.filter((s) => s.phase === filter)),
    [schedule, filter]
  );

  const askStepValidation = (st) => {
    Alert.alert(
      'Passage litrage superieur',
      `Passer de ${fmtL(st.fromVol)} a ${fmtL(st.toVol)} ?`,
      [
        { text: 'Garder', style: 'cancel' },
        { text: `Valider ${fmtL(st.toVol)}`, onPress: () => setUnlockedSteps((p) => p + 1) },
      ]
    );
  };

  const resetCulture = (archive) => {
    const fresh = todayStr();
    const nextN = (nextNameInput || '').trim() || `Culture #${cultures.length + 2}`;
    if (archive) {
      const g = parseFloat(String(harvestInput || '0').replace(',', '.'));
      const entry = {
        id: String(Date.now()),
        name: (name || '').trim() || `Culture #${cultures.length + 1}`,
        startDate,
        endDate: fresh,
        maxVol,
        intervalDays,
        done: Object.values(doneMap).filter(Boolean).length,
        total: schedule.length,
        growMl: Math.round(totals.grow),
        bloomMl: Math.round(totals.bloom),
        topMl: Math.round(totals.top),
        grams: Number.isFinite(g) && g >= 0 ? g : 0,
      };
      setCultures((prev) => [entry, ...prev]);
    }
    setName(nextN);
    setStartDate(fresh);
    setLiters('15');
    setIntervalDays(3.5);
    setExtraGrowth(0);
    setDoneMap({});
    setUnlockedSteps(0);
    setFilter('all');
    setModalOpen(false);
  };

  const doneCount = Object.values(doneMap).filter(Boolean).length;
  const lastGrowthIdx = 7 + extraGrowth;
  const totalGrams = cultures.reduce((a, c) => a + (c.grams || 0), 0);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#f0fdf4" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>FraisierTrack Biobizz</Text>
          {tab === 'track' && (
            <TouchableOpacity
              style={styles.resetBtn}
              onPress={() => {
                setHarvestInput('');
                setNextNameInput(`Culture #${cultures.length + 2}`);
                setModalOpen(true);
              }}
            >
              <Text style={styles.resetBtnText}>Reinitialiser</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.navRow}>
          <TouchableOpacity
            style={[styles.navBtn, tab === 'track' && styles.navBtnActive]}
            onPress={() => setTab('track')}
          >
            <Text style={[styles.navText, tab === 'track' && styles.navTextActive]}>
              Suivi en cours
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.navBtn, tab === 'cultures' && styles.navBtnActive]}
            onPress={() => setTab('cultures')}
          >
            <Text style={[styles.navText, tab === 'cultures' && styles.navTextActive]}>
              Cultures ({cultures.length})
            </Text>
          </TouchableOpacity>
        </View>

        {tab === 'track' ? (
          <>
            <Text style={styles.sub}>
              {name} - 5 pots - Max {fmtL(maxVol)} - {schedule.length} sessions
            </Text>

            <View style={styles.banner}>
              <Text style={styles.bannerText}>
                Eau : ~5 L (sem. 1-3) -&gt; ~10 L (sem. 4+) -&gt; {fmtL(maxVol)} | Hum. : 80% (S1-4), 65% (S5+ crois.), 55% (flo)
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.secTitle}>Parametres</Text>
              <Text style={styles.lbl}>Nom culture</Text>
              <TextInput style={styles.inp} value={name} onChangeText={setName} />
              <View style={[styles.row, { marginTop: 8 }]}>
                <View style={styles.col}>
                  <Text style={styles.lbl}>Volume max (L)</Text>
                  <TextInput
                    style={styles.inp}
                    keyboardType="decimal-pad"
                    value={liters}
                    onChangeText={setLiters}
                  />
                </View>
                <View style={styles.col}>
                  <Text style={styles.lbl}>Debut (AAAA-MM-JJ)</Text>
                  <TextInput style={styles.inp} value={startDate} onChangeText={setStartDate} />
                </View>
              </View>
              <Text style={[styles.lbl, { marginTop: 8 }]}>Intervalle</Text>
              <View style={styles.chips}>
                {[3, 3.5, 4].map((d) => (
                  <TouchableOpacity
                    key={String(d)}
                    style={[styles.chip, intervalDays === d && styles.chipOn]}
                    onPress={() => setIntervalDays(d)}
                  >
                    <Text style={[styles.chipTxt, intervalDays === d && styles.chipTxtOn]}>
                      {d} jours
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.secTitle}>
                Totaux engrais ({doneCount}/{schedule.length} faits)
              </Text>
              <View style={styles.row}>
                <View style={[styles.box, { backgroundColor: '#dcfce7' }]}>
                  <Text style={styles.boxLbl}>Bio.Grow</Text>
                  <Text style={[styles.boxVal, { color: '#15803d' }]}>{fmtMl(totals.grow)}</Text>
                </View>
                <View style={[styles.box, { backgroundColor: '#ffe4e6' }]}>
                  <Text style={styles.boxLbl}>Bio.Bloom</Text>
                  <Text style={[styles.boxVal, { color: '#be123c' }]}>{fmtMl(totals.bloom)}</Text>
                </View>
                <View style={[styles.box, { backgroundColor: '#fef3c7' }]}>
                  <Text style={styles.boxLbl}>Top.Max</Text>
                  <Text style={[styles.boxVal, { color: '#b45309' }]}>{fmtMl(totals.top)}</Text>
                </View>
              </View>
            </View>

            <View style={styles.chips}>
              {[
                { k: 'all', l: 'Tout' },
                { k: 'growth', l: 'Croissance' },
                { k: 'bloom', l: 'Floraison' },
                { k: 'flush', l: 'Rincage' },
              ].map((f) => (
                <TouchableOpacity
                  key={f.k}
                  style={[styles.chip, filter === f.k && styles.chipOn]}
                  onPress={() => setFilter(f.k)}
                >
                  <Text style={[styles.chipTxt, filter === f.k && styles.chipTxtOn]}>
                    {f.l}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {filtered.map((s) => {
              const done = Boolean(doneMap[s.id]);
              const pLabel = s.phase === 'growth' ? 'Croissance' : s.phase === 'bloom' ? 'Floraison' : 'Rincage';
              const pColor = s.phase === 'growth' ? '#15803d' : s.phase === 'bloom' ? '#be123c' : '#0369a1';
              return (
                <View key={s.id}>
                  {s.pendingStep && (
                    <TouchableOpacity
                      style={styles.gateBtn}
                      onPress={() => askStepValidation(s.pendingStep)}
                    >
                      <Text style={styles.gateTxt}>
                        Valider passage {fmtL(s.pendingStep.fromVol)} -&gt; {fmtL(s.pendingStep.toVol)}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.sCard, done && styles.sDone]}
                    onPress={() => setDoneMap((p) => ({ ...p, [s.id]: !p[s.id] }))}
                  >
                    <View style={styles.sTop}>
                      <Text style={styles.sTitle}>
                        {done ? '[OK] ' : '[ ] '}
                        {s.id} - Sem. {s.week} ({s.dateLabel})
                      </Text>
                      <View style={[styles.badge, { backgroundColor: pColor }]}>
                        <Text style={styles.badgeTxt}>{pLabel}</Text>
                      </View>
                    </View>
                    <Text style={styles.sNote}>
                      {s.note} - {fmtL(s.sessionVol)} - Hum. {s.humidity}%
                    </Text>
                    {s.phase === 'flush' ? (
                      <Text style={styles.flushTxt}>Eau claire ({fmtL(s.sessionVol)})</Text>
                    ) : (
                      <Text style={styles.doseTxt}>
                        Grow: {s.grow} ml/L ({fmtMl(s.grow * s.sessionVol)}) | Bloom: {s.bloom} ml/L ({fmtMl(s.bloom * s.sessionVol)}) | Top: {s.top} ml/L ({fmtMl(s.top * s.sessionVol)})
                      </Text>
                    )}
                    {s.isExtra && (
                      <TouchableOpacity onPress={() => setExtraGrowth((p) => Math.max(0, p - 1))}>
                        <Text style={styles.delTxt}>x Retirer</Text>
                      </TouchableOpacity>
                    )}
                  </TouchableOpacity>

                  {s.index === lastGrowthIdx && filter !== 'bloom' && filter !== 'flush' && (
                    <TouchableOpacity
                      style={styles.addBtn}
                      onPress={() => setExtraGrowth((p) => p + 1)}
                    >
                      <Text style={styles.addTxt}>+ Prolonger croissance (palissage)</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}

            <View style={styles.card}>
              <Text style={styles.secTitle}>Recapitulatif calendrier</Text>
              <View style={styles.tRow}>
                <Text style={[styles.th, { flex: 0.8 }]}>ID</Text>
                <Text style={[styles.th, { flex: 1 }]}>Date</Text>
                <Text style={[styles.th, { flex: 0.85 }]}>Eau</Text>
                <Text style={[styles.th, { flex: 0.8 }]}>Hum.</Text>
                <Text style={[styles.th, { flex: 0.95 }]}>Grow</Text>
                <Text style={[styles.th, { flex: 0.95 }]}>Bloom</Text>
                <Text style={[styles.th, { flex: 0.95 }]}>Top</Text>
              </View>
              {schedule.map((s) => (
                <View key={`t-${s.id}`} style={styles.tRow}>
                  <Text style={[styles.td, { flex: 0.8, fontWeight: '700' }]}>{s.id}</Text>
                  <Text style={[styles.td, { flex: 1 }]}>{s.dateLabel}</Text>
                  <Text style={[styles.td, { flex: 0.85 }]}>{fmtL(s.sessionVol)}</Text>
                  <Text style={[styles.td, { flex: 0.8 }]}>{s.humidity}%</Text>
                  <Text style={[styles.td, { flex: 0.95 }]}>{fmtMl(s.grow * s.sessionVol)}</Text>
                  <Text style={[styles.td, { flex: 0.95 }]}>{fmtMl(s.bloom * s.sessionVol)}</Text>
                  <Text style={[styles.td, { flex: 0.95 }]}>{fmtMl(s.top * s.sessionVol)}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <View>
            <View style={styles.card}>
              <Text style={styles.secTitle}>Cultures enregistrees</Text>
              <Text style={styles.sub}>
                {cultures.length} culture(s) - Total recolte : {totalGrams} g
              </Text>
            </View>
            {cultures.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.sNote}>Aucune culture enregistree pour l instant.</Text>
              </View>
            ) : (
              cultures.map((c) => (
                <View key={c.id} style={styles.card}>
                  <View style={styles.sTop}>
                    <Text style={styles.sTitle}>{c.name}</Text>
                    <Text style={styles.gramBadge}>{c.grams} g</Text>
                  </View>
                  <Text style={styles.sNote}>
                    {c.startDate} -&gt; {c.endDate} | Max {fmtL(c.maxVol)} | {c.intervalDays} j
                  </Text>
                  <Text style={styles.sNote}>
                    Sessions: {c.done}/{c.total} | Grow {c.growMl} ml - Bloom {c.bloomMl} ml - Top {c.topMl} ml
                  </Text>
                  <TouchableOpacity
                    onPress={() => setCultures((prev) => prev.filter((x) => x.id !== c.id))}
                  >
                    <Text style={styles.delTxt}>Supprimer</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.secTitle}>Cloturer et nouvelle culture</Text>
            <Text style={styles.lbl}>Grammes recoltes (g)</Text>
            <TextInput
              style={styles.inp}
              keyboardType="decimal-pad"
              value={harvestInput}
              onChangeText={setHarvestInput}
              placeholder="Ex. 350"
            />
            <Text style={[styles.lbl, { marginTop: 8 }]}>Nom prochaine culture</Text>
            <TextInput
              style={styles.inp}
              value={nextNameInput}
              onChangeText={setNextNameInput}
            />
            <TouchableOpacity style={styles.mSave} onPress={() => resetCulture(true)}>
              <Text style={styles.mBtnTxt}>Enregistrer dans Cultures et reinitialiser</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.mReset} onPress={() => resetCulture(false)}>
              <Text style={styles.
