/**
 * CategoryManagementPanel — React Native
 * Admin panel for managing platform-wide health categories.
 * Allows creating, editing, reordering, toggling, and seeding categories.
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
import { typeScale } from '@/tokens/typography';
import { spacing } from '@/tokens/spacing';
import { radius } from '@/tokens/radius';
import { BookingCategoryAdminSection } from './BookingCategoryAdminSection';

const COLOR_PRESETS = [
  '#00E600', // Electric Green
  '#559EFD', // Sky Blue
  '#FFB800', // Amber
  '#D60A1D', // Crimson
  '#EF4444', // Red
  '#8B5CF6', // Purple
  '#10B981', // Emerald
  '#EC4899', // Pink
  '#0B3B8F', // Navy
  '#F59E0B', // Orange
  '#06B6D4', // Cyan
  '#6366F1', // Indigo
];

interface CategoryManagementPanelProps {
  onBack?: () => void;
}

export function CategoryManagementPanel({ onBack }: CategoryManagementPanelProps) {
  const C = useColors();
  const categories = useQuery((api as any).categories.listCategoriesWithStats, {});
  const createCategory = useMutation((api as any).categories.createCategory);
  const updateCategory = useMutation((api as any).categories.updateCategory);
  const toggleCategoryStatus = useMutation((api as any).categories.toggleCategoryStatus);
  const deleteCategory = useMutation((api as any).categories.deleteCategory);
  const seedDefaultCategories = useMutation((api as any).categories.seedDefaultCategories);
  const purgeAllCircles = useMutation((api as any).circleSeed.purgeAllCircles);
  const seedCategoryCircles = useMutation((api as any).circleSeed.seedCategoryCircles);

  const [searchQuery, setSearchQuery] = useState('');
  const [adminMode, setAdminMode] = useState<'general' | 'booking'>('general');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<Id<"categories"> | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [selectedColor, setSelectedColor] = useState('#00E600');
  const [sortOrder, setSortOrder] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [isPurgingCircles, setIsPurgingCircles] = useState(false);
  const [isSeedingCircles, setIsSeedingCircles] = useState(false);

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setDescription('');
    setSelectedColor('#00E600');
    setSortOrder(String((categories?.length ?? 0) + 1));
    setIsActive(true);
    setModalVisible(true);
  };

  const openEditModal = (cat: any) => {
    setEditingId(cat._id);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description || '');
    setSelectedColor(cat.color || '#00E600');
    setSortOrder(String(cat.sortOrder ?? 0));
    setIsActive(cat.isActive ?? true);
    setModalVisible(true);
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!editingId) {
      // Auto-generate slug when creating new
      const generatedSlug = val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      setSlug(generatedSlug);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Validation Error', 'Category name is required.');
      return;
    }

    try {
      setIsSubmitting(true);
      const parsedOrder = parseInt(sortOrder, 10) || 0;

      if (editingId) {
        await updateCategory({
          id: editingId,
          name: name.trim(),
          slug: slug.trim() || undefined,
          description: description.trim() || undefined,
          color: selectedColor,
          sortOrder: parsedOrder,
          isActive,
        });
        Alert.alert('Success', 'Category updated successfully');
      } else {
        await createCategory({
          name: name.trim(),
          slug: slug.trim() || undefined,
          description: description.trim() || undefined,
          color: selectedColor,
          sortOrder: parsedOrder,
          isActive,
        });
        Alert.alert('Success', 'Category created successfully');
      }

      setModalVisible(false);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save category');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (id: Id<"categories">) => {
    try {
      await toggleCategoryStatus({ id });
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to toggle status');
    }
  };

  const showFeedback = (title: string, message: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const executeDelete = async (id: Id<"categories">) => {
    try {
      await deleteCategory({ id });
      showFeedback('Success', 'Category deleted successfully');
    } catch (err: any) {
      showFeedback('Error', err?.message || 'Failed to delete category');
    }
  };

  const handleDelete = (id: Id<"categories">, catName: string) => {
    const confirmMsg = `Are you sure you want to delete "${catName}"? Existing content with this category tag will remain unaffected.`;
    if (Platform.OS === 'web') {
      const confirmed = typeof window !== 'undefined' ? window.confirm(confirmMsg) : true;
      if (confirmed) {
        executeDelete(id);
      }
      return;
    }

    Alert.alert(
      'Delete Category',
      confirmMsg,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => executeDelete(id),
        },
      ]
    );
  };

  const handleSeed = async () => {
    try {
      setIsSeeding(true);
      const result = await seedDefaultCategories({});
      showFeedback('Seeding Complete', `Added ${result.seeded} categories (${result.existing} already existed).`);
    } catch (err: any) {
      showFeedback('Seeding Error', err?.message || 'Failed to seed categories');
    } finally {
      setIsSeeding(false);
    }
  };

  const executePurge = async () => {
    try {
      setIsPurgingCircles(true);
      const res = await purgeAllCircles({});
      showFeedback('Purge Complete', res?.message || 'Old circles successfully purged.');
    } catch (err: any) {
      showFeedback('Purge Failed', err?.message || 'Failed to purge circles');
    } finally {
      setIsPurgingCircles(false);
    }
  };

  const handlePurgeCircles = () => {
    const confirmMsg = 'Are you sure you want to purge all circles, their sub-circles, memberships, and messages? This will give you a completely clean slate.';
    if (Platform.OS === 'web') {
      const confirmed = typeof window !== 'undefined' ? window.confirm(confirmMsg) : true;
      if (confirmed) {
        executePurge();
      }
      return;
    }

    Alert.alert(
      'Purge All Circles',
      confirmMsg,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Purge Circles',
          style: 'destructive',
          onPress: executePurge,
        },
      ]
    );
  };

  const handleSeedCircles = async () => {
    try {
      setIsSeedingCircles(true);
      const res = await seedCategoryCircles({});
      showFeedback('Seeding Complete', res?.message || 'Seeded 8 category-aligned circles.');
    } catch (err: any) {
      showFeedback('Seeding Error', err?.message || 'Failed to seed circles');
    } finally {
      setIsSeedingCircles(false);
    }
  };

  if (categories === undefined) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#30D521" />
        <Text style={[styles.loadingText, { color: C.textMuted }]}>Loading categories...</Text>
      </View>
    );
  }

  const filteredCategories = (categories ?? []).filter((c: any) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.slug.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <View style={styles.container}>
      {/* ── Mode Switcher: Circle & Content vs Booking Categories ── */}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
        <TouchableOpacity
          onPress={() => setAdminMode('general')}
          style={{
            flex: 1,
            paddingVertical: 9,
            borderRadius: 10,
            alignItems: 'center',
            backgroundColor: adminMode === 'general' ? '#30D521' : 'rgba(85, 158, 253, 0.14)',
          }}
        >
          <Text style={{ fontWeight: '700', fontSize: 13, color: adminMode === 'general' ? '#0B2253' : '#FFFFFF' }}>
            Circle & Content
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setAdminMode('booking')}
          style={{
            flex: 1,
            paddingVertical: 9,
            borderRadius: 10,
            alignItems: 'center',
            backgroundColor: adminMode === 'booking' ? '#30D521' : 'rgba(85, 158, 253, 0.14)',
          }}
        >
          <Text style={{ fontWeight: '700', fontSize: 13, color: adminMode === 'booking' ? '#0B2253' : '#FFFFFF' }}>
            Booking Categories & Seed
          </Text>
        </TouchableOpacity>
      </View>

      {adminMode === 'booking' ? (
        <BookingCategoryAdminSection />
      ) : (
        <>
      {/* ── Top Bar ── */}
      <View style={styles.topBar}>
        <View style={styles.headerTitleWrap}>
          <Text style={[styles.panelTitle, { color: C.textPrimary }]}>
            Categories ({categories.length})
          </Text>
          <Text style={[styles.panelSubtitle, { color: C.textMuted }]}>
            Global taxonomy used across Circles, Articles, Pulses, and Bookings.
          </Text>
        </View>

        <View style={styles.topActions}>
          {__DEV__ && (
            <>
              <TouchableOpacity
                style={[styles.seedBtn, { backgroundColor: 'rgba(85, 158, 253, 0.12)' }]}
                onPress={handleSeed}
                disabled={isSeeding}
                activeOpacity={0.8}
              >
                {isSeeding ? (
                  <ActivityIndicator size="small" color="#559EFD" />
                ) : (
                  <>
                    <Ionicons name="sparkles-outline" size={15} color="#559EFD" />
                    <Text style={[styles.seedBtnText, { color: '#559EFD' }]}>Seed Categories</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.seedBtn, { backgroundColor: 'rgba(48, 213, 33, 0.12)' }]}
                onPress={handleSeedCircles}
                disabled={isSeedingCircles}
                activeOpacity={0.8}
              >
                {isSeedingCircles ? (
                  <ActivityIndicator size="small" color="#30D521" />
                ) : (
                  <>
                    <Ionicons name="add-circle-outline" size={15} color="#30D521" />
                    <Text style={[styles.seedBtnText, { color: '#30D521' }]}>Seed Circles</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.seedBtn, { backgroundColor: 'rgba(214, 10, 29, 0.12)' }]}
                onPress={handlePurgeCircles}
                disabled={isPurgingCircles}
                activeOpacity={0.8}
              >
                {isPurgingCircles ? (
                  <ActivityIndicator size="small" color="#D60A1D" />
                ) : (
                  <>
                    <Ionicons name="trash-outline" size={15} color="#D60A1D" />
                    <Text style={[styles.seedBtnText, { color: '#D60A1D' }]}>Purge Circles</Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: '#30D521' }]}
            onPress={openCreateModal}
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={18} color="#0B2253" />
            <Text style={styles.addBtnText}>Add Category</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Search Bar ── */}
      <View style={[styles.searchBox, { backgroundColor: C.bgInput, borderColor: C.borderSubtle }]}>
        <Ionicons name="search-outline" size={18} color={C.textMuted} style={styles.searchIcon} />
        <TextInput
          style={[styles.searchInput, { color: C.textPrimary }]}
          placeholder="Filter categories by name, slug or description..."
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

      {/* ── Empty State ── */}
      {filteredCategories.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Ionicons name="pricetags-outline" size={48} color={C.textMuted} />
          <Text style={[styles.emptyTitle, { color: C.textPrimary }]}>No categories found</Text>
          <Text style={[styles.emptySubtitle, { color: C.textMuted }]}>
            {searchQuery
              ? 'Try adjusting your search query.'
              : 'Create your first category using the button above.'}
          </Text>
          {__DEV__ && categories.length === 0 && (
            <TouchableOpacity
              style={[styles.seedLargeBtn, { backgroundColor: '#30D521' }]}
              onPress={handleSeed}
              disabled={isSeeding}
            >
              <Ionicons name="sparkles" size={18} color="#0B2253" />
              <Text style={styles.seedLargeBtnText}>Seed 8 Default Medical Categories</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        /* ── Categories List ── */
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {filteredCategories.map((cat: any) => {
            const catColor = cat.color || '#30D521';
            return (
              <View
                key={cat._id}
                style={[
                  styles.card,
                  {
                    backgroundColor: C.bgSurface,
                    borderColor: cat.isActive ? catColor : C.borderSubtle,
                    opacity: cat.isActive ? 1 : 0.65,
                  },
                ]}
              >
                {/* Left color bar */}
                <View style={[styles.colorIndicator, { backgroundColor: catColor }]} />

                <View style={styles.cardMain}>
                  {/* Title & Slug Row */}
                  <View style={styles.titleRow}>
                    <View style={styles.nameBlock}>
                      <Text style={[styles.catName, { color: C.textPrimary }]}>{cat.name}</Text>
                      <View style={[styles.slugBadge, { backgroundColor: 'rgba(85, 158, 253, 0.15)' }]}>
                        <Text style={[styles.slugText, { color: '#559EFD' }]}>{cat.slug}</Text>
                      </View>
                    </View>

                    <View style={styles.statusToggle}>
                      <Text style={[styles.statusText, { color: cat.isActive ? '#30D521' : C.textMuted }]}>
                        {cat.isActive ? 'Active' : 'Disabled'}
                      </Text>
                      <Switch
                        value={cat.isActive ?? true}
                        onValueChange={() => handleToggleActive(cat._id)}
                        trackColor={{ false: C.borderSubtle, true: '#30D521' }}
                        thumbColor="#FFFFFF"
                      />
                    </View>
                  </View>

                  {/* Description */}
                  {cat.description ? (
                    <Text style={[styles.description, { color: C.textSecondary }]}>
                      {cat.description}
                    </Text>
                  ) : null}

                  {/* Stats Pill Row */}
                  <View style={styles.statsRow}>
                    <View style={[styles.statChip, { backgroundColor: 'rgba(255, 255, 255, 0.06)' }]}>
                      <Ionicons name="people-outline" size={13} color="#559EFD" />
                      <Text style={[styles.statChipText, { color: C.textMuted }]}>
                        {cat.stats?.circles ?? 0} circles
                      </Text>
                    </View>
                    <View style={[styles.statChip, { backgroundColor: 'rgba(255, 255, 255, 0.06)' }]}>
                      <Ionicons name="document-text-outline" size={13} color="#30D521" />
                      <Text style={[styles.statChipText, { color: C.textMuted }]}>
                        {cat.stats?.articles ?? 0} articles
                      </Text>
                    </View>
                    <View style={[styles.statChip, { backgroundColor: 'rgba(255, 255, 255, 0.06)' }]}>
                      <Ionicons name="film-outline" size={13} color="#FFB800" />
                      <Text style={[styles.statChipText, { color: C.textMuted }]}>
                        {cat.stats?.reels ?? 0} reels
                      </Text>
                    </View>
                    <View style={[styles.statChip, { backgroundColor: 'rgba(255, 255, 255, 0.06)' }]}>
                      <Ionicons name="swap-vertical-outline" size={13} color={C.textMuted} />
                      <Text style={[styles.statChipText, { color: C.textMuted }]}>
                        Order: {cat.sortOrder ?? 0}
                      </Text>
                    </View>
                  </View>

                  {/* Action Buttons */}
                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { borderColor: C.borderSubtle }]}
                      onPress={() => openEditModal(cat)}
                    >
                      <Ionicons name="create-outline" size={15} color="#559EFD" />
                      <Text style={[styles.actionBtnText, { color: '#559EFD' }]}>Edit</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionBtn, { borderColor: 'rgba(239, 68, 68, 0.25)' }]}
                      onPress={() => handleDelete(cat._id, cat.name)}
                    >
                      <Ionicons name="trash-outline" size={15} color="#EF4444" />
                      <Text style={[styles.actionBtnText, { color: "#EF4444" }]}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* ── Add / Edit Modal ── */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: C.bgSurface, borderColor: C.borderSubtle }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: C.textPrimary }]}>
                {editingId ? 'Edit Category' : 'Create New Category'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color={C.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll}>
              {/* Category Name */}
              <Text style={[styles.inputLabel, { color: C.textPrimary }]}>Category Name *</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: C.bgInput, color: C.textPrimary, borderColor: C.borderSubtle }]}
                placeholder="e.g. Heart Check-up | Chest Pain"
                placeholderTextColor={C.textMuted}
                value={name}
                onChangeText={handleNameChange}
              />

              {/* Slug */}
              <Text style={[styles.inputLabel, { color: C.textPrimary }]}>URL Slug</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: C.bgInput, color: C.textPrimary, borderColor: C.borderSubtle }]}
                placeholder="e.g. heart-checkup"
                placeholderTextColor={C.textMuted}
                value={slug}
                onChangeText={setSlug}
                autoCapitalize="none"
              />

              {/* Description */}
              <Text style={[styles.inputLabel, { color: C.textPrimary }]}>Description</Text>
              <TextInput
                style={[
                  styles.modalInput,
                  styles.textArea,
                  { backgroundColor: C.bgInput, color: C.textPrimary, borderColor: C.borderSubtle },
                ]}
                placeholder="Brief summary shown on category selection cards..."
                placeholderTextColor={C.textMuted}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={3}
              />

              {/* Color Presets */}
              <Text style={[styles.inputLabel, { color: C.textPrimary }]}>Card & Pill Color</Text>
              <View style={styles.colorPalette}>
                {COLOR_PRESETS.map((col) => {
                  const isSelected = selectedColor.toUpperCase() === col.toUpperCase();
                  return (
                    <TouchableOpacity
                      key={col}
                      style={[
                        styles.colorSwatch,
                        { backgroundColor: col },
                        isSelected && styles.colorSwatchSelected,
                      ]}
                      onPress={() => setSelectedColor(col)}
                    >
                      {isSelected && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Sort Order */}
              <Text style={[styles.inputLabel, { color: C.textPrimary }]}>Sort Order (Display priority)</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: C.bgInput, color: C.textPrimary, borderColor: C.borderSubtle }]}
                placeholder="0"
                placeholderTextColor={C.textMuted}
                value={sortOrder}
                onChangeText={setSortOrder}
                keyboardType="numeric"
              />

              {/* Active Toggle */}
              <View style={styles.modalToggleRow}>
                <View>
                  <Text style={[styles.inputLabel, { color: C.textPrimary, marginBottom: 2 }]}>Active Status</Text>
                  <Text style={[styles.toggleSubtitle, { color: C.textMuted }]}>
                    Active categories appear on discovery and content submission
                  </Text>
                </View>
                <Switch
                  value={isActive}
                  onValueChange={setIsActive}
                  trackColor={{ false: C.borderSubtle, true: '#30D521' }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </ScrollView>

            {/* Modal Actions */}
            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.cancelBtn, { borderColor: C.borderSubtle }]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={[styles.cancelBtnText, { color: C.textMuted }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: '#30D521' }]}
                onPress={handleSave}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#0B2253" />
                ) : (
                  <Text style={styles.saveBtnText}>{editingId ? 'Save Changes' : 'Create Category'}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.space4,
  },
  loadingContainer: {
    padding: spacing.space8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: spacing.space3,
    fontSize: 14,
    fontFamily: 'Roboto',
  },
  topBar: {
    marginBottom: spacing.space4,
  },
  headerTitleWrap: {
    marginBottom: spacing.space3,
  },
  panelTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'Roboto',
  },
  panelSubtitle: {
    fontSize: 13,
    marginTop: 4,
    fontFamily: 'Roboto',
  },
  topActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.space2,
    alignItems: 'center',
  },
  seedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.radiusMD,
  },
  seedBtnText: {
    color: '#559EFD',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: 'Roboto',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.radiusMD,
  },
  addBtnText: {
    color: '#0B2253',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Roboto',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.radiusMD,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: spacing.space4,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Roboto',
    paddingVertical: 0,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.space8,
    paddingHorizontal: spacing.space4,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: spacing.space3,
    fontFamily: 'Roboto',
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    fontFamily: 'Roboto',
  },
  seedLargeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radius.radiusMD,
    marginTop: spacing.space4,
  },
  seedLargeBtnText: {
    color: '#0B2253',
    fontWeight: '700',
    fontSize: 14,
    fontFamily: 'Roboto',
  },
  list: {
    flex: 1,
  },
  listContent: {
    gap: spacing.space3,
    paddingBottom: spacing.space8,
  },
  card: {
    flexDirection: 'row',
    borderRadius: radius.radiusMD,
    borderWidth: 1,
    overflow: 'hidden',
  },
  colorIndicator: {
    width: 6,
  },
  cardMain: {
    flex: 1,
    padding: spacing.space3,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  nameBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  catName: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Roboto',
  },
  slugBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.radiusSM,
  },
  slugText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: 'Roboto',
  },
  statusToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: 'Roboto',
  },
  description: {
    fontSize: 13,
    marginTop: 4,
    fontFamily: 'Roboto',
    lineHeight: 18,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.radiusSM,
  },
  statChipText: {
    fontSize: 11,
    fontFamily: 'Roboto',
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    justifyContent: 'flex-end',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.radiusSM,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'Roboto',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.space4,
  },
  modalContent: {
    width: '100%',
    maxHeight: '85%',
    borderRadius: radius.radiusLG,
    borderWidth: 1,
    padding: spacing.space4,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.space3,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'Roboto',
  },
  modalScroll: {
    marginBottom: spacing.space3,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 4,
    fontFamily: 'Roboto',
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: radius.radiusMD,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    fontFamily: 'Roboto',
  },
  textArea: {
    height: 72,
    textAlignVertical: 'top',
  },
  colorPalette: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  colorSwatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchSelected: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.15 }],
  },
  modalToggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
  },
  toggleSubtitle: {
    fontSize: 11,
    fontFamily: 'Roboto',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingTop: 12,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radius.radiusMD,
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: 'Roboto',
  },
  saveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: radius.radiusMD,
  },
  saveBtnText: {
    color: '#0B2253',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Roboto',
  },
});
