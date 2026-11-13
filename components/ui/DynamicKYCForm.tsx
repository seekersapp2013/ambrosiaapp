import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  ActivityIndicator, Image, Modal, FlatList, ImageBackground,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/tokens/colors';
import { typeScale } from '@/tokens/typography';
import { spacing } from '@/tokens/spacing';
import { radius } from '@/tokens/radius';
import { AppInput, PasswordInput, TextareaInput } from '@/components/ui/Input';
import { PrimaryButton, GhostButton } from '@/components/ui/Button';
import { AppSwitch } from '@/components/ui/Toggle';
import { WizardProgressBar } from '@/components/ui/ScreenHeader';
import { SelectField } from '@/components/ui/SelectField';
import { WeeklyScheduleField, DEFAULT_HOURS, OpenHours } from '@/components/ui/WeeklyScheduleField';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { LinearGradient } from 'expo-linear-gradient';
import { KYCConfig, KYCStepConfig, KYCFieldConfig } from '@/hooks/useKYCConfig';
import { CURRENCIES, Currency, CURRENCY_SYMBOLS, CURRENCY_LABELS } from '@/utils/currency';

// Wizard chrome assets.
// loginbg1.png is the clean doctors hero header fading into deep navy (#001233).
const LOGIN_BG = require('@/assets/images/loginbg1.png');
const RED_LOGO = require('@/assets/images/logo.png');
// logo.png is the red mark + "Ambrosia" wordmark + tagline; height ≈ 0.62 × width.
const LOGO_ASPECT = 0.62;

// Exact Figma pastel palette for health interest topic pills (signup8.png)
const TOPIC_PALETTES = [
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#88E7D5", text: "#001233" },
  { bg: "#00E5A3", text: "#001233" },
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#FDB5B5", text: "#001233" },
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#FFBDBD", text: "#001233" },
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#FCE38A", text: "#001233" },
  { bg: "#8AD7E8", text: "#001233" },
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#FDB5B5", text: "#001233" },
  { bg: "#89C2F8", text: "#001233" },
];

interface DynamicKYCFormProps {
  config: KYCConfig;
  initialValues?: Record<string, any>;
  onSubmit: (formData: Record<string, any>) => Promise<void> | void;
  onCancel: () => void;
  headerPreview?: React.ReactNode;
  submitButtonLabel?: string;
}

