/**
 * Booking Providers & Events Seeding Engine — Convex
 *
 * Provides admin-callable mutations to seed realistic approved providers
 * across all 10 booking specialties (covering bk1–bk12) plus public group events
 * so the user booking flow can be tested end-to-end.
 */

import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { isAdmin } from "./moderationHelpers";

const DEFAULT_OPEN_HOURS = {
  monday: { start: "09:00", end: "17:00", available: true },
  tuesday: { start: "09:00", end: "17:00", available: true },
  wednesday: { start: "09:00", end: "17:00", available: true },
  thursday: { start: "09:00", end: "17:00", available: true },
  friday: { start: "09:00", end: "16:00", available: true },
  saturday: { start: "10:00", end: "14:00", available: true },
  sunday: { start: "00:00", end: "00:00", available: false },
};

interface SeedProviderDef {
  email: string;
  username: string;
  name: string;
  jobTitle: string;
  specialization: string;
  practiceLocation: string;
  aboutUser: string;
  offerDescription: string;
  sessionPrice: number;
  groupSessionPrice: number;
  averageRating: number;
  specialtiesList: string[];
  languages: string[];
  consultationModes: string[];
}

const SEED_PROVIDERS: SeedProviderDef[] = [
  // 1. General Practice
  {
    email: "seed.gp.adekunle@ambrosia.health",
    username: "dr_adekunle_gp",
    name: "Dr. Tunde Adekunle",
    jobTitle: "Consultant Family Physician",
    specialization: "General Practice",
    practiceLocation: "Lagoon Hospital, Victoria Island",
    aboutUser: "10 yrs experience in primary care, preventive medicine, and chronic disease management.",
    offerDescription: "Comprehensive family check-ups, fever & infection treatment, and prescription reviews.",
    sessionPrice: 35,
    groupSessionPrice: 15,
    averageRating: 4.9,
    specialtiesList: [
      "General Check-up | Wellness",
      "Fever & Infections",
      "Fatigue & General Malaise",
      "Prescription Refill",
      "Other Health Concern",
    ],
    languages: ["English", "Yoruba"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },
  {
    email: "seed.gp.okonkwo@ambrosia.health",
    username: "dr_chidinma_okonkwo",
    name: "Dr. Chidinma Okonkwo",
    jobTitle: "General Practitioner",
    specialization: "General Practice",
    practiceLocation: "Reddington Hospital, Ikeja",
    aboutUser: "7 yrs experience helping patients manage acute illnesses and holistic wellness.",
    offerDescription: "Prompt diagnosis, wellness screening, and ongoing primary health support.",
    sessionPrice: 30,
    groupSessionPrice: 12,
    averageRating: 4.8,
    specialtiesList: [
      "General Check-up | Wellness",
      "Fever & Infections",
      "Prescription Refill",
    ],
    languages: ["English", "Igbo"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },

  // 2. Cardiology
  {
    email: "seed.cardio.durotimi@ambrosia.health",
    username: "dr_abimbola_durotimi",
    name: "Dr. Abimbola Durotimi",
    jobTitle: "Consultant Cardiologist",
    specialization: "Cardiology",
    practiceLocation: "Ikeja Medical Centre",
    aboutUser: "5 yrs experience in clinical cardiology, hypertension care, and ECG interpretation.",
    offerDescription: "Heart check-ups, chest pain evaluation, blood pressure & cholesterol management.",
    sessionPrice: 65,
    groupSessionPrice: 25,
    averageRating: 4.9,
    specialtiesList: [
      "Heart Check-up | Chest Pain",
      "Palpitations | Blood Pressure",
      "Heart Rhythm | Cholesterol & Risk",
      "Breathlessness | Heart Failure",
      "Heart & Fitness | Other Concern",
    ],
    languages: ["English", "Yoruba"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },
  {
    email: "seed.cardio.ikechukwu@ambrosia.health",
    username: "dr_osita_ikechukwu",
    name: "Dr. Osita Ikechukwu",
    jobTitle: "Senior Interventional Cardiologist",
    specialization: "Cardiology",
    practiceLocation: "Federal Medical Centre Abuja",
    aboutUser: "12 yrs experience treating arrhythmias, heart failure, and cardiovascular risk.",
    offerDescription: "Specialist cardiac consultations, palpitation workups, and heart fitness plans.",
    sessionPrice: 80,
    groupSessionPrice: 30,
    averageRating: 5.0,
    specialtiesList: [
      "Heart Check-up | Chest Pain",
      "Palpitations | Blood Pressure",
      "Heart Rhythm | Cholesterol & Risk",
      "Breathlessness | Heart Failure",
    ],
    languages: ["English", "Igbo"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },

  // 3. Obstetrics & Gynaecology
  {
    email: "seed.obgyn.bello@ambrosia.health",
    username: "dr_amina_bello",
    name: "Dr. Amina Bello",
    jobTitle: "Consultant OB-GYN",
    specialization: "Obstetrics & Gynaecology",
    practiceLocation: "National Hospital Abuja",
    aboutUser: "9 yrs experience in maternal-fetal medicine, prenatal care, and women's wellness.",
    offerDescription: "Prenatal check-ups, fertility guidance, menstrual health, and routine screenings.",
    sessionPrice: 60,
    groupSessionPrice: 22,
    averageRating: 4.9,
    specialtiesList: [
      "Routine Screening | Pap Smear",
      "Pregnancy & Prenatal Care",
      "Menstrual Health & Pain",
      "Fertility & Family Planning",
      "Menopause & Hormonal Health",
    ],
    languages: ["English", "Hausa"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },
  {
    email: "seed.obgyn.fashola@ambrosia.health",
    username: "dr_funke_fashola",
    name: "Dr. Funke Fashola",
    jobTitle: "Gynaecologist & Fertility Specialist",
    specialization: "Obstetrics & Gynaecology",
    practiceLocation: "St. Nicholas Hospital, Lagos",
    aboutUser: "11 yrs experience supporting women through pregnancy, PCOS, and menopause.",
    offerDescription: "Personalized reproductive care, hormonal balance, and family planning.",
    sessionPrice: 70,
    groupSessionPrice: 25,
    averageRating: 4.8,
    specialtiesList: [
      "Pregnancy & Prenatal Care",
      "Fertility & Family Planning",
      "Menopause & Hormonal Health",
    ],
    languages: ["English", "Yoruba"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },

  // 4. Pediatrics
  {
    email: "seed.peds.nwosu@ambrosia.health",
    username: "dr_ngozi_nwosu",
    name: "Dr. Ngozi Nwosu",
    jobTitle: "Consultant Pediatrician",
    specialization: "Pediatrics",
    practiceLocation: "Massey Street Children's Hospital",
    aboutUser: "8 yrs experience in newborn care, childhood immunizations, and pediatric infections.",
    offerDescription: "Well-child exams, vaccination advice, fever care, and child nutrition.",
    sessionPrice: 45,
    groupSessionPrice: 18,
    averageRating: 4.9,
    specialtiesList: [
      "Well-Child Exam & Growth Check",
      "Vaccination Advice",
      "Childhood Infections & Fever",
      "Nutrition & Feeding Concerns",
      "Development & Behavioral Concerns",
    ],
    languages: ["English", "Igbo"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },
  {
    email: "seed.peds.daniels@ambrosia.health",
    username: "dr_samuel_daniels",
    name: "Dr. Samuel Daniels",
    jobTitle: "Developmental Pediatrician",
    specialization: "Pediatrics",
    practiceLocation: "Paediatric Care Clinic, Lekki",
    aboutUser: "6 yrs experience in child growth milestones, feeding, and behavioral support.",
    offerDescription: "Childhood development assessments, nutrition plans, and preventive pediatrics.",
    sessionPrice: 50,
    groupSessionPrice: 20,
    averageRating: 4.7,
    specialtiesList: [
      "Well-Child Exam & Growth Check",
      "Nutrition & Feeding Concerns",
      "Development & Behavioral Concerns",
    ],
    languages: ["English"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },

  // 5. Dermatology
  {
    email: "seed.derm.adeyemi@ambrosia.health",
    username: "dr_seun_adeyemi",
    name: "Dr. Seun Adeyemi",
    jobTitle: "Consultant Dermatologist",
    specialization: "Dermatology",
    practiceLocation: "Skin & Laser Clinic, Victoria Island",
    aboutUser: "7 yrs experience treating melanin-rich skin, acne, eczema, and scalp disorders.",
    offerDescription: "Acne & blemish plans, eczema relief, mole checks, and hair loss consultations.",
    sessionPrice: 55,
    groupSessionPrice: 20,
    averageRating: 4.9,
    specialtiesList: [
      "Acne & Blemishes",
      "Rashes & Eczema",
      "Mole & Skin Check",
      "Hair Loss & Scalp Health",
      "Allergies & Skin Sensitivity",
    ],
    languages: ["English", "Yoruba"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },
  {
    email: "seed.derm.musa@ambrosia.health",
    username: "dr_zainab_musa",
    name: "Dr. Zainab Musa",
    jobTitle: "Clinical Dermatologist",
    specialization: "Dermatology",
    practiceLocation: "Cedarcrest Dermatology, Abuja",
    aboutUser: "5 yrs experience in allergic skin conditions and evidence-based skincare.",
    offerDescription: "Skin sensitivity reviews, rash management, and personalized skincare routines.",
    sessionPrice: 48,
    groupSessionPrice: 18,
    averageRating: 4.8,
    specialtiesList: [
      "Acne & Blemishes",
      "Rashes & Eczema",
      "Allergies & Skin Sensitivity",
    ],
    languages: ["English", "Hausa"],
    consultationModes: ["ONLINE"],
  },

  // 6. Mental Health
  {
    email: "seed.mental.okafor@ambrosia.health",
    username: "dr_ifeoma_okafor",
    name: "Dr. Ifeoma Okafor",
    jobTitle: "Clinical Psychologist",
    specialization: "Mental Health",
    practiceLocation: "MindCare Wellness Hub, Lagos",
    aboutUser: "9 yrs experience in CBT, anxiety, burnout recovery, and sleep therapy.",
    offerDescription: "Confidential therapy sessions for anxiety, low mood, stress, and insomnia.",
    sessionPrice: 50,
    groupSessionPrice: 15,
    averageRating: 5.0,
    specialtiesList: [
      "Anxiety & Stress Management",
      "Depression & Low Mood",
      "Sleep Disorders & Insomnia",
      "Relationship & Family Support",
      "Therapy & Counseling",
    ],
    languages: ["English", "Igbo"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },
  {
    email: "seed.mental.balogun@ambrosia.health",
    username: "dr_kola_balogun",
    name: "Dr. Kola Balogun",
    jobTitle: "Consultant Psychiatrist",
    specialization: "Mental Health",
    practiceLocation: "Serenity Behavioural Health, Ikoyi",
    aboutUser: "11 yrs experience in psychiatric evaluation, mood disorders, and family counseling.",
    offerDescription: "Evidence-based mental health care, medication review, and counseling.",
    sessionPrice: 70,
    groupSessionPrice: 20,
    averageRating: 4.9,
    specialtiesList: [
      "Anxiety & Stress Management",
      "Depression & Low Mood",
      "Therapy & Counseling",
    ],
    languages: ["English", "Yoruba"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },

  // 7. Food Nutritionist
  {
    email: "seed.nutri.johnson@ambrosia.health",
    username: "coach_tolu_johnson",
    name: "Tolu Johnson, RD",
    jobTitle: "Registered Clinical Dietitian",
    specialization: "Food Nutritionist",
    practiceLocation: "Vitality Nutrition Centre, Lekki",
    aboutUser: "6 yrs experience crafting practical African & global meal plans for metabolic health.",
    offerDescription: "Weight management, diabetes/hypertension diet plans, and gut wellness.",
    sessionPrice: 35,
    groupSessionPrice: 12,
    averageRating: 4.9,
    specialtiesList: [
      "Weight Management",
      "Dietary Plan for Diabetes/Hypertension",
      "Gut Health & Digestive Wellness",
      "Sports & Athletic Nutrition",
      "Custom Meal Planning",
    ],
    languages: ["English", "Yoruba"],
    consultationModes: ["ONLINE"],
  },
  {
    email: "seed.nutri.usman@ambrosia.health",
    username: "halima_usman_rd",
    name: "Halima Usman, RD",
    jobTitle: "Sports & Gut Nutritionist",
    specialization: "Food Nutritionist",
    practiceLocation: "NutriLife Clinic, Abuja",
    aboutUser: "5 yrs experience in digestive health, athletic fueling, and sustainable meal prep.",
    offerDescription: "Custom meal planning, gut healing protocols, and sports nutrition.",
    sessionPrice: 32,
    groupSessionPrice: 10,
    averageRating: 4.8,
    specialtiesList: [
      "Gut Health & Digestive Wellness",
      "Sports & Athletic Nutrition",
      "Custom Meal Planning",
    ],
    languages: ["English", "Hausa"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },

  // 8. Neurology
  {
    email: "seed.neuro.mensah@ambrosia.health",
    username: "dr_kwame_mensah",
    name: "Dr. Kwame Mensah",
    jobTitle: "Consultant Neurologist",
    specialization: "Neurology",
    practiceLocation: "NeuroCare Specialist Hospital, VI",
    aboutUser: "13 yrs experience in migraine management, nerve pain, vertigo, and stroke recovery.",
    offerDescription: "Headache & migraine clinics, nerve pain evaluations, and cognitive assessments.",
    sessionPrice: 85,
    groupSessionPrice: 30,
    averageRating: 4.9,
    specialtiesList: [
      "Migraines & Chronic Headaches",
      "Dizziness & Vertigo",
      "Numbness & Nerve Pain",
      "Memory & Cognitive Health",
      "Movement & Tremor Assessment",
    ],
    languages: ["English"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },
  {
    email: "seed.neuro.sanni@ambrosia.health",
    username: "dr_yusuf_sanni",
    name: "Dr. Yusuf Sanni",
    jobTitle: "Clinical Neurologist",
    specialization: "Neurology",
    practiceLocation: "Health Medical Hub Ikorodu",
    aboutUser: "8 yrs experience diagnosing dizziness, neuropathy, and movement disorders.",
    offerDescription: "Thorough neurological consultations and long-term symptom management.",
    sessionPrice: 70,
    groupSessionPrice: 25,
    averageRating: 4.8,
    specialtiesList: [
      "Migraines & Chronic Headaches",
      "Numbness & Nerve Pain",
      "Movement & Tremor Assessment",
    ],
    languages: ["English", "Yoruba"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },

  // 9. Fitness Coach
  {
    email: "seed.fitness.obi@ambrosia.health",
    username: "coach_chidi_obi",
    name: "Chidi Obi, CPT",
    jobTitle: "Certified Strength & Rehab Coach",
    specialization: "Fitness Coach",
    practiceLocation: "Pulse Performance Lab, Ikoyi",
    aboutUser: "8 yrs experience in post-injury rehab, core stability, and strength conditioning.",
    offerDescription: "Personalized workout plans, posture correction, and cardiovascular conditioning.",
    sessionPrice: 30,
    groupSessionPrice: 10,
    averageRating: 4.9,
    specialtiesList: [
      "Personalized Workout Plan",
      "Post-Injury Rehabilitation",
      "Core & Posture Strengthening",
      "Strength & Conditioning",
      "Cardiovascular Endurance",
    ],
    languages: ["English", "Igbo"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },
  {
    email: "seed.fitness.williams@ambrosia.health",
    username: "coach_amaka_williams",
    name: "Amaka Williams, CPT",
    jobTitle: "Cardio & Mobility Specialist",
    specialization: "Fitness Coach",
    practiceLocation: "FitLife Studio, Lekki",
    aboutUser: "6 yrs experience coaching endurance, mobility, and sustainable fat loss.",
    offerDescription: "1-on-1 live training sessions, custom routines, and accountability check-ins.",
    sessionPrice: 28,
    groupSessionPrice: 10,
    averageRating: 4.8,
    specialtiesList: [
      "Personalized Workout Plan",
      "Core & Posture Strengthening",
      "Cardiovascular Endurance",
    ],
    languages: ["English"],
    consultationModes: ["ONLINE"],
  },

  // 10. Veterinary
  {
    email: "seed.vet.akinola@ambrosia.health",
    username: "dr_bola_akinola_dvm",
    name: "Dr. Bola Akinola, DVM",
    jobTitle: "Small Animal Veterinarian",
    specialization: "Veterinary",
    practiceLocation: "Paws & Claws Vet Clinic, Ikeja",
    aboutUser: "7 yrs experience caring for dogs, cats, and companion animals.",
    offerDescription: "Pet wellness checks, vaccination schedules, skin & coat care, and pet nutrition.",
    sessionPrice: 30,
    groupSessionPrice: 12,
    averageRating: 4.9,
    specialtiesList: [
      "General Pet Wellness Check",
      "Vaccination & Preventive Care",
      "Pet Nutrition & Weight",
      "Behavioral Consultation",
      "Skin & Coat Concerns",
    ],
    languages: ["English", "Yoruba"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },
  {
    email: "seed.vet.eze@ambrosia.health",
    username: "dr_grace_eze_dvm",
    name: "Dr. Grace Eze, DVM",
    jobTitle: "Veterinary Surgeon & Nutritionist",
    specialization: "Veterinary",
    practiceLocation: "Companion Vet Centre, Abuja",
    aboutUser: "5 yrs experience in preventive pet medicine and behavioral consultations.",
    offerDescription: "Prompt tele-vet triage, diet advice, and preventive care guidance.",
    sessionPrice: 28,
    groupSessionPrice: 10,
    averageRating: 4.8,
    specialtiesList: [
      "General Pet Wellness Check",
      "Pet Nutrition & Weight",
      "Behavioral Consultation",
    ],
    languages: ["English", "Igbo"],
    consultationModes: ["ONLINE", "IN_PERSON"],
  },
];

function getFutureDateStr(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return d.toISOString().split("T")[0];
}

export const seedBookingProvidersAndEvents = mutation({
  args: {},
  handler: async (ctx) => {
    const callerId = await getAuthUserId(ctx);
    if (!callerId || !(await isAdmin(ctx, callerId))) {
      throw new Error("Unauthorized: Admin access required");
    }

    const now = Date.now();
    let providersCreated = 0;
    let eventsCreated = 0;
    const providerUserIds: Record<string, any> = {};

    for (const def of SEED_PROVIDERS) {
      // Find existing user by email
      const existingUsers = await ctx.db
        .query("users")
        .filter((q) => q.eq(q.field("email"), def.email))
        .collect();

      let userId = existingUsers[0]?._id;
      if (!userId) {
        userId = await ctx.db.insert("users", {
          email: def.email,
          name: def.name,
        } as any);
      }

      providerUserIds[def.email] = userId;

      // Ensure profile exists
      const existingProfile = await ctx.db
        .query("profiles")
        .withIndex("by_userId", (q) => q.eq("userId", userId!))
        .first();

      if (!existingProfile) {
        await ctx.db.insert("profiles", {
          userId: userId!,
          username: def.username,
          name: def.name,
          bio: def.aboutUser,
          interests: [def.specialization],
          createdAt: now,
        });
      }

      // Ensure bookingSubscriber exists
      const existingSub = await ctx.db
        .query("bookingSubscribers")
        .withIndex("by_user", (q) => q.eq("userId", userId!))
        .first();

      if (!existingSub) {
        await ctx.db.insert("bookingSubscribers", {
          userId: userId!,
          jobTitle: def.jobTitle,
          specialization: def.specialization,
          categories: [def.specialization],
          sessionPrice: def.sessionPrice,
          oneOnOnePrice: def.sessionPrice,
          groupSessionPrice: def.groupSessionPrice,
          sessionCurrency: "USD",
          aboutUser: def.aboutUser,
          offerDescription: def.offerDescription,
          openHours: DEFAULT_OPEN_HOURS,
          isActive: true,
          approvalStatus: "APPROVED",
          approvedBy: callerId,
          approvedAt: now,
          consultationModes: def.consultationModes,
          practiceLocation: def.practiceLocation,
          languages: def.languages,
          specialtiesList: def.specialtiesList,
          averageRating: def.averageRating,
          createdAt: now,
          updatedAt: now,
        });
        providersCreated++;
      }

      // Ensure bookingSettings exists
      const existingSettings = await ctx.db
        .query("bookingSettings")
        .withIndex("by_user", (q) => q.eq("userId", userId!))
        .first();

      if (!existingSettings) {
        await ctx.db.insert("bookingSettings", {
          userId: userId!,
          confirmationType: "AUTOMATIC",
          bufferTime: 15,
          maxAdvanceBooking: 30,
          cancellationPolicy: "24h",
          createdAt: now,
        });
      }
    }

    // Seed public group events
    const seedEvents = [
      {
        providerEmail: "seed.cardio.durotimi@ambrosia.health",
        title: "Heart Health & Blood Pressure Q&A",
        description: "Interactive session on preventing hypertension, managing chest pain warning signs, and heart-healthy habits.",
        daysAhead: 2,
        sessionTime: "18:00",
        duration: 45,
        maxParticipants: 40,
        pricePerPerson: 0,
        eventType: "LIVE_STREAM",
        tags: ["Cardiology", "Blood Pressure"],
      },
      {
        providerEmail: "seed.gp.adekunle@ambrosia.health",
        title: "Annual Wellness & Preventive Check-up Clinic",
        description: "Learn which routine screenings matter most at every age and get your general health questions answered.",
        daysAhead: 3,
        sessionTime: "17:00",
        duration: 60,
        maxParticipants: 50,
        pricePerPerson: 5,
        eventType: "LIVE_STREAM",
        tags: ["General Practice", "Wellness"],
      },
      {
        providerEmail: "seed.mental.okafor@ambrosia.health",
        title: "Managing Stress, Anxiety & Better Sleep",
        description: "Guided evening audio room covering CBT tools for calming anxiety and resetting your sleep cycle.",
        daysAhead: 4,
        sessionTime: "19:30",
        duration: 45,
        maxParticipants: 60,
        pricePerPerson: 0,
        eventType: "AUDIO_ONLY",
        tags: ["Mental Health", "Sleep"],
      },
      {
        providerEmail: "seed.obgyn.bello@ambrosia.health",
        title: "Prenatal Care & Maternal Wellness Circle",
        description: "Supportive Q&A for expecting mothers covering nutrition, trimesters, and safe exercise.",
        daysAhead: 5,
        sessionTime: "16:00",
        duration: 60,
        maxParticipants: 35,
        pricePerPerson: 10,
        eventType: "LIVE_STREAM",
        tags: ["Obstetrics & Gynaecology", "Prenatal"],
      },
      {
        providerEmail: "seed.nutri.johnson@ambrosia.health",
        title: "Practical Meal Planning for Gut & Metabolic Health",
        description: "Build balanced everyday meals that support steady blood sugar, weight goals, and digestion.",
        daysAhead: 6,
        sessionTime: "18:30",
        duration: 45,
        maxParticipants: 50,
        pricePerPerson: 8,
        eventType: "AUDIO_ONLY",
        tags: ["Food Nutritionist", "Gut Health"],
      },
      {
        providerEmail: "seed.peds.nwosu@ambrosia.health",
        title: "Childhood Fever, Immunity & Vaccination Guide",
        description: "Essential guidance for parents on recognizing fever red flags and keeping immunizations on track.",
        daysAhead: 7,
        sessionTime: "15:00",
        duration: 45,
        maxParticipants: 45,
        pricePerPerson: 0,
        eventType: "LIVE_STREAM",
        tags: ["Pediatrics", "Vaccination"],
      },
    ];

    const existingEvents = await ctx.db.query("events").collect();
    for (const ev of seedEvents) {
      const alreadyExists = existingEvents.some(
        (e) => e.title.toLowerCase() === ev.title.toLowerCase()
      );
      if (alreadyExists) continue;

      const providerId = providerUserIds[ev.providerEmail];
      if (!providerId) continue;

      await ctx.db.insert("events", {
        providerId,
        title: ev.title,
        description: ev.description,
        sessionDate: getFutureDateStr(ev.daysAhead),
        sessionTime: ev.sessionTime,
        duration: ev.duration,
        maxParticipants: ev.maxParticipants,
        currentParticipants: 0,
        pricePerPerson: ev.pricePerPerson,
        priceCurrency: "USD",
        status: "ACTIVE",
        tags: ev.tags,
        categories: ev.tags,
        isPublic: true,
        eventType: ev.eventType,
        createdAt: now,
      });
      eventsCreated++;
    }

    return {
      message: `Seeded ${providersCreated} providers and ${eventsCreated} public events.`,
      providersCreated,
      eventsCreated,
    };
  },
});
