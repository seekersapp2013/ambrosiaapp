import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  ActivityIndicator,
  Alert,
  ImageSourcePropType,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { useTabBarHeight } from "@/utils/useDeviceClass";
import { SignatureProviderCard } from "@/components/booking/SignatureProviderCard";
import { ProviderProfileView } from "@/components/provider/ProviderProfileView";

type BookingStep = "profile" | "mode" | "datetime" | "confirm" | "confirmed";
type ConsultationMode = "ONLINE" | "IN_PERSON";

const SPECIALTY_IMAGE_MAP: Record<string, ImageSourcePropType> = {
  "general practice": require("@/assets/images/bk1.png"),
  cardiology: require("@/assets/images/bk2.png"),
  "obstetrics & gynaecology": require("@/assets/images/bk3.png"),
  dermatology: require("@/assets/images/bk4.png"),
  pediatrics: require("@/assets/images/bk5.png"),
  "mental health": require("@/assets/images/bk6.png"),
  "food nutritionist": require("@/assets/images/bk7.png"),
  neurology: require("@/assets/images/bk8.png"),
  "fitness coach": require("@/assets/images/bk9.png"),
  veterinary: require("@/assets/images/bk10.png"),
};

const TIME_COLUMNS = [
  {
    header: "MORNING",
    slots: [
      { label: "9.00 am", value: "09:00" },
      { label: "10.00 am", value: "10:00" },
      { label: "11.00 am", value: "11:00" },
    ],
  },
  {
    header: "NOON",
    slots: [
      { label: "12.00 pm", value: "12:00" },
      { label: "1.00 pm", value: "13:00" },
      { label: "2.00 pm", value: "14:00" },
    ],
  },
  {
    header: "EVENING",
    slots: [
      { label: "4.00 pm", value: "16:00" },
      { label: "5.00 pm", value: "17:00" },
      { label: "6.00 pm", value: "18:00" },
    ],
  },
];

