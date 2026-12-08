import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';

interface GuideStep {
  step: string;
  title: string;
  description: string;
  icon: AppIconName;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const PICKUP_GUIDE_STEPS: GuideStep[] = [
  {
    step: '1',
    title: 'Browse Open Canteens',
    description:
      'Pick your selected campus and open any active canteen to explore dishes and prices.',
    icon: 'search',
  },
  {
    step: '2',
    title: 'Add to Single-Canteen Cart',
    description:
      'Add items from one canteen at a time. Closed canteens cannot be ordered from.',
    icon: 'bag',
  },
  {
    step: '3',
    title: 'Choose Pickup Payment',
    description:
      'Review your total and select your preferred pickup payment option at checkout.',
    icon: 'wallet',
  },
  {
    step: '4',
    title: 'Get Your Pickup Token',
    description:
      'Receive a digital pickup token immediately after placing your sample order.',
    icon: 'ticket',
  },
  {
    step: '5',
    title: 'Track Live Status',
    description:
      'Follow your order from Placed through Accepted, Preparing, Ready for Pickup, and Completed.',
    icon: 'clock',
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'cancel-rules',
    question: 'When can I cancel an order in-app?',
    answer:
      'You can cancel an order in-app only while its status is Placed or Accepted. Once the canteen moves the order to Preparing (or Ready for Pickup / Completed), in-app cancellation is locked.',
  },
  {
    id: 'rejected-status',
    question: 'Why does an order show as Rejected?',
    answer:
      'Rejected happens only before acceptance — for example, if a dish runs out or the canteen counter cannot fulfill the request prior to accepting it.',
  },
  {
    id: 'closed-canteens',
    question: 'Why can’t I order from a closed canteen?',
    answer:
      'Closed canteens do not accept new items or checkout orders. You can still view menus, and ordering resumes once the canteen is marked open.',
  },
  {
    id: 'prototype-memory',
    question: 'Are my cart and orders saved across app restarts?',
    answer:
      'In this S3 prototype, your cart and sample orders live in local session memory only. Persistent accounts, live canteen updates, and real payments connect in milestone S5.',
  },
];

export default function HelpSupportScreen() {
  const insets = useSafeAreaInsets();
  const [expandedId, setExpandedId] = useState<string | null>('cancel-rules');

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/profile' as Href);
    }
  };

  const toggleFaq = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
        <View style={styles.decorCircle} pointerEvents="none" />

        <View style={styles.headerTopRow}>
          <Pressable
            onPress={handleBack}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back">
            <AppIcon name="back" size={20} color="#FAF9F4" />
          </Pressable>

          <View style={styles.headerBadge}>
            <Text style={styles.headerBadgeText}>Prototype Guide</Text>
          </View>
        </View>

        <Text style={styles.headerTitle}>Help & Support</Text>
        <Text style={styles.headerSubtitle}>
          How campus pickup ordering, cancellation rules, and prototype mode work
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 28, 36) },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          {/* Quick Guide */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Quick Guide: Campus Pickup Flow</Text>
            <Text style={styles.sectionSub}>
              Browse → Add to Cart → Choose Pickup Payment → Get Pickup Token → Track Status
            </Text>
          </View>

          <View style={styles.card}>
            {PICKUP_GUIDE_STEPS.map((item, idx) => (
              <View
                key={item.step}
                style={[
                  styles.stepRow,
                  idx < PICKUP_GUIDE_STEPS.length - 1 && styles.rowDivider,
                ]}>
                <View style={styles.stepIconBox}>
                  <AppIcon
                    name={item.icon}
                    size={18}
                    color={ColorTokens.brand.primary}
                  />
                </View>
                <View style={styles.stepTextWrap}>
                  <Text style={styles.stepTitle}>
                    {item.step}. {item.title}
                  </Text>
                  <Text style={styles.stepDesc}>{item.description}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* Order Cancellation & Status FAQ */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Order Cancellation & Status FAQ</Text>
            <Text style={styles.sectionSub}>
              Tap any question to view QuickBite’s canonical order rules
            </Text>
          </View>

          <View style={styles.faqList}>
            {FAQ_ITEMS.map((faq) => {
              const isOpen = expandedId === faq.id;
              return (
                <Pressable
                  key={faq.id}
                  onPress={() => toggleFaq(faq.id)}
                  style={({ pressed }) => [
                    styles.faqCard,
                    isOpen && styles.faqCardOpen,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  accessibilityLabel={faq.question}>
                  <View style={styles.faqHeader}>
                    <Text style={styles.faqQuestion}>{faq.question}</Text>
                    <AppIcon
                      name={isOpen ? 'chevronDown' : 'chevronRight'}
                      size={18}
                      color={ColorTokens.brand.primary}
                    />
                  </View>
                  {isOpen ? (
                    <Text style={styles.faqAnswer}>{faq.answer}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {/* Support Contact Placeholder */}
          <View style={styles.contactCard}>
            <View style={styles.contactIconBox}>
              <AppIcon
                name="shield"
                size={18}
                color={ColorTokens.brand.primary}
              />
            </View>
            <View style={styles.contactTextWrap}>
              <Text style={styles.contactTitle}>
                Support Contact (Coming in S5)
              </Text>
              <Text style={styles.contactDesc}>
                Live campus helpdesk email and phone support channels are not yet
                active in this prototype. Verified campus support details will be
                published prior to pilot launch in milestone S5.
              </Text>
            </View>
          </View>

          {/* Draft Legal Links */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Draft Legal Documents</Text>
          </View>

          <View style={styles.card}>
            <Pressable
              onPress={() => router.push('/legal/terms' as Href)}
              style={({ pressed }) => [
                styles.linkRow,
                styles.rowDivider,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Terms of Service (Draft)">
              <View style={styles.linkIconBox}>
                <AppIcon
                  name="receipt"
                  size={18}
                  color={ColorTokens.brand.primary}
                />
              </View>
              <View style={styles.linkTextWrap}>
                <Text style={styles.linkTitle}>Terms of Service (Draft)</Text>
                <Text style={styles.linkSub}>
                  Pilot scope, single-canteen cart, cancellation & sample pricing notice
                </Text>
              </View>
              <AppIcon
                name="chevronRight"
                size={18}
                color={ColorTokens.text.secondary}
              />
            </Pressable>

            <Pressable
              onPress={() => router.push('/legal/privacy' as Href)}
              style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Privacy Policy (Draft)">
              <View style={styles.linkIconBox}>
                <AppIcon
                  name="shield"
                  size={18}
                  color={ColorTokens.brand.primary}
                />
              </View>
              <View style={styles.linkTextWrap}>
                <Text style={styles.linkTitle}>Privacy Policy (Draft)</Text>
                <Text style={styles.linkSub}>
                  Current prototype data status and planned S5 data usage
                </Text>
              </View>
              <AppIcon
                name="chevronRight"
                size={18}
                color={ColorTokens.text.secondary}
              />
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ColorTokens.brand.background,
  },
  header: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    overflow: 'hidden',
    position: 'relative',
  },
  decorCircle: {
    position: 'absolute',
    right: -36,
    top: -24,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 232, 230, 0.12)',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadge: {
    backgroundColor: 'rgba(166, 30, 30, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 232, 230, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  headerBadgeText: {
    color: '#FAF9F4',
    fontSize: 11,
    fontWeight: '700',
  },
  headerTitle: {
    color: '#FAF9F4',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    color: 'rgba(250, 249, 244, 0.92)',
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    marginTop: 4,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 14,
  },
  sectionHeader: {
    gap: 2,
    marginTop: 4,
  },
  sectionTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16.5,
    fontWeight: '800',
  },
  sectionSub: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  card: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    overflow: 'hidden',
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ColorTokens.surface.divider,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
  },
  stepIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTextWrap: {
    flex: 1,
    gap: 2,
  },
  stepTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  stepDesc: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  faqList: {
    gap: 10,
  },
  faqCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 14,
    gap: 8,
  },
  faqCardOpen: {
    borderColor: ColorTokens.brand.primary,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  faqQuestion: {
    flex: 1,
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 20,
  },
  faqAnswer: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
    lineHeight: 19,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accentBorder,
    padding: 15,
    marginTop: 2,
  },
  contactIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: ColorTokens.surface.cardLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactTextWrap: {
    flex: 1,
    gap: 3,
  },
  contactTitle: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 14,
    fontWeight: '800',
  },
  contactDesc: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 12.5,
    lineHeight: 18.5,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  linkIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkTextWrap: {
    flex: 1,
    gap: 2,
  },
  linkTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  linkSub: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 17,
  },
  pressed: {
    opacity: 0.84,
  },
});
