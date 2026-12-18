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
  Modal,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@fraisiertrack_biobizz_pro_v1';

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const NOTIF_IDS_KEY = '@fraisiertrack_notif_ids_v1';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function ensureWateringChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('watering-4d', {
      name: 'Rappels arrosage (4j)',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
  }
}

async function clearScheduledWateringNotifs() {
  try {
    const raw = await AsyncStorage.getItem(NOTIF_IDS_KEY);
    if (raw) {
      const ids = JSON.parse(raw);
      if (Array.isArray(ids)) {
        await Promise.all(
          ids.map((id) =>
            Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
          )
        );
      }
    }
    await AsyncStorage.removeItem(NOTIF_IDS_KEY);
  } catch (err) {
    console.log('Notif clear error:', err);
  }
}

async function scheduleWateringEvery4Days({
  cultureName,
  startDateStr,
  sessionsCount,
  hour = 9,
  minute = 0,
}) {
  const perms = await Notifications.requestPermissionsAsync();
  if (perms.status !== 'granted') {
    return { ok: false, reason: 'denied' };
  }

  await ensureWateringChannel();
  await clearScheduledWateringNotifs();

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(startDateStr || '').trim());
  const now = Date.now();
  const baseDate = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), hour, minute, 0, 0)
    : new Date(now + 4 * 24 * 60 * 60 * 1000);

  const stepMs = 4 * 24 * 60 * 60 * 1000;
  const total = Math.max(1, Number(sessionsCount) || 18);
  const ids = [];

  for (let i = 0; i < total; i += 1) {
    const triggerDate = new Date(baseDate.getTime() + i * stepMs);
    if (triggerDate.getTime() <= now) {
      continue;
    }
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `${cultureName} — Arrosage`,
        body: `Rappel tous les 4 jours (J+${i * 4}) : va arroser tes fraisiers.`,
        channelId: 'watering-4d',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
      },
    });
    ids.push(id);
  }

  await AsyncStorage.setItem(NOTIF_IDS_KEY, JSON.stringify(ids));
  return { ok: true, count: ids.length };
}

const BASE_GROWTH = [
  { phase: 'growth', grow: 1, bloom: 0, top: 0, note: 'Debut croissance' },
  { phase: 'growth', grow: 1, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 2, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 2, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 2, bloom: 0, top: 0, note: 'Croissance' },
  { phase: 'growth', grow: 3, bloom: 0, top: 0, note: 'Pic croissance' },
  { phase: 'growth', grow: 3, bloom: 0, top: 0, note: 'Pre-flo' },
  { phase: 'growth', grow: 3, bloom: 0, top: 0, note: 'Fin croissance' },
];

