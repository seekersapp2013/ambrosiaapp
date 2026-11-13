/**
 * BookingCategoryAdminSection — React Native
 * Admin panel section for managing Booking Specialties & Condition Categories,
 * plus seeding Booking Categories, Providers, and Public Events for end-to-end testing.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  Modal,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useQuery, useMutation } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { Id } from '@/convex/_generated/dataModel';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/tokens/spacing';
import { radius } from '@/tokens/radius';

export function BookingCategoryAdminSection() {
  const C = useColors();
  const specialtiesWithConditions = useQuery(
    api.specialties.listAllBookingCategoriesForAdmin,
    {}
  );

  const seedBookingCategories = useMutation(
    api.specialties.seedSpecialtyCategoriesAndConditions
  );
  const seedProvidersAndEvents = useMutation(
    api.bookingSeed.seedBookingProvidersAndEvents
  );
  const createCondition = useMutation(api.specialties.createSpecialtyCondition);
  const toggleConditionStatus = useMutation(
    api.specialties.toggleSpecialtyConditionStatus
  );
  const deleteCondition = useMutation(api.specialties.deleteSpecialtyCondition);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSeedingCategories, setIsSeedingCategories] = useState(false);
  const [isSeedingProviders, setIsSeedingProviders] = useState(false);

  // Add modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedSpecialtyId, setSelectedSpecialtyId] =
    useState<Id<'specialtyCategories'> | null>(null);
  const [condName, setCondName] = useState('');
  const [condDesc, setCondDesc] = useState('');
  const [condActive, setCondActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const showFeedback = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}: ${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const handleSeedBookingCategories = async () => {
    try {
      setIsSeedingCategories(true);
      const res = await seedBookingCategories({});
      showFeedback(
        'Booking Categories Seeded',
        res?.message || 'Seeded specialty categories and booking conditions.'
      );
    } catch (err: any) {
      showFeedback('Seeding Error', err?.message || 'Failed to seed booking categories');
    } finally {
      setIsSeedingCategories(false);
    }
  };

  const handleSeedProvidersAndEvents = async () => {
    try {
      setIsSeedingProviders(true);
      const res = await seedProvidersAndEvents({});
      showFeedback(
        'Providers & Events Seeded',
        res?.message || 'Seeded booking providers and public events.'
      );
    } catch (err: any) {
      showFeedback('Seeding Error', err?.message || 'Failed to seed providers and events');
    } finally {
      setIsSeedingProviders(false);
    }
  };

  const openAddModal = (defaultSpecialtyId?: Id<'specialtyCategories'>) => {
    const firstId =
      defaultSpecialtyId ?? specialtiesWithConditions?.[0]?._id ?? null;
    setSelectedSpecialtyId(firstId);
    setCondName('');
    setCondDesc('');
    setCondActive(true);
    setModalVisible(true);
  };

  const handleSaveCondition = async () => {
    if (!selectedSpecialtyId) {
      showFeedback('Validation Error', 'Please select a parent specialty first (seed categories if empty).');
      return;
    }
    if (!condName.trim()) {
      showFeedback('Validation Error', 'Booking category name is required.');
      return;
    }
    try {
      setIsSubmitting(true);
      await createCondition({
        specialtyCategoryId: selectedSpecialtyId,
        name: condName.trim(),
        description: condDesc.trim() || undefined,
        isActive: condActive,
      });
      setModalVisible(false);
      showFeedback('Success', `Added "${condName.trim()}"`);
    } catch (err: any) {
      showFeedback('Error', err?.message || 'Failed to create booking category');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCondition = (id: Id<'specialtyConditions'>, name: string) => {
    const runDelete = async () => {
      try {
        await deleteCondition({ id });
      } catch (err: any) {
        showFeedback('Error', err?.message || 'Failed to delete');
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`Delete booking category "${name}"?`)) {
        runDelete();
      }
    } else {
      Alert.alert('Delete Booking Category', `Delete "${name}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: runDelete },
      ]);
    }
  };

  if (specialtiesWithConditions === undefined) {
    return (
      <View style={styles.centerLoading}>
        <ActivityIndicator size="large" color="#30D521" />
        <Text style={[styles.loadingText, { color: C.textMuted }]}>
          Loading booking categories...
        </Text>
      </View>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const filteredSpecialties = specialtiesWithConditions
    .map((spec: any) => {
      if (!q) return spec;
      const specMatch = spec.name.toLowerCase().includes(q);
      const matchingConds = spec.conditions.filter(
        (c: any) =>
          c.name.toLowerCase().includes(q) ||
          (c.description?.toLowerCase().includes(q) ?? false)
      );
      if (specMatch) return spec;
      if (matchingConds.length > 0) return { ...spec, conditions: matchingConds };
      return null;
    })
    .filter(Boolean);

  return (
    <View style={styles.container}>
      {/* Action Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.panelTitle, { color: C.textPrimary }]}>
            Booking Categories
          </Text>
          <Text style={[styles.panelSubtitle, { color: C.textMuted }]}>
            Manage specialty sub-categories and seed providers & events for E2E testing.
          </Text>
        </View>

        <View style={styles.topActions}>
          <TouchableOpacity
            style={[styles.seedBtn, { backgroundColor: 'rgba(85, 158, 253, 0.14)' }]}
            onPress={handleSeedBookingCategories}
            disabled={isSeedingCategories}
            activeOpacity={0.8}
          >
            {isSeedingCategories ? (
              <ActivityIndicator size="small" color="#559EFD" />
            ) : (
              <>
                <Ionicons name="sparkles-outline" size={15} color="#559EFD" />
                <Text style={[styles.seedBtnText, { color: '#559EFD' }]}>
                  Seed Booking Categories
                </Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.seedBtn, { backgroundColor: 'rgba(0, 230, 0, 0.14)' }]}
            onPress={handleSeedProvidersAndEvents}
            disabled={isSeedingProviders}
            activeOpacity={0.8}
          >
            {isSeedingProviders ? (
              <ActivityIndicator size="small" color="#00E600" />
            ) : (
              <>
                <Ionicons name="people-outline" size={15} color="#00E600" />
                <Text style={[styles.seedBtnText, { color: '#00E600' }]}>
                  Seed Providers & Events
                </Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: '#30D521' }]}
            onPress={() => openAddModal()}
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={18} color="#0B2253" />
            <Text style={styles.addBtnText}>Add Booking Category</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search */}
      <View style={[styles.searchBox, { backgroundColor: C.bgInput, borderColor: C.borderSubtle }]}>
        <Ionicons name="search-outline" size={18} color={C.textMuted} style={{ marginRight: 8 }} />
        <TextInput
          style={[styles.searchInput, { color: C.textPrimary }]}
          placeholder="Filter specialties or booking categories..."
          placeholderTextColor={C.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color={C.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Empty state */}
      {filteredSpecialties.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Ionicons name="medkit-outline" size={44} color={C.textMuted} />
          <Text style={[styles.emptyTitle, { color: C.textPrimary }]}>
            No booking categories seeded yet
          </Text>
          <Text style={[styles.emptySubtitle, { color: C.textMuted }]}>
            Tap "Seed Booking Categories" above to populate all 10 specialties and their condition categories.
          </Text>
        </View>
      ) : (
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {filteredSpecialties.map((spec: any) => (
            <View
              key={spec._id}
              style={[
                styles.specCard,
                { backgroundColor: C.bgSurface, borderColor: C.borderSubtle },
              ]}
            >
              <View style={styles.specHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.specTitle, { color: C.textPrimary }]}>
                    {spec.name}
                  </Text>
                  <Text style={[styles.specCount, { color: C.textMuted }]}>
                    {spec.conditions.length} booking{' '}
                    {spec.conditions.length === 1 ? 'category' : 'categories'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.inlineAddBtn}
                  onPress={() => openAddModal(spec._id)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="add-circle-outline" size={16} color="#559EFD" />
                  <Text style={styles.inlineAddText}>Add</Text>
                </TouchableOpacity>
              </View>

              {spec.conditions.map((cond: any) => (
                <View
                  key={cond._id}
                  style={[
                    styles.condRow,
                    { borderTopColor: C.borderSubtle, opacity: cond.isActive ? 1 : 0.55 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.condName, { color: C.textPrimary }]}>
                      {cond.name}
                    </Text>
                    {cond.description ? (
                      <Text style={[styles.condDesc, { color: C.textMuted }]}>
                        {cond.description}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.condActions}>
                    <Switch
                      value={cond.isActive}
                      onValueChange={() => {
                        void toggleConditionStatus({ id: cond._id });
                      }}
                      trackColor={{ false: '#374151', true: '#30D521' }}
                      thumbColor="#FFFFFF"
                    />
                    <TouchableOpacity
                      onPress={() => handleDeleteCondition(cond._id, cond.name)}
                      style={styles.deleteBtn}
                    >
                      <Ionicons name="trash-outline" size={17} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      {/* Add Booking Category Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: C.bgSurface, borderColor: C.borderSubtle }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: C.textPrimary }]}>
                Add Booking Category
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color={C.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.label, { color: C.textMuted }]}>Specialty</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.specialtyPicker}
              contentContainerStyle={{ gap: 8 }}
            >
              {specialtiesWithConditions.map((spec: any) => {
                const selected = selectedSpecialtyId === spec._id;
                return (
                  <TouchableOpacity
                    key={spec._id}
                    style={[
                      styles.specialtyChip,
                      selected && styles.specialtyChipActive,
                    ]}
                    onPress={() => setSelectedSpecialtyId(spec._id)}
                  >
                    <Text
                      style={[
                        styles.specialtyChipText,
                        selected && { color: '#0B2253', fontWeight: '700' },
                      ]}
                    >
                      {spec.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={[styles.label, { color: C.textMuted }]}>Category Name</Text>
            <TextInput
              style={[styles.input, { backgroundColor: C.bgInput, color: C.textPrimary, borderColor: C.borderSubtle }]}
              placeholder="e.g. Heart Check-up | Chest Pain"
              placeholderTextColor={C.textMuted}
              value={condName}
              onChangeText={setCondName}
            />

            <Text style={[styles.label, { color: C.textMuted }]}>Description (optional)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: C.bgInput, color: C.textPrimary, borderColor: C.borderSubtle }]}
              placeholder="Short description for users"
              placeholderTextColor={C.textMuted}
              value={condDesc}
              onChangeText={setCondDesc}
            />

            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: C.textPrimary, marginBottom: 0 }]}>Active</Text>
              <Switch
                value={condActive}
                onValueChange={setCondActive}
                trackColor={{ false: '#374151', true: '#30D521' }}
                thumbColor="#FFFFFF"
              />
            </View>

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: '#30D521' }]}
              onPress={handleSaveCondition}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#0B2253" />
              ) : (
                <Text style={styles.saveBtnText}>Save Booking Category</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerLoading: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  loadingText: { marginTop: 10, fontSize: 13 },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginBottom: spacing.space3,
  },
  panelTitle: { fontSize: 18, fontWeight: '700' },
  panelSubtitle: { fontSize: 12.5, marginTop: 2 },
  topActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  seedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.radiusMD,
  },
  seedBtnText: { fontSize: 12.5, fontWeight: '600' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.radiusMD,
  },
  addBtnText: { fontSize: 12.5, fontWeight: '700', color: '#0B2253' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.radiusMD,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: spacing.space3,
  },
  searchInput: { flex: 1, fontSize: 13.5 },
  emptyWrap: { alignItems: 'center', paddingVertical: 48, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptySubtitle: { fontSize: 13, textAlign: 'center', maxWidth: 320 },
  list: { flex: 1 },
  listContent: { gap: 12, paddingBottom: 40 },
  specCard: {
    borderWidth: 1,
    borderRadius: radius.radiusMD,
    padding: 14,
  },
  specHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  specTitle: { fontSize: 15, fontWeight: '700' },
  specCount: { fontSize: 12, marginTop: 2 },
  inlineAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(85, 158, 253, 0.14)',
  },
  inlineAddText: { color: '#559EFD', fontSize: 12, fontWeight: '600' },
  condRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 10,
  },
  condName: { fontSize: 13.5, fontWeight: '600' },
  condDesc: { fontSize: 12, marginTop: 2 },
  condActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  deleteBtn: { padding: 4 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  label: { fontSize: 12.5, fontWeight: '600', marginBottom: 6 },
  specialtyPicker: { marginBottom: 14, maxHeight: 38 },
  specialtyChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(85, 158, 253, 0.16)',
  },
  specialtyChipActive: {
    backgroundColor: '#00E600',
  },
  specialtyChipText: { fontSize: 12.5, color: '#FFFFFF' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 14,
    marginBottom: 14,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  saveBtn: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { fontSize: 14.5, fontWeight: '700', color: '#0B2253' },
});
