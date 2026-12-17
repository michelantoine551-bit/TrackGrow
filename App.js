import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@fraisiertrack_culture_v1';

const DEFAULT_STATE = {
  cultureName: 'Culture #1',
  startDate: new Date().toLocaleDateString('fr-BE'),
  phase: 'Croissance',
  dayCount: 1,
  waterCount: 0,
  feedCount: 0,
  harvestGrams: 0,
  logs: [],
};

const PHASES = ['Semis / Reprise', 'Croissance', 'Floraison', 'Récolte'];

export default function App() {
  const [data, setData] = useState(DEFAULT_STATE);
  const [noteInput, setNoteInput] = useState('');
  const [harvestInput, setHarvestInput] = useState('');
  const [isLoaded, setIsLoaded] = useState(false);

  // Chargement au démarrage
  useEffect(() => {
    const loadCulture = async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setData({ ...DEFAULT_STATE, ...parsed });
        }
      } catch (err) {
        console.log('Erreur chargement:', err);
      } finally {
        setIsLoaded(true);
      }
    };
    loadCulture();
  }, []);

  // Sauvegarde automatique à chaque changement
  useEffect(() => {
    if (!isLoaded) return;
    const saveCulture = async () => {
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (err) {
        console.log('Erreur sauvegarde:', err);
      }
    };
    saveCulture();
  }, [data, isLoaded]);

  const updateField = (patch) => {
    setData((prev) => ({ ...prev, ...patch }));
  };

  const addLog = (text) => {
    const clean = text.trim();
    if (!clean) return;
    const entry = {
      id: Date.now().toString(),
      text: clean,
      time: new Date().toLocaleString('fr-BE', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setData((prev) => ({
      ...prev,
      logs: [entry, ...prev.logs],
    }));
  };

  const handleAddNote = () => {
    if (!noteInput.trim()) return;
    addLog(noteInput);
    setNoteInput('');
  };

  const handleAddHarvest = () => {
    const grams = parseFloat(harvestInput.replace(',', '.'));
    if (isNaN(grams) || grams <= 0) return;
    setData((prev) => ({
      ...prev,
      harvestGrams: prev.harvestGrams + grams,
      logs: [
        {
          id: Date.now().toString(),
          text: `Récolte : +${grams} g`,
          time: new Date().toLocaleString('fr-BE', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
        ...prev.logs,
      ],
    }));
    setHarvestInput('');
  };

  const resetCulture = () => {
    Alert.alert(
      'Nouvelle culture',
      'Effacer toutes les données, compteurs et notes de la culture actuelle ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Réinitialiser',
          style: 'destructive',
          onPress: async () => {
            const fresh = {
              ...DEFAULT_STATE,
              startDate: new Date().toLocaleDateString('fr-BE'),
              logs: [],
            };
            setData(fresh);
            try {
              await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
            } catch (err) {
              console.log('Erreur reset:', err);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.appTitle}>FraisierTrack</Text>
            <Text style={styles.subText}>Début : {data.startDate}</Text>
          </View>
          <TouchableOpacity style={styles.resetBtn} onPress={resetCulture}>
            <Text style={styles.resetBtnText}>Réinitialiser</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Nom de la culture</Text>
          <TextInput
            style={styles.input}
            value={data.cultureName}
            onChangeText={(val) => updateField({ cultureName: val })}
            placeholder="Ex. Session fraisiers #2"
          />

          <Text style={styles.label}>Phase actuelle</Text>
          <View style={styles.phaseWrap}>
            {PHASES.map((p) => {
              const active = data.phase === p;
              return (
                <TouchableOpacity
                  key={p}
                  style={[styles.phaseChip, active && styles.phaseChipActive]}
                  onPress={() => updateField({ phase: p })}
                >
                  <Text style={[styles.phaseText, active && styles.phaseTextActive]}>
                    {p}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Jour</Text>
            <Text style={styles.statValue}>J{data.dayCount}</Text>
            <View style={styles.miniBtns}>
              <TouchableOpacity
                style={styles.miniBtn}
                onPress={() =>
                  updateField({ dayCount: Math.max(1, data.dayCount - 1) })
                }
              >
                <Text style={styles.miniBtnText}>-1</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.miniBtnPrimary}
                onPress={() => updateField({ dayCount: data.dayCount + 1 })}
              >
                <Text style={styles.miniBtnPrimaryText}>+1j</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Arrosages</Text>
            <Text style={styles.statValue}>{data.waterCount}</Text>
            <View style={styles.miniBtns}>
              <TouchableOpacity
                style={styles.miniBtn}
                onPress={() =>
                  updateField({ waterCount: Math.max(0, data.waterCount - 1) })
                }
              >
                <Text style={styles.miniBtnText}>-1</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.miniBtnPrimary}
                onPress={() => {
                  setData((prev) => ({
                    ...prev,
                    waterCount: prev.waterCount + 1,
                    logs: [
                      {
                        id: Date.now().toString(),
                        text: 'Arrosage effectué',
                        time: new Date().toLocaleString('fr-BE', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                      },
                      ...prev.logs,
                    ],
                  }));
                }}
              >
                <Text style={styles.miniBtnPrimaryText}>+1</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Engrais</Text>
            <Text style={styles.statValue}>{data.feedCount}</Text>
            <View style={styles.miniBtns}>
              <TouchableOpacity
                style={styles.miniBtn}
                onPress={() =>
                  updateField({ feedCount: Math.max(0, data.feedCount - 1) })
                }
              >
                <Text style={styles.miniBtnText}>-1</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.miniBtnPrimary}
                onPress={() => {
                  setData((prev) => ({
                    ...prev,
                    feedCount: prev.feedCount + 1,
                    logs: [
                      {
                        id: Date.now().toString(),
                        text: 'Apport engrais',
                        time: new Date().toLocaleString('fr-BE', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                      },
                      ...prev.logs,
                    ],
                  }));
                }}
              >
                <Text style={styles.miniBtnPrimaryText}>+1</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>
            Récolte totale : {data.harvestGrams} g
          </Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={harvestInput}
              onChangeText={setHarvestInput}
              placeholder="Grammes récoltés (ex. 120)"
              keyboardType="numeric"
            />
            <TouchableOpacity style={styles.actionBtn} onPress={handleAddHarvest}>
              <Text style={styles.actionBtnText}>+ Récolte</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, { marginTop: 14 }]}>Journal / Note rapide</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={noteInput}
              onChangeText={setNoteInput}
              placeholder="Ajouter une observation..."
            />
            <TouchableOpacity style={styles.actionBtn} onPress={handleAddNote}>
              <Text style={styles.actionBtnText}>Ajouter</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Historique de la culture</Text>
          {data.logs.length === 0 ? (
            <Text style={styles.emptyText}>Aucun événement enregistré.</Text>
          ) : (
            data.logs.map((item) => (
              <View key={item.id} style={styles.logItem}>
                <Text style={styles.logText}>{item.text}</Text>
                <Text style={styles.logTime}>{item.time}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#f3f6f4',
  },
  container: {
    padding: 16,
    paddingBottom: 32,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  appTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1b3b22',
  },
  subText: {
    fontSize: 12,
    color: '#5c6b60',
  },
  resetBtn: {
    backgroundColor: '#b71c1c',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  resetBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#dde5df',
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: '#223326',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#f9fbf9',
    borderWidth: 1,
    borderColor: '#c9d4cc',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 15,
    color: '#111',
  },
  phaseWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  phaseChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#eef3ef',
    borderWidth: 1,
    borderColor: '#d0dcd3',
  },
  phaseChipActive: {
    backgroundColor: '#2e7d32',
    borderColor: '#2e7d32',
  },
  phaseText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2c3e30',
  },
  phaseTextActive: {
    color: '#fff',
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#dde5df',
  },
  statLabel: {
    fontSize: 12,
    color: '#5c6b60',
    fontWeight: '600',
  },
  statValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1b3b22',
    marginVertical: 4,
  },
  miniBtns: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  miniBtn: {
    backgroundColor: '#e6ece7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  miniBtnText: {
    fontWeight: 'bold',
    color: '#223326',
    fontSize: 12,
  },
  miniBtnPrimary: {
    backgroundColor: '#2e7d32',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  miniBtnPrimaryText: {
    fontWeight: 'bold',
    color: '#fff',
    fontSize: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  actionBtn: {
    backgroundColor: '#2e7d32',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  actionBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  emptyText: {
    color: '#6d7a70',
    fontSize: 13,
    paddingVertical: 8,
  },
  logItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#edf2ee',
  },
  logText: {
    fontSize: 14,
    color: '#1b261d',
  },
  logTime: {
    fontSize: 11,
    color: '#6d7a70',
    marginTop: 2,
  },
});
                