const BLOOM_AND_FLUSH = [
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
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  d.setTime(d.getTime() + days * 24 * 60 * 60 * 1000);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function getTargetHumidity(week, phase) {
  if (phase === 'bloom' || phase === 'flush') {
    return 55;
  }
  if (week <= 4) {
    return 80;
  }
  return 65;
}

function getSuggestedVolume(index, totalGrowthSessions, maxVol) {
  if (index < 4) {
    return Math.min(5, maxVol);
  }
  const step10Cutoff = Math.max(6, totalGrowthSessions - 1);
  if (index < step10Cutoff) {
    return Math.min(10, maxVol);
  }
  return maxVol;
}

function formatMl(val) {
  const rounded = Math.round(val * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} ml`;
}

function formatLiters(val) {
  const rounded = Math.round(val * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} L`;
}

function getPhaseLabel(phase) {
  if (phase === 'growth') {
    return 'Croissance';
  }
  if (phase === 'bloom') {
    return 'Floraison';
  }
  return 'Rincage';
}

function getPhaseColor(phase) {
  if (phase === 'growth') {
    return '#15803d';
  }
  if (phase === 'bloom') {
    return '#be123c';
  }
  return '#0369a1';
}

export default function App() {
  const [activeTab, setActiveTab] = useState('track');
  const [cultureName, setCultureName] = useState('Culture #1');
  const [startDate, setStartDate] = useState(getTodayStr);
  const [liters, setLiters] = useState('15');
  const [intervalDays, setIntervalDays] = useState(3.5);
  const [extraGrowth, setExtraGrowth] = useState(0);
  const [doneMap, setDoneMap] = useState({});
  const [unlockedStepCount, setUnlockedStepCount] = useState(0);
  const [filter, setFilter] = useState('all');
  const [savedCultures, setSavedCultures] = useState([]);

  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [harvestGramsInput, setHarvestGramsInput] = useState('');
  const [nextCultureNameInput, setNextCultureNameInput] = useState('');

  const isLoadedRef = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) {
          return;
        }
        const saved = JSON.parse(raw);
        if (typeof saved.cultureName === 'string' && saved.cultureName.length > 0) {
          setCultureName(saved.cultureName);
        }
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
        if (typeof saved.unlockedStepCount === 'number' && saved.unlockedStepCount >= 0) {
          setUnlockedStepCount(saved.unlockedStepCount);
        }
        if (typeof saved.filter === 'string') {
          setFilter(saved.filter);
        }
        if (Array.isArray(saved.savedCultures)) {
          setSavedCultures(saved.savedCultures);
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
    if (!isLoadedRef.current) {
      return;
    }
    const payload = JSON.stringify({
      cultureName,
      startDate,
      liters,
      intervalDays,
      extraGrowth,
      doneMap,
      unlockedStepCount,
      filter,
      savedCultures,
    });
    AsyncStorage.setItem(STORAGE_KEY, payload).catch((err) => {
      console.log('AsyncStorage save error:', err);
    });
  }, [
    cultureName,
    startDate,
    liters,
    intervalDays,
    extraGrowth,
    doneMap,
    unlockedStepCount,
    filter,
    savedCultures,
  ]);

  const maxVol = useMemo(() => {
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

    const combined = [...BASE_GROWTH, ...extra, ...BLOOM_AND_FLUSH];
    const totalGrowthSessions = BASE_GROWTH.length + extra.length;

    const plannedVolumes = combined.map((_, idx) =>
      getSuggestedVolume(idx, totalGrowthSessions, maxVol)
    );

    const stepIndices = [];
    for (let i = 1; i < plannedVolumes.length; i += 1) {
      if (plannedVolumes[i] > plannedVolumes[i - 1]) {
        stepIndices.push({
          index: i,
          fromVol: plannedVolumes[i - 1],
          toVol: plannedVolumes[i],
        });
      }
    }

    let currentVol = plannedVolumes[0] || maxVol;
    let nextStepCursor = 0;

    return combined.map((item, idx) => {
      const week = Math.floor(idx / 2) + 1;
      const nextStep = stepIndices[nextStepCursor] || null;
      const stepIsUnlocked =
        Boolean(nextStep) && nextStepCursor < unlockedStepCount;

      if (nextStep && idx >= nextStep.index && stepIsUnlocked) {
        currentVol = nextStep.toVol;
        nextStepCursor += 1;
      }

      const activeNextStep = stepIndices[nextStepCursor] || null;
      const canValidateStepHere =
        Boolean(activeNextStep) &&
        idx === activeNextStep.index &&
        nextStepCursor >= unlockedStepCount;

      return {
        ...item,
        id: `A${idx + 1}`,
        index: idx,
        week,
        humidity: getTargetHumidity(week, item.phase),
        sessionVol: currentVol,
        pendingStep: canValidateStepHere ? activeNextStep : null,
        dateLabel: addDays(startDate, idx * intervalDays),
      };
    });
  }, [startDate, intervalDays, extraGrowth, maxVol, unlockedStepCount]);

  const totals = useMemo(() => {
    return schedule.reduce(
      (acc, s) => ({
        grow: acc.grow + s.grow * s.sessionVol,
        bloom: acc.bloom + s.bloom * s.sessionVol,
        top: acc.top + s.top * s.sessionVol,
      }),
      { grow: 0, bloom: 0, top: 0 }
    );
  }, [schedule]);

  const filtered = useMemo(() => {
    if (filter === 'all') {
      return schedule;
    }
    return schedule.filter((s) => s.phase === filter);
  }, [schedule, filter]);

  const toggleDone = (id) => {
    setDoneMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

    const handleEnableWateringReminders = async () => {
    try {
      const res = await scheduleWateringEvery4Days({
        cultureName,
        startDateStr: startDate,
        sessionsCount: schedule.length,
        hour: 9,
        minute: 0,
      });
      if (!res.ok) {
        Alert.alert(
          'Permission refusee',
          'Autorise les notifications dans les parametres Android de FraisierTrack.'
        );
        return;
      }
      Alert.alert(
        'Rappels actives',
        `${res.count} notification(s) planifiee(s) tous les 4 jours a 09:00 a partir du ${startDate}.`
      );
    } catch (err) {
      Alert.alert('Erreur notif', String(err?.message || err));
    }
  };


  const handleValidateVolumeStep = (stepInfo) => {
    Alert.alert(
      'Valider le passage au litrage superieur',
      `Passer de ${formatLiters(stepInfo.fromVol)} a ${formatLiters(stepInfo.toVol)} par arrosage a partir de cette etape ?`,
      [
        { text: 'Garder litrage actuel', style: 'cancel' },
        {
          text: `Valider ${formatLiters(stepInfo.toVol)}`,
          onPress: () => setUnlockedStepCount((prev) => prev + 1),
        },
      ]
    );
  };

  const openResetModal = () => {
    const nextNum = savedCultures.length + 2;
    setHarvestGramsInput('');
    setNextCultureNameInput(`Culture #${nextNum}`);
    setResetModalVisible(true);
  };

  const applyFreshCulture = (shouldArchive, gramsRaw, nextNameRaw) => {
    const freshDate = getTodayStr();
    const cleanedNextName =
      (nextNameRaw || '').trim() || `Culture #${savedCultures.length + 2}`;

    let updatedArchives = savedCultures;
    if (shouldArchive) {
      const parsedGrams = parseFloat(String(gramsRaw || '0').replace(',', '.'));
      const grams =
        Number.isFinite(parsedGrams) && parsedGrams >= 0 ? parsedGrams : 0;
      const doneCount = Object.values(doneMap).filter(Boolean).length;

      const archiveEntry = {
        id: `${Date.now()}`,
        name: (cultureName || '').trim() || `Culture #${savedCultures.length + 1}`,
        startDate,
        endDate: freshDate,
        maxLiters: maxVol,
        intervalDays,
        sessionsDone: doneCount,
        sessionsTotal: schedule.length,
        totalGrowMl: Math.round(totals.grow),
        totalBloomMl: Math.round(totals.bloom),
        totalTopMl: Math.round(totals.top),
        harvestGrams: grams,
      };
      updatedArchives = [archiveEntry, ...savedCultures];
    }

    setSavedCultures(updatedArchives);
    setCultureName(cleanedNextName);
    setStartDate(freshDate);
    setLiters('15');
    setIntervalDays(3.5);
    setExtraGrowth(0);
    setDoneMap({});
    setUnlockedStepCount(0);
    setFilter('all');
    setResetModalVisible(false);
    clearScheduledWateringNotifs();
    
  };

  const confirmArchiveAndReset = () => {
    applyFreshCulture(true, harvestGramsInput, nextCultureNameInput);
  };

  const confirmResetWithoutArchive = () => {
    Alert.alert(
      'Reinitialiser sans enregistrer',
      'Effacer la culture en cours sans l ajouter a l historique ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Effacer',
          style: 'destructive',
          onPress: () => applyFreshCulture(false, 0, nextCultureNameInput),
        },
      ]
    );
  };

  const deleteSavedCulture = (id) => {
    Alert.alert(
      'Supprimer cette culture',
      'Retirer cette fiche de l historique des cultures ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            setSavedCultures((prev) => prev.filter((c) => c.id !== id));
          },
        },
      ]
    );
  };

  const completedCount = Object.values(doneMap).filter(Boolean).length;
  const lastGrowthIndex = 7 + extraGrowth;

  const totalAllHarvestGrams = useMemo(() => {
    return savedCultures.reduce(
      (sum, c) => sum + (Number(c.harvestGrams) || 0),
      0
    );
  }, [savedCultures]);
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#f0fdf4" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>FraisierTrack Biobizz</Text>
          {activeTab === 'track' && (
            <TouchableOpacity style={styles.resetBtn} onPress={openResetModal}>
              <Text style={styles.resetBtnText}>Reinitialiser</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.navRow}>
          <TouchableOpacity
            style={[styles.navTab, activeTab === 'track' && styles.navTabActive]}
            onPress={() => setActiveTab('track')}
          >
            <Text
              style={[
                styles.navTabText,
                activeTab === 'track' && styles.navTabTextActive,
              ]}
            >
              Suivi en cours
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.navTab, activeTab === 'cultures' && styles.navTabActive]}
            onPress={() => setActiveTab('cultures')}
          >
            <Text
              style={[
                styles.navTabText,
                activeTab === 'cultures' && styles.navTabTextActive,
              ]}
            >
              Cultures ({savedCultures.length})
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'track' ? (
          <>
            <Text style={styles.subtitle}>
              {cultureName} - 5 pots - Max {formatLiters(maxVol)} - {schedule.length}{' '}
              sessions ({Math.ceil(schedule.length / 2)} semaines)
            </Text>

            <View style={styles.humidityBanner}>
              <Text style={styles.humidityBannerTitle}>
                Humidite et paliers d eau progressifs :
              </Text>
              <Text style={styles.humidityBannerText}>
                Sem. 1-3 : ~5 L (80% hum.) - Sem. 4-mi-crois. : ~10 L (80%-65%) - Suite :{' '}
                {formatLiters(maxVol)} (65% puis 55% flo)
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Parametres</Text>
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Nom de la culture en cours</Text>
                <TextInput
                  style={styles.input}
                  value={cultureName}
                  onChangeText={setCultureName}
                  placeholder="Ex. Culture #1"
                />
              </View>
              <View style={styles.row}>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Volume max (L)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    value={liters}
                    onChangeText={setLiters}
                  />
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Debut (AAAA-MM-JJ)</Text>
                  <TextInput
                    style={styles.input}
                    value={startDate}
                    onChangeText={setStartDate}
                  />
                </View>
              </View>
              <Text style={[styles.label, styles.mt10]}>Intervalle d arrosage</Text>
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
                                <TouchableOpacity
                style={styles.notifBtn}
                onPress={handleEnableWateringReminders}
              >
                <Text style={styles.notifBtnText}>
                  Activer rappel auto tous les 4 jours (09:00)
                </Text>
              </TouchableOpacity>
                  
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                Totaux d engrais ({completedCount}/{schedule.length} faits)
              </Text>
              <View style={styles.totalsRow}>
                <View style={[styles.totalBox, styles.growBox]}>
                  <Text style={styles.totalLabel}>Bio.Grow</Text>
                  <Text style={[styles.totalValue, styles.growText]}>
                    {formatMl(totals.grow)}
                  </Text>
                </View>
                <View style={[styles.totalBox, styles.bloomBox]}>
                  <Text style={styles.totalLabel}>Bio.Bloom</Text>
                  <Text style={[styles.totalValue, styles.bloomText]}>
                    {formatMl(totals.bloom)}
                  </Text>
                </View>
                <View style={[styles.totalBox, styles.topBox]}>
                  <Text style={styles.totalLabel}>Top.Max</Text>
                  <Text style={[styles.totalValue, styles.topText]}>
                    {formatMl(totals.top)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.chipRow}>
              {[
                { k: 'all', l: 'Tout' },
                { k: 'growth', l: 'Croissance' },
                { k: 'bloom', l: 'Floraison' },
                { k: 'flush', l: 'Rincage' },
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

            {filtered.map((s) => {
              const isDone = Boolean(doneMap[s.id]);
              return (
                <View key={s.id}>
                  {s.pendingStep && (
                    <TouchableOpacity
                      style={styles.stepGateBanner}
                      onPress={() => handleValidateVolumeStep(s.pendingStep)}
                    >
                      <Text style={styles.stepGateTitle}>
                        Palier suivant : {formatLiters(s.pendingStep.fromVol)} -&gt;{' '}
                        {formatLiters(s.pendingStep.toVol)}
                      </Text>
                      <Text style={styles.stepGateSub}>
                        Appuyer pour valider le passage au litrage superieur selon la croissance
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.sessionCard, isDone && styles.sessionDone]}
                    onPress={() => toggleDone(s.id)}
                  >
                    <View style={styles.sessionHeader}>
                      <View style={styles.rowCenter}>
                        <Text style={styles.checkbox}>{isDone ? '[OK]' : '[ ]'}</Text>
                        <Text style={styles.sessionTitle}>
                          {s.id} - Sem. {s.week} ({s.dateLabel})
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: getPhaseColor(s.phase) },
                        ]}
                      >
                        <Text style={styles.badgeText}>
                          {getPhaseLabel(s.phase)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.metaLine}>
                      <Text style={styles.sessionNote}>
                        {s.note} - {formatLiters(s.sessionVol)}
                      </Text>
                      <Text style={styles.humidityTag}>Hum. {s.humidity}%</Text>
                    </View>

                    {s.phase === 'flush' ? (
                      <Text style={styles.flushText}>
                        Eau claire uniquement ({formatLiters(s.sessionVol)})
                      </Text>
                    ) : (
                      <View style={styles.doseRow}>
                        <Text style={styles.doseText}>
                          Grow: {s.grow} ml/L ({formatMl(s.grow * s.sessionVol)})
                        </Text>
                        <Text style={styles.doseText}>
                          Bloom: {s.bloom} ml/L ({formatMl(s.bloom * s.sessionVol)})
                        </Text>
                        <Text style={styles.doseText}>
                          Top: {s.top} ml/L ({formatMl(s.top * s.sessionVol)})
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
                        <Text style={styles.removeBtnText}>x Retirer</Text>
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
                          + Prolonger croissance (palissage - 3 ml/L Grow - 65% hum.)
                        </Text>
                      </TouchableOpacity>
                    )}
                </View>
              );
            })}

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Recapitulatif calendrier</Text>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, styles.colId]}>ID</Text>
                <Text style={[styles.th, styles.colDate]}>Date</Text>
                <Text style={[styles.th, styles.colWater]}>Eau</Text>
                <Text style={[styles.th, styles.colHum]}>Hum.</Text>
                <Text style={[styles.th, styles.colDose]}>Grow</Text>
                <Text style={[styles.th, styles.colDose]}>Bloom</Text>
                <Text style={[styles.th, styles.colDose]}>Top</Text>
              </View>
              {schedule.map((s) => (
                <View key={`t-${s.id}`} style={styles.tableRow}>
                  <Text style={[styles.td, styles.colId, styles.tdBold]}>{s.id}</Text>
                  <Text style={[styles.td, styles.colDate]}>{s.dateLabel}</Text>
                  <Text style={[styles.td, styles.colWater]}>
                    {formatLiters(s.sessionVol)}
                  </Text>
                  <Text style={[styles.td, styles.colHum]}>{s.humidity}%</Text>
                  <Text style={[styles.td, styles.colDose]}>
                    {formatMl(s.grow * s.sessionVol)}
                  </Text>
                  <Text style={[styles.td, styles.colDose]}>
                    {formatMl(s.bloom * s.sessionVol)}
                  </Text>
                  <Text style={[styles.td, styles.colDose]}>
                    {formatMl(s.top * s.sessionVol)}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <View>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Historique des cultures</Text>
              <Text style={styles.archiveSummary}>
                {savedCultures.length} culture(s) enregistree(s) - Total recolte :{' '}
                <Text style={styles.archiveTotalHighlight}>{totalAllHarvestGrams} g</Text>
              </Text>
            </View>

            {savedCultures.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.emptyArchiveText}>
                  Aucune culture archivee pour l instant. Quand tu cliques sur
                  Reinitialiser dans le suivi, tu pourras enregistrer la culture
                  terminee avec ses grammes recoltes.
                </Text>
              </View>
            ) : (
              savedCultures.map((c) => (
                <View key={c.id} style={styles.archiveCard}>
                  <View style={styles.archiveTop}>
                    <View style={styles.flex1}>
                      <Text style={styles.archiveTitle}>{c.name}</Text>
                      <Text style={styles.archiveDates}>
                        Du {c.startDate} au {c.endDate} - Max {c.maxLiters} L /{' '}
                        {c.intervalDays} j
                      </Text>
                    </View>
                    <View style={styles.harvestBadge}>
                      <Text style={styles.harvestBadgeText}>{c.harvestGrams} g</Text>
                    </View>
                  </View>

                  <Text style={styles.archiveDetail}>
                    Sessions cochees : {c.sessionsDone}/{c.sessionsTotal}
                  </Text>
                  <Text style={styles.archiveDetail}>
                    Engrais prevus : Grow {c.totalGrowMl} ml - Bloom {c.totalBloomMl}{' '}
                    ml - Top {c.totalTopMl} ml
                  </Text>

                  <TouchableOpacity
                    style={styles.deleteArchiveBtn}
                    onPress={() => deleteSavedCulture(c.id)}
                  >
                    <Text style={styles.deleteArchiveText}>Supprimer</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={resetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setResetModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Cloturer et nouvelle culture</Text>
            <Text style={styles.modalDesc}>
              Enregistre {cultureName} dans l onglet Cultures avec le poids recolte, puis
              reinitialise le suivi.
            </Text>

            <Text style={styles.label}>Grammes recoltes sur cette culture (g)</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={harvestGramsInput}
              onChangeText={setHarvestGramsInput}
              placeholder="Ex. 420"
            />

            <Text style={[styles.label, styles.mt10]}>Nom de la prochaine culture</Text>
            <TextInput
              style={styles.input}
              value={nextCultureNameInput}
              onChangeText={setNextCultureNameInput}
              placeholder="Ex. Culture #2"
            />

            <TouchableOpacity
              style={styles.modalPrimaryBtn}
              onPress={confirmArchiveAndReset}
            >
              <Text style={styles.modalPrimaryBtnText}>
                Enregistrer dans Cultures et reinitialiser
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalSecondaryBtn}
              onPress={confirmResetWithoutArchive}
            >
              <Text style={styles.modalSecondaryBtnText}>
                Reinitialiser sans enregistrer
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={() => setResetModalVisible(false)}
            >
              <Text style={styles.modalCancelBtnText}>Annuler</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#f0fdf4',
  },
  container: {
    padding: 14,
    paddingBottom: 40,
  },
  flex1: {
    flex: 1,
  },
  mt10: {
    marginTop: 10,
  },
  fieldBlock: {
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#14532d',
  },
  resetBtn: {
    backgroundColor: '#be123c',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
    resetBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  notifBtn: {
    marginTop: 12,
    backgroundColor: '#0369a1',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  notifBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  navRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    marginBottom: 8,
  },
  navTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  navTabActive: {
    backgroundColor: '#15803d',
    borderColor: '#15803d',
  },
  navTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#14532d',
  },
  navTabTextActive: {
    color: '#ffffff',
  },
  subtitle: {
    fontSize: 13,
    color: '#166534',
    marginTop: 2,
    marginBottom: 10,
  },
  humidityBanner: {
    backgroundColor: '#e0f2fe',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  humidityBannerTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0369a1',
    marginBottom: 2,
  },
  humidityBannerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0c4a6e',
  },
  card: {
    backgroundColor: '#ffffff',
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
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputGroup: {
    flex: 1,
  },
  label: {
    fontSize: 12,
    color: '#4b5563',
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    backgroundColor: '#f9fafb',
    color: '#111827',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#e5e7eb',
  },
  chipActive: {
    backgroundColor: '#15803d',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  totalsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  totalBox: {
    flex: 1,
    borderRadius: 8,
    padding: 8,
    alignItems: 'center',
  },
  growBox: {
    backgroundColor: '#dcfce7',
  },
  bloomBox: {
    backgroundColor: '#ffe4e6',
  },
  topBox: {
    backgroundColor: '#fef3c7',
  },
  totalLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#374151',
  },
  totalValue: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  growText: {
    color: '#15803d',
  },
  bloomText: {
    color: '#be123c',
  },
  topText: {
    color: '#b45309',
  },
  stepGateBanner: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  stepGateTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400e',
  },
  stepGateSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#78350f',
    marginTop: 2,
  },
  sessionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#15803d',
  },
  sessionDone: {
    opacity: 0.6,
  },
  sessionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  checkbox: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803d',
    marginRight: 6,
  },
  sessionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
  metaLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    gap: 8,
  },
  sessionNote: {
    fontSize: 12,
    color: '#6b7280',
    flex: 1,
  },
  humidityTag: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369a1',
  },
  doseRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
  },
  doseText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1f2937',
  },
  flushText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369a1',
    marginTop: 6,
  },
  removeBtn: {
    alignSelf: 'flex-end',
    marginTop: 6,
  },
  removeBtnText: {
    fontSize: 12,
    color: '#be123c',
    fontWeight: '700',
  },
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
  addGrowthText: {
    color: '#15803d',
    fontWeight: '700',
    fontSize: 12,
  },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#d1d5db',
    paddingBottom: 4,
    marginBottom: 4,
  },
  th: {
    fontSize: 10,
    fontWeight: '700',
    color: '#374151',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 4,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f3f4f6',
  },
  td: {
    fontSize: 10,
    color: '#1f2937',
  },
  tdBold: {
    fontWeight: '700',
  },
  colId: {
    flex: 0.8,
  },
  colDate: {
    flex: 1,
  },
  colWater: {
    flex: 0.85,
  },
  colHum: {
    flex: 0.8,
  },
  colDose: {
    flex: 0.95,
  },
  archiveSummary: {
    fontSize: 13,
    color: '#374151',
  },
  archiveTotalHighlight: {
    fontWeight: '800',
    color: '#15803d',
  },
  emptyArchiveText: {
    fontSize: 13,
    color: '#6b7280',
    lineHeight: 19,
  },
  archiveCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#15803d',
    elevation: 2,
  },
  archiveTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 6,
  },
  archiveTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
  },
  archiveDates: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  harvestBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  harvestBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803d',
  },
  archiveDetail: {
    fontSize: 12,
    color: '#374151',
    marginTop: 2,
  },
  deleteArchiveBtn: {
    alignSelf: 'flex-end',
    marginTop: 8,
  },
  deleteArchiveText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#be123c',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 6,
  },
  modalDesc: {
    fontSize: 13,
    color: '#4b5563',
    marginBottom: 12,
    lineHeight: 18,
  },
  modalPrimaryBtn: {
    backgroundColor: '#15803d',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 14,
  },
  modalPrimaryBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  modalSecondaryBtn: {
    backgroundColor: '#fee2e2',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  modalSecondaryBtnText: {
    color: '#be123c',
    fontWeight: '700',
    fontSize: 13,
  },
  modalCancelBtn: {
    paddingVertical: 9,
    alignItems: 'center',
    marginTop: 6,
  },
  modalCancelBtnText: {
    color: '#4b5563',
    fontWeight: '600',
    fontSize: 13,
  },
});
