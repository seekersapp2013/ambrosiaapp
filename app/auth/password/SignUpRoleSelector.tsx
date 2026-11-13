import React from 'react';
import {
  View,
  Text,
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { fontFamily } from '@/tokens/typography';
import { spacing } from '@/tokens/spacing';

const LOGIN_BG = require('@/assets/images/loginbg1.png');
const RED_LOGO = require('@/assets/images/logo.png');
const LOGO_ASPECT = 0.62;
const USER_CARD = require('@/assets/images/user.png');
const PROVIDER_CARD = require('@/assets/images/provider.png');

interface SignUpRoleSelectorProps {
  onSelectRole: (role: 'user' | 'provider') => void;
  onBackToSignIn?: () => void;
}

export function SignUpRoleSelector({ onSelectRole, onBackToSignIn }: SignUpRoleSelectorProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // Logo responsive width matching KYC forms
  const logoWidth = Math.min(Math.max(width * 0.42, 140), 180);
  // Card width = screen width minus horizontal padding (clamped for large screens).
  const cardWidth = Math.min(width - spacing.space4 * 2, 468);
  // The source card art is a wide banner — keep its aspect ratio responsive.
  const cardAspectRatio = 2.6;

  return (
    <View style={styles.root}>
      <ImageBackground source={LOGIN_BG} style={styles.root} resizeMode="cover">
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: insets.top + spacing.space2, paddingBottom: insets.bottom + spacing.space10 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Doctors hero area with red logo on lower-left */}
          <View style={styles.heroArea}>
            <Image
              source={RED_LOGO}
              style={{ width: logoWidth, height: logoWidth * LOGO_ASPECT }}
              resizeMode="contain"
              accessibilityLabel="Ambrosia"
            />
          </View>

          <View style={styles.headerArea}>
            <Text style={styles.title} allowFontScaling={false}>
              Choose an account type
            </Text>
            <Text style={styles.subtitle} allowFontScaling={false}>
              Select how you would like to use Ambrosia. You can always update your account status later.
            </Text>
          </View>

          {/* User card */}
          <Pressable
            onPress={() => onSelectRole('user')}
            accessibilityRole="button"
            accessibilityLabel="Sign up as a user"
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
          >
            <Image
              source={USER_CARD}
              style={{ width: cardWidth, aspectRatio: cardAspectRatio }}
              resizeMode="contain"
            />
          </Pressable>

          {/* Provider card */}
          <Pressable
            onPress={() => onSelectRole('provider')}
            accessibilityRole="button"
            accessibilityLabel="Sign up as a provider"
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
          >
            <Image
              source={PROVIDER_CARD}
              style={{ width: cardWidth, aspectRatio: cardAspectRatio }}
              resizeMode="contain"
            />
          </Pressable>

          {onBackToSignIn && (
            <Pressable
              style={styles.backBtn}
              onPress={onBackToSignIn}
              accessibilityRole="button"
              accessibilityLabel="Back to Sign in"
              hitSlop={10}
            >
              <Ionicons name="arrow-back" size={18} color="#D00C0C" />
              <Text style={styles.backBtnText} allowFontScaling={false}>
                Back to Sign in
              </Text>
            </Pressable>
          )}
        </ScrollView>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#001233',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.space4,
  },
  heroArea: {
    alignItems: 'flex-start',
    marginTop: 12,
    marginBottom: 20,
  },
  headerArea: {
    marginBottom: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#D00C0C',
    fontFamily: fontFamily.bold,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
    fontFamily: fontFamily.regular,
    color: '#FFFFFF',
  },
  card: {
    marginBottom: spacing.space4,
    alignItems: 'center',
  },
  cardPressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.9,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space2,
    marginTop: spacing.space4,
    paddingVertical: spacing.space3,
  },
  backBtnText: {
    fontSize: 15,
    fontFamily: fontFamily.medium,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
