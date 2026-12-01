import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Alert,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AppBackground } from "@/components/AppBackground";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { useIsAdmin } from "@/app/hooks/usePermissions";
import { CURRENCIES } from "@/utils/currency";
import {
  TIER_FEATURES,
  BILLING_CYCLE_OPTIONS,
  BillingCycle,
} from "@/convex/tierPlansConstants";

const COLOR_PRESETS = ["#559EFD", "#00BFA6", "#F59E0B", "#00E600", "#D60A1D", "#9C27B0"];
const BOOST_PRESETS = [0, 15, 25, 50, 75, 100];

function notify(title: string, msg: string) {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.alert(`${title}: ${msg}`);
  } else {
    Alert.alert(title, msg);
  }
}

interface TierFormState {
  tierId?: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: string;
  isPaid: boolean;
  price: string;
  currency: string;
  billingCycle: BillingCycle;
  isDefault: boolean;
  isActive: boolean;
  features: string[];
  aiVisibilityBoost: string;
  aiVisibilityLabel: string;
  color: string;
}

const emptyForm = (nextOrder = 0): TierFormState => ({
  name: "",
  slug: "",
  description: "",
  sortOrder: String(nextOrder),
  isPaid: true,
  price: "10",
  currency: "USD",
  billingCycle: "monthly",
  isDefault: false,
  isActive: true,
  features: ["ai_feed", "book_consultations", "direct_messaging"],
  aiVisibilityBoost: "25",
  aiVisibilityLabel: "Boosted (+25%)",
  color: "#00BFA6",
});