function formatMoney(amount: number, currency: string): string {
  const sym =
    currency === "NGN"
      ? "N"
      : currency === "GBP"
      ? "£"
      : currency === "EUR"
      ? "€"
      : "$";
  return `${sym}${amount.toLocaleString("en-US", {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function extractExperience(aboutUser?: string, yearsExp?: number | null): string {
  if (yearsExp && yearsExp > 0) return `${yearsExp}yrs experience`;
  if (aboutUser) {
    const match = aboutUser.match(/(\d+\s*yrs?\s*experience)/i);
    if (match) return match[1].replace(/\s+/g, " ");
  }
  return "5yrs experience";
}

function formatDateReadable(dateStr: string): string {
  try {
    const d = new Date(`${dateStr}T00:00:00`);
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

function formatTimeReadable(time24: string): string {
  const [h, m] = time24.split(":").map(Number);
  const ampm = h >= 12 ? "Pm" : "Am";
  const hr = h % 12 || 12;
  return `${hr}.${m.toString().padStart(2, "0")} ${ampm} (WAT)`;
}

export default function BookingDetailScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const tabBarHeight = useTabBarHeight();
  const { id, condition, referralId, startStep } = useLocalSearchParams<{
    id: string;
    condition?: string;
    referralId?: string;
    startStep?: string;
  }>();

  const [step, setStep] = useState<BookingStep>(
    startStep === "mode" ? "mode" : "profile"
  );
  const [consultationMode, setConsultationMode] =
    useState<ConsultationMode>("ONLINE");

  const today = useMemo(() => new Date(), []);
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth()); // 0-11
  const [selectedDay, setSelectedDay] = useState(today.getDate());
  const [selectedTime, setSelectedTime] = useState("10:00");

  const [isPaying, setIsPaying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedBookingId, setConfirmedBookingId] =
    useState<Id<"bookings"> | null>(null);

  const isValidId =
    !!id &&
    id.length > 10 &&
    ![
      "new",
      "providers",
      "categories",
      "history",
      "settings",
      "events",
      "provider-signup",
      "create-event",
      "my-sessions",
      "live-session",
      "recordings",
      "referrals",
      "referral-detail",
      "event-detail",
      "booking-detail",
    ].includes(id);

  const currentUser = useQuery(api.users.viewer);
  const myWallet = useQuery(
    api.wallets.getMyWallet.getMyWallet,
    currentUser?._id ? { userId: currentUser._id } : "skip"
  );

  const providerSubscription = useQuery(
    api.bookingSubscribers.getSubscriberByUserId,
    isValidId ? { userId: id as Id<"users"> } : "skip"
  );
  const providerProfile = useQuery(
    api.profiles.getProfileByUserId,
    isValidId ? { userId: id as Id<"users"> } : "skip"
  );
  const avatarUrl = useQuery(
    api.files.getFileUrl,
    providerProfile?.avatar ? { storageId: providerProfile.avatar } : "skip"
  );

  const payForBooking = useMutation(api.bookingPayment.payForBooking);
  const createBooking = useMutation(api.bookings.createBooking);
  const cancelBooking = useMutation(api.bookings.cancelBooking);
  const rescheduleBooking = useMutation(api.bookings.rescheduleBooking);

  const isLoading =
    isValidId &&
    (providerSubscription === undefined || providerProfile === undefined);

  const selectedDateStr = useMemo(() => {
    const mm = String(calMonth + 1).padStart(2, "0");
    const dd = String(selectedDay).padStart(2, "0");
    return `${calYear}-${mm}-${dd}`;
  }, [calYear, calMonth, selectedDay]);

  const daysInMonth = useMemo(
    () => new Date(calYear, calMonth + 1, 0).getDate(),
    [calYear, calMonth]
  );

  const monthLabel = useMemo(() => {
    const d = new Date(calYear, calMonth, 1);
    return d.toLocaleDateString("en-US", { month: "long" });
  }, [calYear, calMonth]);

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
    setSelectedDay(1);
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
    setSelectedDay(1);
  };

  const handleBack = () => {
    if (step === "mode") {
      setStep("profile");
      return;
    }
    if (step === "datetime") {
      setStep(confirmedBookingId ? "confirmed" : "mode");
      return;
    }
    if (step === "confirm") {
      setStep("datetime");
      return;
    }
    if (step === "confirmed") {
      history.goBack(router, "/(tabs)/booking");
      return;
    }
    history.goBack(router, "/(tabs)/booking");
  };

  if (!isValidId) {
    return (
      <AppBackground>
        <TopNav variant="feed" feedLabel="BOOKING" />
        <View style={styles.center}>
          <Text style={styles.errorText} allowFontScaling={false}>
            Provider not found.
          </Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => history.goBack(router, "/(tabs)/booking")}
          >
            <Text style={styles.retryBtnText} allowFontScaling={false}>
              Back to Booking
            </Text>
          </TouchableOpacity>
        </View>
      </AppBackground>
    );
  }

  if (isLoading) {
    return (
      <AppBackground>
        <TopNav variant="feed" feedLabel="BOOKING" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#00E600" />
        </View>
      </AppBackground>
    );
  }

  if (!providerSubscription || !providerProfile) {
    return (
      <AppBackground>
        <TopNav variant="feed" feedLabel="BOOKING" />
        <View style={styles.center}>
          <Text style={styles.errorText} allowFontScaling={false}>
            This provider is unavailable for booking.
          </Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => history.goBack(router, "/(tabs)/booking")}
          >
            <Text style={styles.retryBtnText} allowFontScaling={false}>
              Go Back
            </Text>
          </TouchableOpacity>
        </View>
      </AppBackground>
    );
  }

  const providerName =
    providerProfile.name || providerProfile.username || providerSubscription.jobTitle;
  const specialization = providerSubscription.specialization || "General Practice";
  const currency = (providerSubscription as any).sessionCurrency || "USD";
  const feeAmount =
    providerSubscription.oneOnOnePrice ?? providerSubscription.sessionPrice ?? 50;
  const experienceLabel = extractExperience(
    providerSubscription.aboutUser,
    (providerSubscription as any).yearsOfExperience
  );
  const locationLabel =
    (providerSubscription as any).practiceLocation || specialization;
  const modes = (providerSubscription as any).consultationModes as
    | string[]
    | undefined;
  const modesLabel =
    modes && modes.length === 1
      ? modes[0] === "ONLINE"
        ? "Online"
        : "In-Person"
      : "Online / In-Person";
  const thumbnailSource =
    SPECIALTY_IMAGE_MAP[specialization.toLowerCase()] ??
    SPECIALTY_IMAGE_MAP["general practice"];
  const conditionTitle =
    condition ||
    ((providerSubscription as any).specialtiesList?.[0] ?? specialization);

  const walletBalance =
    (myWallet?.balances?.[
      currency as keyof typeof myWallet.balances
    ] as number | undefined) ?? 0;

  const handleConfirmAndPay = async () => {
    setErrorMsg(null);
    setIsPaying(true);
    try {
      if (confirmedBookingId) {
        // Reschedule existing confirmed booking
        await rescheduleBooking({
          bookingId: confirmedBookingId,
          newDate: selectedDateStr,
          newTime: selectedTime,
        });
        setStep("confirmed");
        return;
      }

      const paymentRes = await payForBooking({
        providerId: id as Id<"users">,
        amount: feeAmount,
        currency,
        sessionDate: selectedDateStr,
        sessionTime: selectedTime,
        duration: 60,
        sessionType: "ONE_ON_ONE",
      });

      const bookingId = await createBooking({
        providerId: id as Id<"users">,
        sessionDate: selectedDateStr,
        sessionTime: selectedTime,
        duration: 60,
        paymentTxHash: paymentRes.transactionId,
        consultationMode,
        conditionCategory: conditionTitle,
        ...(referralId ? { referralId: referralId as Id<"referrals"> } : {}),
      });

      setConfirmedBookingId(bookingId);
      setStep("confirmed");
    } catch (err: any) {
      setErrorMsg(err?.message || "Payment or booking failed. Please try again.");
    } finally {
      setIsPaying(false);
    }
  };

  const handleCancelConfirmed = async () => {
    if (!confirmedBookingId) {
      router.replace("/(tabs)/booking" as any);
      return;
    }
    try {
      await cancelBooking({ bookingId: confirmedBookingId });
      Alert.alert("Cancelled", "Your booking has been cancelled.");
      router.replace("/(tabs)/booking" as any);
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Could not cancel booking.");
    }
  };

  if (step === "profile") {
    return (
      <ProviderProfileView
        userId={id as Id<"users">}
        feedLabel="BOOKING"
        onBack={handleBack}
        onBookPress={() => setStep("mode")}
      />
    );
  }

  return (
    <AppBackground>
      <View style={styles.container}>
        <TopNav variant="feed" feedLabel="BOOKING" />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: tabBarHeight + 28 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Top Header Row: Back Arrow + Book a Doctor | Specialty Thumbnail */}
          <View style={styles.topHeaderRow}>
            <View style={styles.topHeaderLeft}>
              <TouchableOpacity
                onPress={handleBack}
                style={styles.backBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
              </TouchableOpacity>
              <Text style={styles.bookADoctorText} allowFontScaling={false}>
                Book a Doctor
              </Text>
            </View>

            {step !== "confirmed" && (
              <View style={styles.thumbWrap}>
                <Image
                  source={thumbnailSource}
                  style={styles.thumbImage}
                  resizeMode="contain"
                />
              </View>
            )}
          </View>

          {/* ── STEP 5: BOOKING CONFIRMED ── */}
          {step === "confirmed" ? (
            <View>
              <View style={styles.confirmedHero}>
                <Ionicons name="checkmark-circle" size={68} color="#00E600" />
                <Text style={styles.confirmedTitle} allowFontScaling={false}>
                  Booking Confirmed!
                </Text>
                <Text style={styles.confirmedSub} allowFontScaling={false}>
                  Your Appointment has been scheduled
                </Text>
              </View>

              <SignatureProviderCard
                name={providerName}
                experience={experienceLabel}
                location={locationLabel}
                rating={(providerSubscription as any).averageRating ?? 5}
                modesLabel={modesLabel}
                roleLabel={providerSubscription.jobTitle}
                isCertified
                avatarUrl={avatarUrl}
                compactPhoto
              />

              <View style={[styles.summaryCard, { marginTop: 14 }]}>
                <SummaryRow
                  icon="videocam"
                  label="Consultation Type"
                  value={consultationMode === "ONLINE" ? "Online" : "In-person"}
                />
                <View style={styles.summaryDivider} />
                <SummaryRow
                  icon="calendar"
                  label="Date"
                  value={formatDateReadable(selectedDateStr)}
                />
                <View style={styles.summaryDivider} />
                <SummaryRow
                  icon="time"
                  label="Time"
                  value={formatTimeReadable(selectedTime)}
                />
                <View style={styles.summaryDivider} />
                <SummaryRow
                  icon="cash-outline"
                  label="Consultation Fee"
                  value={formatMoney(feeAmount, currency)}
                />
              </View>

              <View style={styles.confirmedActionsRow}>
                <View style={styles.confirmedRedBadge}>
                  <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                  <Text style={styles.confirmedRedText} allowFontScaling={false}>
                    CONFIRMED
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.rescheduleBtn}
                  onPress={() => setStep("datetime")}
                  activeOpacity={0.85}
                >
                  <Text style={styles.rescheduleText} allowFontScaling={false}>
                    RESCHEDULE
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={handleCancelConfirmed}
                activeOpacity={0.85}
              >
                <Text style={styles.cancelText} allowFontScaling={false}>
                  CANCEL
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              {/* Condition / Specialty Title */}
              <View style={styles.conditionBlock}>
                <Text style={styles.conditionTitle} allowFontScaling={false}>
                  {conditionTitle}
                </Text>
                <Text style={styles.conditionSubtitle} allowFontScaling={false}>
                  Find a trusted health care provider for your needs
                </Text>
              </View>

              {/* Green Uppercase Specialty Label */}
              <Text style={styles.specialtyBannerText} allowFontScaling={false}>
                {specialization.toUpperCase()}
              </Text>

              {/* Signature Provider Card (with overlapping portrait photo) */}
              <SignatureProviderCard
                name={providerName}
                experience={experienceLabel}
                location={locationLabel}
                rating={(providerSubscription as any).averageRating ?? 5}
                modesLabel={modesLabel}
                roleLabel={providerSubscription.jobTitle}
                isCertified
                avatarUrl={avatarUrl}
                showBio={step === "profile"}
                jobTitle={providerSubscription.jobTitle}
                bio={providerSubscription.aboutUser}
                specialties={(providerSubscription as any).specialtiesList}
                languages={(providerSubscription as any).languages}
              />

              {/* ── STEP 1: PROVIDER PROFILE CTA ── */}
              {step === "profile" && (
                <GreenCtaButton
                  label="Book an Appointment"
                  onPress={() => setStep("mode")}
                />
              )}

              {/* ── STEP 2: CONSULTATION MODE ── */}
              {step === "mode" && (
                <View style={styles.stepBody}>
                  <TouchableOpacity
                    style={[
                      styles.modeCard,
                      consultationMode === "ONLINE" && styles.modeCardActive,
                    ]}
                    onPress={() => setConsultationMode("ONLINE")}
                    activeOpacity={0.85}
                  >
                    <View>
                      <Text style={styles.modeTitle} allowFontScaling={false}>
                        Online Consultation
                      </Text>
                      <Text style={styles.modeSub} allowFontScaling={false}>
                        Talk to the doctor from anywhere
                      </Text>
                    </View>
                    <View style={styles.radioOuter}>
                      {consultationMode === "ONLINE" && (
                        <View style={styles.radioInner} />
                      )}
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.modeCard,
                      consultationMode === "IN_PERSON" && styles.modeCardActive,
                    ]}
                    onPress={() => setConsultationMode("IN_PERSON")}
                    activeOpacity={0.85}
                  >
                    <View>
                      <Text style={styles.modeTitle} allowFontScaling={false}>
                        In-person Visit
                      </Text>
                      <Text style={styles.modeSub} allowFontScaling={false}>
                        Visit to the Hospital
                      </Text>
                    </View>
                    <View style={styles.radioOuter}>
                      {consultationMode === "IN_PERSON" && (
                        <View style={styles.radioInner} />
                      )}
                    </View>
                  </TouchableOpacity>

                  <View style={styles.priceBanner}>
                    <Text style={styles.priceBannerText} allowFontScaling={false}>
                      {formatMoney(feeAmount, currency)}
                    </Text>
                  </View>

                  <GreenCtaButton
                    label="Continue"
                    onPress={() => setStep("datetime")}
                  />
                </View>
              )}

              {/* ── STEP 3: DATE & TIME SELECTION ── */}
              {step === "datetime" && (
                <View style={styles.stepBody}>
                  <Text style={styles.selectDateTitle} allowFontScaling={false}>
                    Select Date & Time
                  </Text>

                  <View style={styles.dateTimeRow}>
                    {/* Left: Calendar Card */}
                    <View style={styles.calendarCard}>
                      <View style={styles.calendarHeader}>
                        <TouchableOpacity onPress={handlePrevMonth} hitSlop={8}>
                          <Ionicons name="chevron-back" size={14} color="#559EFD" />
                        </TouchableOpacity>
                        <Text style={styles.calendarHeaderText} allowFontScaling={false}>
                          {monthLabel} {calYear}
                        </Text>
                        <TouchableOpacity onPress={handleNextMonth} hitSlop={8}>
                          <Ionicons name="chevron-forward" size={14} color="#559EFD" />
                        </TouchableOpacity>
                      </View>
                      <View style={styles.calendarHeaderDivider} />

                      <View style={styles.calendarGrid}>
                        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                          (day) => {
                            const isSelected = day === selectedDay;
                            return (
                              <TouchableOpacity
                                key={day}
                                style={[
                                  styles.dayCell,
                                  isSelected && styles.dayCellSelected,
                                ]}
                                onPress={() => setSelectedDay(day)}
                                activeOpacity={0.75}
                              >
                                <Text
                                  style={[
                                    styles.dayText,
                                    isSelected && styles.dayTextSelected,
                                  ]}
                                  allowFontScaling={false}
                                >
                                  {day}
                                </Text>
                              </TouchableOpacity>
                            );
                          }
                        )}
                      </View>
                    </View>

                    {/* Right: Morning / Noon / Evening Time Slots */}
                    <View style={styles.timeCard}>
                      {TIME_COLUMNS.map((col, colIdx) => (
                        <View
                          key={col.header}
                          style={[
                            styles.timeCol,
                            colIdx > 0 && styles.timeColBorder,
                          ]}
                        >
                          <Text style={styles.timeColHeader} allowFontScaling={false}>
                            {col.header}
                          </Text>
                          {col.slots.map((slot) => {
                            const isSelected = selectedTime === slot.value;
                            return (
                              <TouchableOpacity
                                key={slot.value}
                                style={[
                                  styles.timeSlotBtn,
                                  isSelected && styles.timeSlotBtnSelected,
                                ]}
                                onPress={() => setSelectedTime(slot.value)}
                                activeOpacity={0.75}
                              >
                                <Text
                                  style={[
                                    styles.timeSlotText,
                                    isSelected && styles.timeSlotTextSelected,
                                  ]}
                                  allowFontScaling={false}
                                >
                                  {slot.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ))}
                    </View>
                  </View>

                  <GreenCtaButton
                    label="Continue"
                    onPress={() =>
                      confirmedBookingId
                        ? handleConfirmAndPay()
                        : setStep("confirm")
                    }
                  />
                </View>
              )}

              {/* ── STEP 4: CONFIRM & PAY ── */}
              {step === "confirm" && (
                <View style={styles.stepBody}>
                  <View style={styles.summaryCard}>
                    <SummaryRow
                      icon="videocam"
                      label="Consultation Type"
                      value={consultationMode === "ONLINE" ? "Online" : "In-person"}
                    />
                    <View style={styles.summaryDivider} />
                    <SummaryRow
                      icon="calendar"
                      label="Date"
                      value={formatDateReadable(selectedDateStr)}
                    />
                    <View style={styles.summaryDivider} />
                    <SummaryRow
                      icon="time"
                      label="Time"
                      value={formatTimeReadable(selectedTime)}
                    />
                    <View style={styles.summaryDivider} />
                    <SummaryRow
                      icon="cash-outline"
                      label="Consultation Fee"
                      value={formatMoney(feeAmount, currency)}
                    />
                  </View>

                  {/* Wallet Balance Banner */}
                  <View style={styles.walletBanner}>
                    <View>
                      <Text style={styles.walletTitle} allowFontScaling={false}>
                        Wallet Balance
                      </Text>
                      <Text style={styles.walletSub} allowFontScaling={false}>
                        This provider charges in {currency}
                      </Text>
                    </View>
                    <Text style={styles.walletAmount} allowFontScaling={false}>
                      {formatMoney(walletBalance, currency)}
                    </Text>
                  </View>

                  {errorMsg && (
                    <View style={styles.errorBanner}>
                      <Text style={styles.errorBannerText} allowFontScaling={false}>
                        {errorMsg}
                      </Text>
                    </View>
                  )}

                  <Text style={styles.termsText} allowFontScaling={false}>
                    By confirming, you agree to our{" "}
                    <Text style={styles.termsItalic}>terms of service</Text> and{" "}
                    <Text style={styles.termsItalic}>privacy conditions</Text>
                  </Text>

                  <GreenCtaButton
                    label={isPaying ? "Processing..." : "Confirm to pay"}
                    onPress={handleConfirmAndPay}
                    disabled={isPaying}
                  />
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </View>
    </AppBackground>
  );
}

function SummaryRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.summaryRow}>
      <View style={styles.summaryIconWrap}>
        <Ionicons name={icon} size={22} color="#559EFD" />
      </View>
      <View style={styles.summaryTextCol}>
        <Text style={styles.summaryLabel} allowFontScaling={false}>
          {label}
        </Text>
        <Text style={styles.summaryValue} allowFontScaling={false}>
          {value}
        </Text>
      </View>
    </View>
  );
}

function GreenCtaButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.ctaBtn, disabled && { opacity: 0.65 }]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
    >
      <LinearGradient
        colors={["#00E600", "#07501C"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.ctaGradient}
      >
        <Text style={styles.ctaText} allowFontScaling={false}>
          {label}
        </Text>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: "100%" },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 22, paddingTop: 4 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  errorText: { color: "#FFFFFF", fontSize: 15, textAlign: "center" },
  retryBtn: { backgroundColor: "#559EFD", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  retryBtnText: { color: "#0B2253", fontWeight: "700", fontSize: 13.5 },

  topHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  topHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  backBtn: { width: 32, height: 36, alignItems: "flex-start", justifyContent: "center" },
  bookADoctorText: { fontFamily: "Roboto_700Bold", fontSize: 18, fontWeight: "700", color: "#FFFFFF" },
  thumbWrap: { width: 54, height: 60, borderRadius: 10, overflow: "hidden" },
  thumbImage: { width: "100%", height: "100%" },

  conditionBlock: { marginBottom: 14 },
  conditionTitle: { fontFamily: "Roboto_700Bold", fontSize: 18, fontWeight: "700", color: "#FFFFFF" },
  conditionSubtitle: { fontFamily: "Roboto_400Regular", fontSize: 12, color: "#B4C2D9", marginTop: 2 },
  specialtyBannerText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 22,
    fontWeight: "700",
    color: "#00E600",
    letterSpacing: 0.4,
  },

  stepBody: { marginTop: 16, gap: 12 },

  // Mode cards
  modeCard: {
    backgroundColor: "#031240",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.75)",
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modeCardActive: {
    borderColor: "#00E600",
    backgroundColor: "#071E54",
  },
  modeTitle: { fontFamily: "Roboto_700Bold", fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
  modeSub: { fontFamily: "Roboto_400Regular", fontSize: 11, color: "#CBD5E1", marginTop: 3 },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#00E600" },
  priceBanner: {
    backgroundColor: "#559EFD",
    borderRadius: 12,
    paddingVertical: 18,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
  },
  priceBannerText: { fontFamily: "Roboto_700Bold", fontSize: 22, fontWeight: "700", color: "#0B2253" },

  // Date & Time
  selectDateTitle: { fontFamily: "Roboto_700Bold", fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
  dateTimeRow: { flexDirection: "row", gap: 10 },
  calendarCard: {
    flex: 0.95,
    backgroundColor: "#031240",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.75)",
    borderRadius: 12,
    padding: 10,
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 6,
  },
  calendarHeaderText: { fontFamily: "Roboto_500Medium", fontSize: 11.5, color: "#559EFD", fontWeight: "600" },
  calendarHeaderDivider: { height: 1, backgroundColor: "rgba(85, 158, 253, 0.25)", marginBottom: 8 },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-start" },
  dayCell: { width: "14.28%", aspectRatio: 1, alignItems: "center", justifyContent: "center", borderRadius: 6 },
  dayCellSelected: { backgroundColor: "#559EFD" },
  dayText: { fontFamily: "Roboto_400Regular", fontSize: 11, color: "#93C5FD" },
  dayTextSelected: { color: "#0B2253", fontWeight: "700" },

  timeCard: {
    flex: 1.15,
    backgroundColor: "#031240",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.75)",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    flexDirection: "row",
    alignSelf: "flex-start",
  },
  timeCol: { flex: 1, alignItems: "center", paddingHorizontal: 3 },
  timeColBorder: { borderLeftWidth: 1, borderLeftColor: "rgba(85, 158, 253, 0.2)" },
  timeColHeader: { fontFamily: "Roboto_700Bold", fontSize: 9.5, color: "#FFFFFF", marginBottom: 8 },
  timeSlotBtn: { paddingVertical: 5, paddingHorizontal: 4, borderRadius: 6, marginBottom: 4, width: "100%", alignItems: "center" },
  timeSlotBtnSelected: { backgroundColor: "#559EFD" },
  timeSlotText: { fontFamily: "Roboto_500Medium", fontSize: 10.5, color: "#559EFD" },
  timeSlotTextSelected: { color: "#0B2253", fontWeight: "700" },

  // Summary & Confirm
  summaryCard: {
    backgroundColor: "#031240",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.75)",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  summaryRow: { flexDirection: "row", alignItems: "center", paddingVertical: 11 },
  summaryIconWrap: { width: 42, alignItems: "flex-start" },
  summaryTextCol: { flex: 1, marginLeft: 24 },
  summaryLabel: { fontFamily: "Roboto_400Regular", fontSize: 11, color: "#CBD5E1" },
  summaryValue: { fontFamily: "Roboto_700Bold", fontSize: 13.5, fontWeight: "700", color: "#559EFD", marginTop: 2 },
  summaryDivider: { height: 1, backgroundColor: "rgba(85, 158, 253, 0.25)" },

  walletBanner: {
    backgroundColor: "#559EFD",
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  walletTitle: { fontFamily: "Roboto_700Bold", fontSize: 14, fontWeight: "700", color: "#0B2253" },
  walletSub: { fontFamily: "Roboto_400Regular", fontSize: 10, color: "#0B2253", marginTop: 2 },
  walletAmount: { fontFamily: "Roboto_700Bold", fontSize: 15, fontWeight: "700", color: "#0B2253" },

  errorBanner: {
    backgroundColor: "rgba(214, 10, 29, 0.2)",
    borderWidth: 1,
    borderColor: "#D60A1D",
    borderRadius: 10,
    padding: 10,
  },
  errorBannerText: { color: "#FCA5A5", fontSize: 12 },

  termsText: { fontFamily: "Roboto_400Regular", fontSize: 11, color: "#E2E8F0", marginTop: 4 },
  termsItalic: { fontStyle: "italic", textDecorationLine: "underline" },

  ctaBtn: { marginTop: 18, borderRadius: 10, overflow: "hidden" },
  ctaGradient: { paddingVertical: 13, alignItems: "center", justifyContent: "center" },
  ctaText: { fontFamily: "Roboto_700Bold", fontSize: 15.5, fontWeight: "700", color: "#FFFFFF" },

  // Confirmed screen
  confirmedHero: { alignItems: "center", marginVertical: 10 },
  confirmedTitle: { fontFamily: "Roboto_700Bold", fontSize: 17, fontWeight: "700", color: "#00E600", marginTop: 6 },
  confirmedSub: { fontFamily: "Roboto_400Regular", fontSize: 11, color: "#CBD5E1", marginTop: 2 },
  confirmedActionsRow: { flexDirection: "row", gap: 12, marginTop: 18 },
  confirmedRedBadge: {
    flex: 1,
    backgroundColor: "#D60A1D",
    borderRadius: 10,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  confirmedRedText: { fontFamily: "Roboto_700Bold", fontSize: 12.5, fontWeight: "700", color: "#FFFFFF" },
  rescheduleBtn: {
    flex: 1,
    backgroundColor: "#00E600",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rescheduleText: { fontFamily: "Roboto_700Bold", fontSize: 12.5, fontWeight: "700", color: "#0B2253" },
  cancelBtn: {
    backgroundColor: "#559EFD",
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 40,
    alignSelf: "center",
    marginTop: 12,
  },
  cancelText: { fontFamily: "Roboto_700Bold", fontSize: 12.5, fontWeight: "700", color: "#0B2253" },
});
