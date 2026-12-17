import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@fraisiertrack_items_v1';

export default function App() {
  const [items, setItems] = useState([]);
  const [label, setLabel] = useState('');
  const [isLoaded, setIsLoaded] = useState(false);

  // 1. Charger les données sauvegardées au démarrage
  useEffect(() => {
    const loadData = async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved !== null) {
          setItems(JSON.parse(saved));
        }
      } catch (e) {
        console.log('Erreur chargement AsyncStorage:', e);
      } finally {
        setIsLoaded(true);
      }
    };
    loadData();
  }, []);

  // 2. Sauvegarder automatiquement dès que "items" change (après le chargement initial)
  useEffect(() => {
    if (!isLoaded) return;

    const saveData = async () => {
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      } catch (e) {
        console.log('Erreur sauvegarde AsyncStorage:', e);
      }
    };
    saveData();
  }, [items, isLoaded]);

  const addItem = () => {
    const trimmed = label.trim();
    if (!trimmed) return;

    const newItem = {
      id: Date.now().toString(),
      title: trimmed,
      date: new Date().toLocaleDateString('fr-BE'),
    };

    setItems((prev) => [newItem, ...prev]);
    setLabel('');
  };

  const removeItem = (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>FraisierTrack</Text>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Nouvelle note / suivi..."
          value={label}
          onChangeText={setLabel}
        />
        <TouchableOpacity style={styles.addButton} onPress={addItem}>
          <Text style={styles.addButtonText}>Ajouter</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <Text style={styles.emptyText}>Aucune donnée enregistrée.</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.itemRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{item.title}</Text>
              <Text style={styles.itemDate}>{item.date}</Text>
            </View>
            <TouchableOpacity onPress={() => removeItem(item.id)}>
              <Text style={styles.deleteText}>Suppr.</Text>
            </TouchableOpacity>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f7f5',
    padding: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#1f3b24',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  input: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#ccd6ce',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  addButton: {
    backgroundColor: '#2e7d32',
    borderRadius: 8,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  addButtonText: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  emptyText: {
    textAlign: 'center',
    color: '#666666',
    marginTop: 24,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e0e7e1',
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111111',
  },
  itemDate: {
    fontSize: 12,
    color: '#666666',
    marginTop: 2,
  },
  deleteText: {
    color: '#c62828',
    fontWeight: 'bold',
    marginLeft: 12,
  },
});