export function DynamicKYCForm({
  config,
  initialValues = {},
  onSubmit,
  onCancel,
  headerPreview,
  submitButtonLabel,
}: DynamicKYCFormProps) {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [formData, setFormData] = useState<Record<string, any>>(() => ({
    ...initialValues,
    openHours: initialValues.openHours || DEFAULT_HOURS,
    interests: initialValues.interests || [],
    primaryCurrency: initialValues.primaryCurrency || 'USD',
    sessionCurrency: initialValues.sessionCurrency || 'USD',
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [activeCurrencyField, setActiveCurrencyField] = useState<string>('primaryCurrency');
  const scrollRef = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // Responsive logo + header height across device classes.
  // The baked-in doctor photo occupies roughly the top third; the logo sits
  // over its lower-left. Scale both with the screen width so it stays
  // pixel-proportional on small phones through tablets.
  const logoWidth = width <= 360 ? 150 : width <= 430 ? 172 : width <= 767 ? 200 : 220;

  const steps = config.steps || [];
  const totalSteps = steps.length;
  const currentStep: KYCStepConfig | undefined = steps[currentStepIndex];

  const updateField = useCallback((fieldId: string, value: any) => {
    setFormData((prev) => ({ ...prev, [fieldId]: value }));
    setErrors((prev) => {
      if (prev[fieldId]) {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      }
      return prev;
    });
  }, []);

  const toggleInterest = useCallback((interest: string) => {
    setFormData((prev) => {
      const currentList: string[] = prev.interests || [];
      const exists = currentList.includes(interest);
      const nextList = exists
        ? currentList.filter((i) => i !== interest)
        : [...currentList, interest];
      return { ...prev, interests: nextList };
    });
  }, []);

  const rawUsername = typeof formData.username === 'string' ? formData.username : '';
  const usernameVal = rawUsername.trim();
  const [usernameToQuery, setUsernameToQuery] = useState<string>('');

  const usernameCheck = useQuery(
    api.profiles.checkUsernameAvailability,
    usernameToQuery.length >= 3 ? { username: usernameToQuery } : 'skip'
  );

  // Check username availability when usernameToQuery changes (triggered onBlur)
  useEffect(() => {
    if (!usernameVal) {
      setErrors((prev) => {
        if (!prev.username) return prev;
        const next = { ...prev };
        delete next.username;
        return next;
      });
      return;
    }

    if (usernameVal.length < 3) {
      setErrors((prev) => ({
        ...prev,
        username: "Username must be at least 3 characters",
      }));
      return;
    }

    if (!/^[a-z0-9_]+$/.test(usernameVal.toLowerCase())) {
      setErrors((prev) => ({
        ...prev,
        username: "Username can only contain lowercase letters, numbers, and underscores",
      }));
      return;
    }

    if (usernameToQuery && usernameCheck && usernameCheck.available === false) {
      setErrors((prev) => ({
        ...prev,
        username: `Username '@${usernameToQuery}' already exists.`,
      }));
    } else if (usernameToQuery && usernameCheck && usernameCheck.available === true) {
      setErrors((prev) => {
        if (!prev.username) return prev;
        const next = { ...prev };
        delete next.username;
        return next;
      });
    }
  }, [usernameVal, usernameToQuery, usernameCheck]);

  const validateStep = (stepConfig: KYCStepConfig): boolean => {
    const newErrors: Record<string, string> = {};
    for (const field of stepConfig.fields) {
      const val = formData[field.id];
      const strVal = typeof val === 'string' ? val.trim() : val;

      if (field.required && (strVal === undefined || strVal === null || strVal === '')) {
        newErrors[field.id] = field.validation?.message || `${field.label} is required`;
        continue;
      }

      if (field.validation && strVal !== undefined && strVal !== null && strVal !== '') {
        const rules = field.validation;
        if (rules.minLength && typeof strVal === 'string' && strVal.length < rules.minLength) {
          newErrors[field.id] = rules.message || `${field.label} must be at least ${rules.minLength} characters`;
        } else if (rules.pattern && typeof strVal === 'string' && !new RegExp(rules.pattern).test(strVal)) {
          newErrors[field.id] = rules.message || `Invalid format for ${field.label}`;
        } else if (rules.match && formData[rules.match] !== val) {
          newErrors[field.id] = rules.message || `Fields do not match`;
        } else if (rules.minNumber && (isNaN(Number(val)) || Number(val) < rules.minNumber)) {
          newErrors[field.id] = rules.message || `Must be at least ${rules.minNumber}`;
        }
      }

      if (field.id === 'username' || field.availabilityCheck) {
        if (usernameVal && usernameCheck && usernameCheck.available === false) {
          newErrors[field.id] = `Username '@${usernameVal}' already exists.`;
        }
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleContinue = async () => {
    if (!currentStep) return;

    if (usernameVal && usernameVal.length >= 3 && usernameVal !== usernameToQuery) {
      setUsernameToQuery(usernameVal);
    }

    if (!validateStep(currentStep)) {
      return;
    }

    if (currentStepIndex < totalSteps - 1) {
      setCurrentStepIndex((prev) => prev + 1);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } else {
      // Final step submit
      setSubmitting(true);
      setSubmitError('');
      try {
        await onSubmit(formData);
      } catch (err: any) {
        setSubmitError(err?.message ?? 'An error occurred during submission.');
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleSkip = () => {
    if (!currentStep || !currentStep.skippable) return;

    // Omit / clear fields belonging to this skippable step
    setFormData((prev) => {
      const next = { ...prev };
      for (const field of currentStep.fields) {
        delete next[field.id];
      }
      return next;
    });

    setErrors({});

    if (currentStepIndex < totalSteps - 1) {
      setCurrentStepIndex((prev) => prev + 1);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } else {
      // Final step skipped — submit remaining data
      handleContinue();
    }
  };

  const handleBack = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev) => prev - 1);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } else {
      onCancel();
    }
  };

  if (!currentStep) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator color={Colors.actionPrimary} size="large" />
      </View>
    );
  }

  const isLastStep = currentStepIndex === totalSteps - 1;

  return (
    <View style={styles.bg}>
      <ImageBackground source={LOGIN_BG} style={styles.bg} resizeMode="cover">
        <ScrollView
          ref={scrollRef}
          style={styles.scrollContainer}
          contentContainerStyle={[styles.contentContainer, { paddingTop: insets.top + spacing.space2 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Doctors hero area with red logo on lower-left */}
          <View style={styles.heroArea}>
            <Image
              source={RED_LOGO}
              style={{ width: logoWidth, height: logoWidth * LOGO_ASPECT }}
              resizeMode="contain"
              accessibilityLabel="Ambrosia — Your Trusted Health Ecosystem"
            />
          </View>

          {/* Header & Wizard Progress Bar */}
          <View style={styles.wizardHeader}>
            <Text style={styles.stepChip} allowFontScaling={false}>
              Step {currentStepIndex + 1} of {totalSteps} of your details
            </Text>
            <WizardProgressBar
              step={currentStepIndex + 1}
              total={totalSteps}
              style={styles.progressOverride}
              fillColor="#22C55E"
              trackColor="#FFFFFF"
            />
          </View>

          {/* Optional Top Preview Component */}
          {currentStepIndex === 0 && headerPreview}

          {/* Step Heading */}
          <Text style={styles.stepTitle} allowFontScaling={false}>{currentStep.title}</Text>
          <Text style={styles.stepSubtitle} allowFontScaling={false}>{currentStep.subtitle}</Text>

      {/* Dynamic Field Renderer */}
      <View style={styles.fieldsWrap}>
        {currentStep.fields.map((field: KYCFieldConfig) => {
          const val = formData[field.id] ?? '';
          const err = errors[field.id];

          if (field.type === 'text' || field.type === 'email' || field.type === 'phone' || field.type === 'number' || field.type === 'decimal' || field.type === 'url') {
            const isUsernameField = field.id === 'username' || !!field.availabilityCheck;
            const isChecking = isUsernameField && usernameVal.length >= 3 && usernameCheck === undefined;

            return (
              <AppInput
                key={field.id}
                label={field.label}
                placeholder={field.placeholder}
                value={String(val)}
                onChangeText={(text) => updateField(field.id, text)}
                error={err}
                trailingIcon={
                  isChecking ? (
                    <ActivityIndicator size="small" color={Colors.actionPrimary} />
                  ) : undefined
                }
                keyboardType={
                  field.type === 'email' ? 'email-address' :
                  field.type === 'phone' ? 'number-pad' :
                  field.type === 'decimal' ? 'decimal-pad' :
                  field.type === 'number' ? 'number-pad' :
                  field.type === 'url' ? 'url' : 'default'
                }
                autoCapitalize={field.type === 'email' || field.type === 'url' || isUsernameField ? 'none' : 'sentences'}
                maxLength={field.maxLength}
                onBlur={() => {
                  if (isUsernameField && usernameVal.length >= 3 && usernameVal !== usernameToQuery) {
                    setUsernameToQuery(usernameVal);
                  }
                }}
                accessibilityLabel={field.label}
              />
            );
          }

          if (field.type === 'password' || field.type === 'pin') {
            return (
              <PasswordInput
                key={field.id}
                label={field.label}
                placeholder={field.placeholder}
                value={String(val)}
                onChangeText={(text) => updateField(field.id, text)}
                error={err}
                maxLength={field.type === 'pin' ? 4 : field.maxLength}
                keyboardType={field.type === 'pin' ? 'number-pad' : 'default'}
                accessibilityLabel={field.label}
              />
            );
          }

          if (field.type === 'textarea') {
            return (
              <TextareaInput
                key={field.id}
                label={field.label}
                placeholder={field.placeholder}
                value={String(val)}
                onChangeText={(text) => updateField(field.id, text)}
                error={err}
                maxLength={field.maxLength || 500}
                accessibilityLabel={field.label}
              />
            );
          }

          if (field.type === 'toggle') {
            return (
              <View key={field.id} style={styles.toggleRow}>
                <Text style={styles.toggleLabel} allowFontScaling={false}>{field.label}</Text>
                <AppSwitch
                  value={Boolean(val)}
                  onValueChange={(v) => updateField(field.id, v)}
                  accessibilityLabel={field.label}
                />
              </View>
            );
          }

          if (field.type === 'select') {
            return (
              <SelectField
                key={field.id}
                label={field.label}
                value={String(val)}
                options={field.options || []}
                onSelect={(v) => updateField(field.id, v)}
                error={err}
                placeholder={field.placeholder}
              />
            );
          }

          if (field.type === 'currency-select') {
            const currentCurrency = (formData[field.id] as Currency) || 'USD';
            const CURRENCY_OPTIONS: { code: Currency; label: string }[] = [
              { code: 'NGN', label: '₦ Naira' },
              { code: 'USD', label: '$ Dollar' },
              { code: 'GBP', label: '£ Pound' },
              { code: 'GHS', label: 'Ghana Cedi' },
            ];
            return (
              <View key={field.id} style={styles.currencyWrap}>
                <Text style={styles.currencySubhead} allowFontScaling={false}>
                  choose a default currency
                </Text>
                {CURRENCY_OPTIONS.map((item) => {
                  const isSelected = currentCurrency === item.code;
                  return (
                    <TouchableOpacity
                      key={item.code}
                      style={[
                        styles.currencyItemBtn,
                        isSelected && styles.currencyItemBtnSelected,
                      ]}
                      onPress={() => updateField(field.id, item.code)}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                    >
                      <Text style={styles.currencyItemText} allowFontScaling={false}>
                        {item.label}
                      </Text>
                      <Ionicons name="arrow-forward" size={18} color="#001233" />
                    </TouchableOpacity>
                  );
                })}
              </View>
            );
          }

          if (field.type === 'multi-select') {
            const selectedList: string[] = formData[field.id] || [];
            const options = field.options || [];
            return (
              <View key={field.id} style={styles.multiSelectWrap}>
                <View style={styles.optionsGrid}>
                  {options.map((opt, idx) => {
                    const selected = selectedList.includes(opt.value);
                    const palette = TOPIC_PALETTES[idx % TOPIC_PALETTES.length];
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={[
                          styles.topicChip,
                          { backgroundColor: palette.bg },
                          selected && styles.topicChipSelected,
                        ]}
                        onPress={() => toggleInterest(opt.value)}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel={opt.label}
                      >
                        <Text
                          style={[
                            styles.topicChipText,
                            { color: palette.text },
                            selected && styles.topicChipTextSelected,
                          ]}
                          allowFontScaling={false}
                        >
                          {opt.label}
                        </Text>
                        {selected && (
                          <Ionicons name="checkmark-circle" size={16} color="#D00C0C" />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {!!err && <Text style={styles.errorText} allowFontScaling={false}>{err}</Text>}
              </View>
            );
          }

          if (field.type === 'schedule') {
            return (
              <WeeklyScheduleField
                key={field.id}
                value={formData[field.id] || DEFAULT_HOURS}
                onChange={(hours) => updateField(field.id, hours)}
                error={err}
              />
            );
          }

          return null;
        })}
      </View>

      {/* Submit / General Error */}
      {!!submitError && (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={Colors.statusDanger} />
          <Text style={styles.errorBoxText} allowFontScaling={false}>{submitError}</Text>
        </View>
      )}

      {/* Navigation Buttons Row — Exact Figma Silver/Red/Green Pill Buttons */}
      <View style={styles.navRow}>
        <TouchableOpacity
          style={styles.navBtn}
          onPress={handleBack}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <LinearGradient
            colors={["#FFFFFF", "#D3D9E2", "#9EA8B5"]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.backPill}
          >
            <Ionicons name="arrow-back" size={18} color="#D00C0C" />
            <Text style={styles.backPillText} allowFontScaling={false}>Back</Text>
          </LinearGradient>
        </TouchableOpacity>

        {currentStep.skippable && (
          <GhostButton
            label="Skip"
            onPress={handleSkip}
            style={styles.navBtn}
            accessibilityLabel="Skip step"
          />
        )}

        <TouchableOpacity
          style={styles.navBtn}
          onPress={handleContinue}
          disabled={submitting}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={isLastStep ? (submitButtonLabel || 'Create Account') : 'Continue'}
        >
          <LinearGradient
            colors={isLastStep ? ["#22C55E", "#15803D"] : ["#D00C0C", "#8B0000"]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.continuePill}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.continuePillText} allowFontScaling={false}>
                  {isLastStep ? (submitButtonLabel || 'Create Account') : 'Continue'}
                </Text>
                {!isLastStep && <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </ScrollView>
    </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, width: '100%', height: '100%', backgroundColor: '#001233' },
  scrollContainer: { flex: 1 },
  contentContainer: { paddingHorizontal: 20, paddingBottom: 48 },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  heroArea: { alignItems: 'flex-start', marginTop: 12, marginBottom: 16 },
  wizardHeader: { marginBottom: 16 },
  stepChip: { fontSize: 16, color: '#38BDF8', fontWeight: '700', marginBottom: 10 },
  progressOverride: { marginHorizontal: 0, marginBottom: 14, height: 6, borderRadius: 3 },
  stepTitle: { fontSize: 22, color: '#D00C0C', fontWeight: '700', marginBottom: 4 },
  stepSubtitle: { fontSize: 14, color: '#FFFFFF', lineHeight: 20, marginBottom: 20 },
  fieldsWrap: { minHeight: 240 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, marginBottom: 12 },
  toggleLabel: { fontSize: 15, color: '#FFFFFF', fontWeight: '500' },
  fieldLabel: { fontSize: 14, color: '#FFFFFF', fontWeight: '500', marginBottom: 8 },
  currencyWrap: { marginBottom: 20 },
  currencySubhead: { fontSize: 14, color: '#FFFFFF', fontWeight: '500', marginBottom: 12 },
  currencyItemBtn: {
    height: 48,
    borderRadius: 10,
    backgroundColor: '#72B5F6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  currencyItemBtnSelected: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: '#89C2F8',
  },
  currencyItemText: { fontSize: 15, fontWeight: '600', color: '#001233' },
  multiSelectWrap: { marginBottom: 20 },
  optionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  topicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  topicChipSelected: {
    borderColor: '#D00C0C',
    borderWidth: 2,
  },
  topicChipText: { fontSize: 13, fontWeight: '500' },
  topicChipTextSelected: { fontWeight: '700' },
  errorText: { ...typeScale.caption, color: '#D00C0C', fontWeight: '500', marginTop: 4 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(208, 12, 12, 0.15)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D00C0C',
    padding: 12,
    marginBottom: 16,
  },
  errorBoxText: { fontSize: 13, color: '#FFAAA6', flex: 1 },
  navRow: { flexDirection: 'row', gap: 12, marginTop: 24, paddingTop: 8, marginBottom: 20 },
  navBtn: { flex: 1 },
  backPill: {
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 4,
  },
  backPillText: {
    color: '#D00C0C',
    fontWeight: '700',
    fontSize: 15,
  },
  continuePill: {
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 4,
  },
  continuePillText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
});