export default function AdminTierPlansScreen() {
  const router = useRouter();
  const isAdmin = useIsAdmin();

  const tiers = useQuery((api as any).tierPlans.listAllTiersAdmin);
  const stats = useQuery((api as any).tierPlans.getTierSubscriberStats);

  const upsertTier = useMutation((api as any).tierPlans.upsertTierPlan);
  const deleteTier = useMutation((api as any).tierPlans.deleteTierPlan);
  const seedDefaults = useMutation((api as any).tierPlans.seedDefaultTierPlans);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<TierFormState>(() => emptyForm(0));
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const openCreate = () => {
    setForm(emptyForm(tiers?.length ?? 0));
    setModalOpen(true);
  };

  const openEdit = (t: any) => {
    setForm({
      tierId: t._id,
      name: t.name ?? "",
      slug: t.slug ?? "",
      description: t.description ?? "",
      sortOrder: String(t.sortOrder ?? 0),
      isPaid: Boolean(t.isPaid),
      price: String(t.price ?? 0),
      currency: t.currency ?? "USD",
      billingCycle: (t.billingCycle ?? "monthly") as BillingCycle,
      isDefault: Boolean(t.isDefault),
      isActive: Boolean(t.isActive),
      features: Array.isArray(t.features) ? t.features : [],
      aiVisibilityBoost: String(t.aiVisibilityBoost ?? 0),
      aiVisibilityLabel: t.aiVisibilityLabel ?? "",
      color: t.color ?? "#559EFD",
    });
    setModalOpen(true);
  };

  const toggleFeature = (key: string) => {
    setForm((prev) => {
      const exists = prev.features.includes(key);
      return {
        ...prev,
        features: exists
          ? prev.features.filter((f) => f !== key)
          : [...prev.features, key],
      };
    });
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      notify("Validation", "Please enter a tier name.");
      return;
    }
    const slug =
      form.slug.trim() ||
      form.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");

    setSaving(true);
    try {
      await upsertTier({
        ...(form.tierId ? { tierId: form.tierId } : {}),
        name: form.name.trim(),
        slug,
        description: form.description.trim() || undefined,
        sortOrder: Number(form.sortOrder) || 0,
        isPaid: form.isPaid,
        price: form.isPaid ? Number(form.price) || 0 : 0,
        currency: form.currency,
        billingCycle: form.isPaid ? form.billingCycle : "none",
        isDefault: form.isDefault,
        isActive: form.isActive,
        features: form.features,
        aiVisibilityBoost: Math.max(0, Math.min(100, Number(form.aiVisibilityBoost) || 0)),
        aiVisibilityLabel: form.aiVisibilityLabel.trim() || undefined,
        color: form.color,
      });
      setModalOpen(false);
    } catch (err: any) {
      notify("Error", err?.message ?? "Failed to save tier");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (t: any) => {
    const doDelete = async () => {
      try {
        const res = await deleteTier({ tierId: t._id });
        if (res?.softDeleted) {
          notify("Deactivated", `${t.name} has active subscribers, so it was deactivated instead of deleted.`);
        }
      } catch (err: any) {
        notify("Error", err?.message ?? "Failed to delete tier");
      }
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (window.confirm(`Delete or deactivate tier "${t.name}"?`)) {
        await doDelete();
      }
    } else {
      Alert.alert("Delete Tier", `Delete or deactivate "${t.name}"?`, [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: doDelete },
      ]);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedDefaults({});
    } catch (err: any) {
      notify("Error", err?.message ?? "Failed to seed plans");
    } finally {
      setSeeding(false);
    }
  };

  if (isAdmin === false) {
    return (
      <AppBackground>
        <ScreenHeader title="Tier Plans" onBack={() => router.back()} />
        <View style={styles.center}>
          <Text style={styles.deniedText}>Admin access required.</Text>
        </View>
      </AppBackground>
    );
  }

  return (
    <AppBackground>
      <ScreenHeader
        title="Tier Plans & AI Control"
        onBack={() => router.back()}
        trailing={
          <TouchableOpacity onPress={openCreate} style={styles.addHeaderBtn} activeOpacity={0.85}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addHeaderBtnText}>New Tier</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Stats Summary */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statNum}>{stats?.totalTiers ?? tiers?.length ?? 0}</Text>
            <Text style={styles.statLabel}>Total Tiers</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statNum, { color: "#00E600" }]}>{stats?.paidTiers ?? 0}</Text>
            <Text style={styles.statLabel}>Paid Tiers</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statNum, { color: "#559EFD" }]}>
              {stats?.activePaidSubscriptions ?? 0}
            </Text>
            <Text style={styles.statLabel}>Paid Users</Text>
          </View>
        </View>

        <Text style={styles.helperNote}>
          Define how many tiers are free or paid, set wallet billing cycles (daily, weekly, monthly,
          yearly), toggle features per tier, and control AI visibility boost.
        </Text>

        {tiers === undefined ? (
          <ActivityIndicator color="#559EFD" style={{ marginTop: 40 }} />
        ) : tiers.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="layers-outline" size={40} color="#559EFD" />
            <Text style={styles.emptyTitle}>No Subscription Tiers Configured</Text>
            <Text style={styles.emptySub}>
              Seed starter tiers (Free, Starter Weekly, Pro Monthly, Elite Yearly) or create custom
              tiers from scratch.
            </Text>
            <View style={styles.emptyActions}>
              <TouchableOpacity
                onPress={handleSeed}
                disabled={seeding}
                style={styles.seedBtn}
                activeOpacity={0.85}
              >
                {seeding ? (
                  <ActivityIndicator size="small" color="#001233" />
                ) : (
                  <Text style={styles.seedBtnText}>Seed Default Plans</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={openCreate} style={styles.createBtnOutline} activeOpacity={0.85}>
                <Text style={styles.createBtnOutlineText}>+ Create Custom</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          tiers.map((t: any) => {
            const tierStat = stats?.byTier?.[t._id];
            const accent = t.color || "#559EFD";
            return (
              <View key={t._id} style={[styles.tierCard, !t.isActive && { opacity: 0.6 }]}>
                <View style={styles.tierTop}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.tierNameRow}>
                      <View style={[styles.colorDot, { backgroundColor: accent }]} />
                      <Text style={styles.tierName}>{t.name}</Text>
                      {t.isDefault && (
                        <View style={styles.defaultBadge}>
                          <Text style={styles.defaultBadgeText}>DEFAULT</Text>
                        </View>
                      )}
                      {!t.isActive && (
                        <View style={styles.inactiveBadge}>
                          <Text style={styles.inactiveBadgeText}>INACTIVE</Text>
                        </View>
                      )}
                    </View>
                    {t.description ? (
                      <Text style={styles.tierDesc}>{t.description}</Text>
                    ) : null}
                  </View>

                  <View style={styles.priceBox}>
                    <Text style={styles.priceText}>
                      {t.isPaid ? `${t.price} ${t.currency}` : "FREE"}
                    </Text>
                    <Text style={styles.cycleText}>
                      {t.isPaid ? `/${t.billingCycle}` : "no charge"}
                    </Text>
                  </View>
                </View>

                {/* AI Visibility Bar */}
                <View style={styles.aiRow}>
                  <Ionicons name="sparkles" size={14} color="#00E600" />
                  <Text style={styles.aiLabel}>
                    AI Visibility Boost: {t.aiVisibilityBoost ?? 0}%
                  </Text>
                  <View style={styles.aiTrack}>
                    <View
                      style={[
                        styles.aiFill,
                        { width: `${Math.min(100, t.aiVisibilityBoost ?? 0)}%` },
                      ]}
                    />
                  </View>
                </View>

                {/* Meta & Actions */}
                <View style={styles.metaRow}>
                  <Text style={styles.metaText}>
                    {t.features?.length ?? 0}/{TIER_FEATURES.length} features •{" "}
                    {tierStat?.active ?? 0} active users
                  </Text>
                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      onPress={() => openEdit(t)}
                      style={styles.iconBtn}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="create-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.iconBtnText}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDelete(t)}
                      style={[styles.iconBtn, { backgroundColor: "rgba(214,10,29,0.2)" }]}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="trash-outline" size={16} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Create / Edit Modal */}
      <Modal visible={modalOpen} animationType="slide" transparent onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {form.tierId ? `Edit ${form.name || "Tier"}` : "Create Tier Plan"}
              </Text>
              <TouchableOpacity onPress={() => setModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel}>Tier Name</Text>
              <TextInput
                style={styles.input}
                value={form.name}
                onChangeText={(v) =>
                  setForm((p) => ({
                    ...p,
                    name: v,
                    slug: p.tierId
                      ? p.slug
                      : v.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
                  }))
                }
                placeholder="e.g. Pro Plan"
                placeholderTextColor="#6B7280"
              />

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Slug</Text>
                  <TextInput
                    style={styles.input}
                    value={form.slug}
                    onChangeText={(v) => setForm((p) => ({ ...p, slug: v }))}
                    placeholder="pro"
                    placeholderTextColor="#6B7280"
                  />
                </View>
                <View style={{ width: 90 }}>
                  <Text style={styles.fieldLabel}>Order</Text>
                  <TextInput
                    style={styles.input}
                    value={form.sortOrder}
                    onChangeText={(v) => setForm((p) => ({ ...p, sortOrder: v }))}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                style={styles.input}
                value={form.description}
                onChangeText={(v) => setForm((p) => ({ ...p, description: v }))}
                placeholder="What users get in this tier"
                placeholderTextColor="#6B7280"
              />

              {/* Paid vs Free */}
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Paid Tier (Wallet Billing)</Text>
                  <Text style={styles.switchSub}>
                    Users must pay from wallet balance to enter this tier
                  </Text>
                </View>
                <Switch
                  value={form.isPaid}
                  onValueChange={(v) =>
                    setForm((p) => ({
                      ...p,
                      isPaid: v,
                      billingCycle: v && p.billingCycle === "none" ? "monthly" : v ? p.billingCycle : "none",
                    }))
                  }
                  trackColor={{ false: "#374151", true: "#00E600" }}
                />
              </View>

              {form.isPaid && (
                <>
                  <View style={styles.row2}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Price</Text>
                      <TextInput
                        style={styles.input}
                        value={form.price}
                        onChangeText={(v) => setForm((p) => ({ ...p, price: v }))}
                        keyboardType="numeric"
                        placeholder="10"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Currency</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                        {CURRENCIES.map((c) => (
                          <TouchableOpacity
                            key={c}
                            onPress={() => setForm((p) => ({ ...p, currency: c }))}
                            style={[
                              styles.chip,
                              form.currency === c && styles.chipActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                form.currency === c && styles.chipTextActive,
                              ]}
                            >
                              {c}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>
                  </View>

                  <Text style={styles.fieldLabel}>Billing Cycle</Text>
                  <View style={styles.cycleGrid}>
                    {BILLING_CYCLE_OPTIONS.filter((o) => o.value !== "none").map((opt) => (
                      <TouchableOpacity
                        key={opt.value}
                        onPress={() => setForm((p) => ({ ...p, billingCycle: opt.value }))}
                        style={[
                          styles.cyclePill,
                          form.billingCycle === opt.value && styles.cyclePillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.cyclePillText,
                            form.billingCycle === opt.value && styles.cyclePillTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

              {/* AI Visibility Boost */}
              <Text style={styles.fieldLabel}>
                AI Visibility Boost ({form.aiVisibilityBoost}%)
              </Text>
              <View style={styles.cycleGrid}>
                {BOOST_PRESETS.map((pct) => (
                  <TouchableOpacity
                    key={pct}
                    onPress={() =>
                      setForm((p) => ({
                        ...p,
                        aiVisibilityBoost: String(pct),
                        aiVisibilityLabel:
                          pct === 0 ? "Standard" : pct >= 75 ? `High (+${pct}%)` : `Boosted (+${pct}%)`,
                      }))
                    }
                    style={[
                      styles.cyclePill,
                      Number(form.aiVisibilityBoost) === pct && styles.cyclePillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.cyclePillText,
                        Number(form.aiVisibilityBoost) === pct && styles.cyclePillTextActive,
                      ]}
                    >
                      {pct}%
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={styles.input}
                value={form.aiVisibilityBoost}
                onChangeText={(v) => setForm((p) => ({ ...p, aiVisibilityBoost: v }))}
                keyboardType="numeric"
                placeholder="0 - 100"
              />

              {/* Accent Color */}
              <Text style={styles.fieldLabel}>Badge Color</Text>
              <View style={styles.colorRow}>
                {COLOR_PRESETS.map((hex) => (
                  <TouchableOpacity
                    key={hex}
                    onPress={() => setForm((p) => ({ ...p, color: hex }))}
                    style={[
                      styles.colorSwatch,
                      { backgroundColor: hex },
                      form.color === hex && styles.colorSwatchSelected,
                    ]}
                  />
                ))}
              </View>

              {/* Default & Active */}
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Default Free Tier</Text>
                  <Text style={styles.switchSub}>Assigned to users without an active paid plan</Text>
                </View>
                <Switch
                  value={form.isDefault}
                  onValueChange={(v) => setForm((p) => ({ ...p, isDefault: v }))}
                  trackColor={{ false: "#374151", true: "#559EFD" }}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Active</Text>
                  <Text style={styles.switchSub}>Visible to users on the Plans screen</Text>
                </View>
                <Switch
                  value={form.isActive}
                  onValueChange={(v) => setForm((p) => ({ ...p, isActive: v }))}
                  trackColor={{ false: "#374151", true: "#00E600" }}
                />
              </View>

              {/* Feature Toggles */}
              <Text style={[styles.fieldLabel, { marginTop: 16, marginBottom: 8 }]}>
                Features Included in This Tier
              </Text>
              {TIER_FEATURES.map((feat) => {
                const enabled = form.features.includes(feat.key);
                return (
                  <View key={feat.key} style={styles.featureRow}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.featureTitle}>{feat.label}</Text>
                      <Text style={styles.featureDesc}>{feat.description}</Text>
                    </View>
                    <Switch
                      value={enabled}
                      onValueChange={() => toggleFeature(feat.key)}
                      trackColor={{ false: "#374151", true: "#00E600" }}
                    />
                  </View>
                );
              })}

              <View style={{ height: 24 }} />
            </ScrollView>

            <TouchableOpacity
              onPress={handleSave}
              disabled={saving}
              activeOpacity={0.85}
              style={styles.saveBtnWrap}
            >
              <LinearGradient colors={["#D60A1D", "#7A000A"]} style={styles.saveBtn}>
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {form.tierId ? "Save Changes" : "Create Tier Plan"}
                  </Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 100, maxWidth: 640, width: "100%", alignSelf: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  deniedText: { fontFamily: "Roboto_500Medium", fontSize: 15, color: "#EF4444" },

  addHeaderBtn: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "#D60A1D", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
  },
  addHeaderBtnText: { fontFamily: "Roboto_700Bold", fontSize: 12, color: "#FFFFFF" },

  statsRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  statCard: {
    flex: 1, backgroundColor: "#011B45", borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: "rgba(85,158,253,0.25)", alignItems: "center",
  },
  statNum: { fontFamily: "Roboto_700Bold", fontSize: 22, color: "#FFFFFF" },
  statLabel: { fontFamily: "Roboto_400Regular", fontSize: 11, color: "#9CA3AF", marginTop: 2 },

  helperNote: {
    fontFamily: "Roboto_400Regular", fontSize: 12.5, color: "#D1D5DB",
    lineHeight: 18, marginBottom: 16,
  },

  emptyCard: {
    backgroundColor: "#011B45", borderRadius: 16, padding: 24, alignItems: "center",
    borderWidth: 1, borderColor: "rgba(85,158,253,0.3)",
  },
  emptyTitle: { fontFamily: "Roboto_700Bold", fontSize: 16, color: "#FFFFFF", marginTop: 12 },
  emptySub: {
    fontFamily: "Roboto_400Regular", fontSize: 13, color: "#9CA3AF",
    textAlign: "center", marginTop: 6, lineHeight: 19,
  },
  emptyActions: { flexDirection: "row", gap: 10, marginTop: 18 },
  seedBtn: {
    backgroundColor: "#00E600", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10,
  },
  seedBtnText: { fontFamily: "Roboto_700Bold", fontSize: 13, color: "#001233" },
  createBtnOutline: {
    borderWidth: 1, borderColor: "#559EFD", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10,
  },
  createBtnOutlineText: { fontFamily: "Roboto_500Medium", fontSize: 13, color: "#559EFD" },

  tierCard: {
    backgroundColor: "#011B45", borderRadius: 16, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: "rgba(85,158,253,0.35)",
  },
  tierTop: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  tierNameRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  colorDot: { width: 10, height: 10, borderRadius: 5 },
  tierName: { fontFamily: "Roboto_700Bold", fontSize: 17, color: "#FFFFFF" },
  defaultBadge: {
    backgroundColor: "rgba(85,158,253,0.2)", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
  },
  defaultBadgeText: { fontFamily: "Roboto_700Bold", fontSize: 9.5, color: "#559EFD" },
  inactiveBadge: {
    backgroundColor: "rgba(239,68,68,0.2)", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
  },
  inactiveBadgeText: { fontFamily: "Roboto_700Bold", fontSize: 9.5, color: "#EF4444" },
  tierDesc: { fontFamily: "Roboto_400Regular", fontSize: 12.5, color: "#D1D5DB", marginTop: 4 },

  priceBox: { alignItems: "flex-end" },
  priceText: { fontFamily: "Roboto_700Bold", fontSize: 16, color: "#00E600" },
  cycleText: { fontFamily: "Roboto_400Regular", fontSize: 11, color: "#9CA3AF" },

  aiRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  aiLabel: { fontFamily: "Roboto_500Medium", fontSize: 12, color: "#D1D5DB" },
  aiTrack: {
    flex: 1, height: 6, borderRadius: 3, backgroundColor: "#0E2963", overflow: "hidden",
  },
  aiFill: { height: "100%", backgroundColor: "#00E600", borderRadius: 3 },

  metaRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    marginTop: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)",
  },
  metaText: { fontFamily: "Roboto_400Regular", fontSize: 12, color: "#9CA3AF" },
  cardActions: { flexDirection: "row", gap: 8 },
  iconBtn: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "#0E2963", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
  },
  iconBtnText: { fontFamily: "Roboto_500Medium", fontSize: 12, color: "#FFFFFF" },

  modalOverlay: {
    flex: 1, backgroundColor: "rgba(0,18,51,0.85)", justifyContent: "center", padding: 16,
  },
  modalCard: {
    backgroundColor: "#011B45", borderRadius: 18, borderWidth: 1,
    borderColor: "rgba(85,158,253,0.4)", maxHeight: "90%", width: "100%", maxWidth: 540,
    alignSelf: "center", overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: 16, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.1)",
  },
  modalTitle: { fontFamily: "Roboto_700Bold", fontSize: 18, color: "#FFFFFF" },
  modalScroll: { padding: 16 },

  fieldLabel: {
    fontFamily: "Roboto_500Medium", fontSize: 12.5, color: "#D1D5DB", marginTop: 10, marginBottom: 6,
  },
  input: {
    backgroundColor: "#E0E6ED", color: "#001233", borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 10, fontFamily: "Roboto_400Regular", fontSize: 14,
  },
  row2: { flexDirection: "row", gap: 10 },

  chipRow: { flexDirection: "row", maxHeight: 40 },
  chip: {
    backgroundColor: "#0E2963", paddingHorizontal: 10, paddingVertical: 8,
    borderRadius: 8, marginRight: 6, justifyContent: "center",
  },
  chipActive: { backgroundColor: "#559EFD" },
  chipText: { fontFamily: "Roboto_500Medium", fontSize: 12, color: "#D1D5DB" },
  chipTextActive: { color: "#001233", fontFamily: "Roboto_700Bold" },

  cycleGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 6 },
  cyclePill: {
    backgroundColor: "#0E2963", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8,
  },
  cyclePillActive: { backgroundColor: "#00E600" },
  cyclePillText: { fontFamily: "Roboto_500Medium", fontSize: 12, color: "#D1D5DB" },
  cyclePillTextActive: { color: "#001233", fontFamily: "Roboto_700Bold" },

  colorRow: { flexDirection: "row", gap: 10, marginBottom: 8 },
  colorSwatch: { width: 28, height: 28, borderRadius: 14 },
  colorSwatchSelected: { borderWidth: 3, borderColor: "#FFFFFF" },

  switchRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.08)",
  },
  switchTitle: { fontFamily: "Roboto_500Medium", fontSize: 13.5, color: "#FFFFFF" },
  switchSub: { fontFamily: "Roboto_400Regular", fontSize: 11.5, color: "#9CA3AF", marginTop: 2 },

  featureRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "#0E2963", borderRadius: 10, padding: 12, marginBottom: 8,
  },
  featureTitle: { fontFamily: "Roboto_500Medium", fontSize: 13, color: "#FFFFFF" },
  featureDesc: { fontFamily: "Roboto_400Regular", fontSize: 11, color: "#D1D5DB", marginTop: 2 },

  saveBtnWrap: { margin: 16, borderRadius: 12, overflow: "hidden" },
  saveBtn: { paddingVertical: 14, alignItems: "center", justifyContent: "center" },
  saveBtnText: { fontFamily: "Roboto_700Bold", fontSize: 15, color: "#FFFFFF" },
});
