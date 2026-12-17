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

const STORAGE_KEY = '@fraisiertrack_biobizz_save_v3';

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
  if (Number.isNaN(d.getTime())) return '';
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
  if (index < 6) {
    return Math.min(5, maxVol);
  }
  const midGrowthCutoff = Math.max(6, Math.ceil(totalGrowthSessions / 2));
  if (index < midGrowthCutoff) {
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
  if (phase === 'growth') return 'Croissance';
  if (phase === 'bloom') return 'Floraison';
  return 'Rincage';
}

function getPhaseColor(phase) {
  if (phase === 'growth') return '#15803d';
  if (phase === 'bloom') return '#be123c';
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
        if (!active || !raw) return;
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
    if (!isLoadedRef.current) return;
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
    if (filter === 'all') return schedule;
    return schedule.filter((s) => s.phase === filter);
  }, [schedule, filter]);

  const toggleDone = (id) => {
    setDoneMap((prev) => ({ ...prev, [id]: !prev[id] }));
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
                styles.nav
                
