/**
 * Article Viewer Screen
 * Route: /(tabs)/article-viewer?articleId=<id>
 *
 * Fixes applied:
 *   1. Access check — don't show paywall while hasAccess is still loading
 *      (undefined = loading → show spinner, not paywall).
 *   2. HTML rendering — WebView on native, iframe-in-div on web so rich
 *      formatting (headings, bold, lists, blockquotes, etc.) is preserved.
 *   3. Engagement bar — rendered outside the ScrollView, anchored at the
 *      bottom of the screen above the tab bar.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  ActivityIndicator,
  Platform,
  AppState,
  AppStateStatus,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useMutation } from "convex/react";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { MobileCard } from "@/components/MobileCard";
import { LoadingSpinner } from "@/components/stream/LoadingSpinner";
import { EmptyState } from "@/components/stream/EmptyState";
import { ContentPaywallSheet } from "@/components/ContentPaywallSheet";
import { ArticleEngagementBar } from "@/components/ArticleEngagementBar";
import { CommunityBadge } from "@/components/CommunityBadge";
import { useColors } from "@/hooks/useColors";
import { useTabBarHeight } from "@/utils/useDeviceClass";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";

// ─── WebView import (native only) ────────────────────────────────────────────
let WebView: any = null;
if (Platform.OS !== "web") {
  try {
    WebView = require("react-native-webview").WebView;
  } catch {
    // falls back to plain text
  }
}

// ─── HTML shell for article body ─────────────────────────────────────────────
function buildArticleHtml(contentHtml: string, isDark: boolean): string {
  const bg = isDark ? '#0f0f1e' : '#FFFFFF';
  const textColor = isDark ? '#D1D5DB' : '#374151';
  const headingColor = isDark ? '#fff' : '#111827';
  const h3Color = isDark ? '#E5E7EB' : '#1F2937';
  const h4Color = isDark ? '#D1D5DB' : '#374151';
  const strongColor = isDark ? '#fff' : '#111827';
  const emColor = isDark ? '#E5E7EB' : '#4B5563';
  const blockquoteColor = isDark ? '#9CA3AF' : '#6B7280';
  const blockquoteBg = isDark ? 'rgba(198,34,41,0.06)' : 'rgba(198,34,41,0.04)';
  const preBg = isDark ? 'rgba(255,255,255,0.05)' : '#F3F4F6';
  const preBorder = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
  const preText = isDark ? '#D1D5DB' : '#374151';
  const codeBg = isDark ? 'rgba(255,255,255,0.07)' : '#F3F4F6';
  const codeText = isDark ? '#E5E7EB' : '#1F2937';
  const hrColor = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
  const tableBorder = isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.10)';
  const thBg = isDark ? 'rgba(255,255,255,0.06)' : '#F9FAFB';
  const thColor = isDark ? '#fff' : '#111827';
  const markBg = isDark ? 'rgba(245,158,11,0.30)' : 'rgba(245,158,11,0.20)';
  const markColor = isDark ? '#fff' : '#111827';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{background:${bg};color:${textColor};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;line-height:1.75;padding:0 4px}
  h1{font-size:24px;font-weight:700;color:${headingColor};line-height:1.3;margin:16px 0 8px}
  h2{font-size:20px;font-weight:700;color:${headingColor};line-height:1.35;margin:14px 0 6px}
  h3{font-size:17px;font-weight:600;color:${h3Color};margin:12px 0 5px}
  h4{font-size:15px;font-weight:600;color:${h4Color};margin:10px 0 4px}
  p{margin-bottom:10px}
  b,strong{color:${strongColor};font-weight:700}
  i,em{color:${emColor}}
  u{text-decoration-color:rgba(198,34,41,0.7)}
  s{opacity:0.6}
  a{color:#C62229;text-decoration:underline}
  ul,ol{padding-left:22px;margin:6px 0 10px}
  li{margin-bottom:4px}
  blockquote{border-left:3px solid #C62229;padding:6px 12px;margin:10px 0;background:${blockquoteBg};border-radius:0 6px 6px 0;color:${blockquoteColor};font-style:italic}
  pre{background:${preBg};border:1px solid ${preBorder};border-radius:8px;padding:12px;font-family:monospace;font-size:13px;overflow-x:auto;margin:8px 0;color:${preText}}
  code{background:${codeBg};border-radius:4px;padding:1px 5px;font-family:monospace;font-size:13px;color:${codeText}}
  img{max-width:100%;border-radius:8px;margin:6px 0;display:block}
  hr{border:none;border-top:1px solid ${hrColor};margin:14px 0}
  table{border-collapse:collapse;width:100%;margin:10px 0}
  td,th{border:1px solid ${tableBorder};padding:7px 10px;text-align:left}
  th{background:${thBg};font-weight:600;color:${thColor}}
  sub{font-size:0.75em;vertical-align:sub}
  sup{font-size:0.75em;vertical-align:super}
  mark{background:${markBg};color:${markColor};border-radius:2px;padding:0 2px}
</style>
</head>
<body>
${contentHtml}
<script>
  // Post document height so RN can set WebView height
  function sendHeight(){
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(
      JSON.stringify({type:'height',value:document.body.scrollHeight})
    );
  }
  window.addEventListener('load', sendHeight);
  new MutationObserver(sendHeight).observe(document.body,{childList:true,subtree:true,attributes:true});
<\/script>
</body>
</html>`;
}

// ─── ArticleBodyRenderer ──────────────────────────────────────────────────────
// Renders HTML with proper styling. On web uses a div with dangerouslySetInnerHTML,
// on native uses react-native-webview with auto-height.
interface ArticleBodyRendererProps {
  contentHtml: string;
  isDark: boolean;
}

function ArticleBodyRenderer({ contentHtml, isDark }: ArticleBodyRendererProps) {
  const [webViewHeight, setWebViewHeight] = useState(400);

  if (Platform.OS === "web") {
    return (
      <div
        // biome-ignore lint: HTML is authored content from the DB, same origin
        dangerouslySetInnerHTML={{ __html: injectWebStyles(contentHtml, isDark) }}
      />
    );
  }

  // Native: WebView with auto-height
  if (!WebView) {
    const plain = contentHtml.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    return <Text style={[styles.articleBodyPlain, { color: isDark ? '#D1D5DB' : '#374151' }]}>{plain}</Text>;
  }

  const bgColor = isDark ? 'transparent' : '#FFFFFF';

  return (
    <WebView
      source={{ html: buildArticleHtml(contentHtml, isDark) }}
      style={{ height: webViewHeight, backgroundColor: bgColor }}
      scrollEnabled={false}
      showsVerticalScrollIndicator={false}
      onMessage={(e: any) => {
        try {
          const data = JSON.parse(e.nativeEvent.data);
          if (data.type === "height" && data.value > 0) {
            setWebViewHeight(data.value + 16);
          }
        } catch {}
      }}
      injectedJavaScript={`
        window.ReactNativeWebView.postMessage(
          JSON.stringify({type:'height',value:document.body.scrollHeight})
        );true;
      `}
      originWhitelist={["*"]}
      backgroundColor={bgColor}
    />
  );
}

// Injects inline <style> into the HTML for web rendering inside a div
function injectWebStyles(html: string, isDark: boolean): string {
  const textColor = isDark ? '#D1D5DB' : '#374151';
  const headingColor = isDark ? '#fff' : '#111827';
  const h3Color = isDark ? '#E5E7EB' : '#1F2937';
  const h4Color = isDark ? '#D1D5DB' : '#374151';
  const strongColor = isDark ? '#fff' : '#111827';
  const emColor = isDark ? '#E5E7EB' : '#4B5563';
  const blockquoteColor = isDark ? '#9CA3AF' : '#6B7280';
  const blockquoteBg = isDark ? 'rgba(198,34,41,0.06)' : 'rgba(198,34,41,0.04)';
  const preBg = isDark ? 'rgba(255,255,255,0.05)' : '#F3F4F6';
  const preBorder = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
  const preText = isDark ? '#D1D5DB' : '#374151';
  const codeBg = isDark ? 'rgba(255,255,255,0.07)' : '#F3F4F6';
  const codeText = isDark ? '#E5E7EB' : '#1F2937';
  const hrColor = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
  const tableBorder = isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.10)';
  const thBg = isDark ? 'rgba(255,255,255,0.06)' : '#F9FAFB';
  const thColor = isDark ? '#fff' : '#111827';
  const markBg = isDark ? 'rgba(245,158,11,0.30)' : 'rgba(245,158,11,0.20)';
  const markColor = isDark ? '#fff' : '#111827';

  return `<style>
.ab{color:${textColor};font-size:15px;line-height:1.75;word-break:break-word}
.ab h1{font-size:24px;font-weight:700;color:${headingColor};line-height:1.3;margin:16px 0 8px}
.ab h2{font-size:20px;font-weight:700;color:${headingColor};line-height:1.35;margin:14px 0 6px}
.ab h3{font-size:17px;font-weight:600;color:${h3Color};margin:12px 0 5px}
.ab h4{font-size:15px;font-weight:600;color:${h4Color};margin:10px 0 4px}
.ab p{margin-bottom:10px}
.ab b,.ab strong{color:${strongColor};font-weight:700}
.ab i,.ab em{color:${emColor}}
.ab u{text-decoration-color:rgba(198,34,41,0.7)}
.ab a{color:#C62229;text-decoration:underline}
.ab ul,.ab ol{padding-left:22px;margin:6px 0 10px}
.ab li{margin-bottom:4px}
.ab blockquote{border-left:3px solid #C62229;padding:6px 12px;margin:10px 0;background:${blockquoteBg};border-radius:0 6px 6px 0;color:${blockquoteColor};font-style:italic}
.ab pre{background:${preBg};border:1px solid ${preBorder};border-radius:8px;padding:12px;font-family:monospace;font-size:13px;overflow-x:auto;margin:8px 0;color:${preText}}
.ab code{background:${codeBg};border-radius:4px;padding:1px 5px;font-family:monospace;font-size:13px;color:${codeText}}
.ab img{max-width:100%;border-radius:8px;margin:6px 0;display:block}
.ab hr{border:none;border-top:1px solid ${hrColor};margin:14px 0}
.ab table{border-collapse:collapse;width:100%;margin:10px 0}
.ab td,.ab th{border:1px solid ${tableBorder};padding:7px 10px;text-align:left}
.ab th{background:${thBg};font-weight:600;color:${thColor}}
.ab sub{font-size:0.75em;vertical-align:sub}
.ab sup{font-size:0.75em;vertical-align:super}
.ab mark{background:${markBg};color:${markColor};border-radius:2px;padding:0 2px}
</style><div class="ab">${html}</div>`;
}

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function ArticleViewerScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const { articleId } = useLocalSearchParams<{ articleId: string }>();
  const insets       = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const C = useColors();
  // Enough bottom padding so the engagement bar + tab bar + safe area all clear
  const scrollBottomPad = tabBarHeight + insets.bottom + 32;

  const [paywallOpen, setPaywallOpen]     = useState(false);
  const [accessGranted, setAccessGranted] = useState(false);
  const readRecorded = useRef(false);

  // ── Reading progress & time-spent refs ────────────────────────────────────
  const scrollHeightRef       = useRef(0);
  const scrollYRef            = useRef(0);
  const bodyContainerYRef     = useRef(0);
  const articleBodyYRef       = useRef(0);
  const articleBodyHeightRef  = useRef(0);
  const maxScrollPctRef       = useRef(0);
  const maxParagraphsReadRef  = useRef(0);
  const lastFlushedPctRef     = useRef(0);
  const lastFlushedParaRef    = useRef(0);
  const pendingTimeRef        = useRef(0);
  const appActiveRef          = useRef(AppState.currentState === "active");

  // ── Data ──────────────────────────────────────────────────────────────────
  const article = useQuery(
    api.articles.getArticleById,
    articleId ? { articleId: articleId as Id<"articles"> } : "skip"
  );

  // hasAccessResult:
  //   undefined = still loading (show spinner, NOT paywall)
  //   true      = has access
  //   false     = no access (show paywall for gated articles)
  const hasAccessResult = useQuery(
    api.payments.hasAccess,
    articleId
      ? { contentType: "article", contentId: articleId as Id<"articles"> }
      : "skip"
  );

  const recordRead = useMutation(api.engagement.recordArticleRead);

  // Access is resolved once hasAccessResult is no longer undefined
  const accessResolved = hasAccessResult !== undefined;
  const resolvedAccess = accessGranted || (hasAccessResult === true);
  const isGated        = article?.isGated ?? false;

  // canViewBody is only true when:
  //   - article is not gated, OR
  //   - access check has resolved AND user has access
  const canViewBody = !isGated || (accessResolved && resolvedAccess);
  const totalParagraphs = countArticleParagraphs(article?.contentHtml);

  // Reset per-article tracking state when articleId changes
  useEffect(() => {
    readRecorded.current = false;
    scrollYRef.current = 0;
    maxScrollPctRef.current = 0;
    maxParagraphsReadRef.current = 0;
    lastFlushedPctRef.current = 0;
    lastFlushedParaRef.current = 0;
    pendingTimeRef.current = 0;
  }, [articleId]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      appActiveRef.current = nextState === "active";
    });
    return () => sub.remove();
  }, []);

  const updateScrollProgress = useCallback(() => {
    if (!canViewBody || !article?.contentHtml) return;
    const viewportH = scrollHeightRef.current;
    const bodyH = articleBodyHeightRef.current;
    if (viewportH <= 0 || bodyH <= 0) return;

    const bodyTopY = bodyContainerYRef.current + articleBodyYRef.current;
    const viewportBottom = scrollYRef.current + viewportH;
    const readIntoBody = Math.max(0, viewportBottom - bodyTopY);
    const fraction = Math.max(0, Math.min(1, readIntoBody / bodyH));
    const pct = Math.round(fraction * 100);
    const paras =
      totalParagraphs > 0
        ? Math.min(totalParagraphs, Math.max(1, Math.round(fraction * totalParagraphs)))
        : 0;

    if (pct > maxScrollPctRef.current) {
      maxScrollPctRef.current = pct;
    }
    if (paras > maxParagraphsReadRef.current) {
      maxParagraphsReadRef.current = paras;
    }
  }, [canViewBody, article?.contentHtml, totalParagraphs]);

  const flushReadProgress = useCallback(
    (force = false) => {
      if (!articleId || !canViewBody) return;
      const timeDelta = Math.floor(pendingTimeRef.current);
      const pctDiff = maxScrollPctRef.current - lastFlushedPctRef.current;
      const paraDiff = maxParagraphsReadRef.current - lastFlushedParaRef.current;
      const hasProgress = pctDiff >= (force ? 1 : 10) || paraDiff >= 1;

      if (timeDelta <= 0 && !hasProgress) return;

      pendingTimeRef.current -= timeDelta;
      lastFlushedPctRef.current = maxScrollPctRef.current;
      lastFlushedParaRef.current = maxParagraphsReadRef.current;

      recordRead({
        articleId: articleId as Id<"articles">,
        paragraphsRead: maxParagraphsReadRef.current > 0 ? maxParagraphsReadRef.current : undefined,
        totalParagraphs: totalParagraphs > 0 ? totalParagraphs : undefined,
        scrollPercentage: maxScrollPctRef.current > 0 ? maxScrollPctRef.current : undefined,
        timeSpentDeltaSeconds: timeDelta > 0 ? timeDelta : undefined,
      }).catch(() => {});
    },
    [articleId, canViewBody, totalParagraphs, recordRead]
  );

  // ── Record initial read & periodic progress flush ─────────────────────────
  useEffect(() => {
    if (!canViewBody || !articleId) return;

    if (!readRecorded.current) {
      readRecorded.current = true;
      updateScrollProgress();
      recordRead({
        articleId: articleId as Id<"articles">,
        paragraphsRead: maxParagraphsReadRef.current > 0 ? maxParagraphsReadRef.current : undefined,
        totalParagraphs: totalParagraphs > 0 ? totalParagraphs : undefined,
        scrollPercentage: maxScrollPctRef.current > 0 ? maxScrollPctRef.current : undefined,
      }).catch(() => {});
    }

    let ticks = 0;
    const interval = setInterval(() => {
      if (!appActiveRef.current) return;
      pendingTimeRef.current += 1;
      ticks += 1;
      if (ticks >= 10) {
        ticks = 0;
        flushReadProgress(false);
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      flushReadProgress(true);
    };
  }, [canViewBody, articleId, totalParagraphs, recordRead, updateScrollProgress, flushReadProgress]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollYRef.current = e.nativeEvent.contentOffset.y;
      scrollHeightRef.current = e.nativeEvent.layoutMeasurement.height;
      updateScrollProgress();
    },
    [updateScrollProgress]
  );

  // ── Guards ────────────────────────────────────────────────────────────────
  if (!articleId) {
    return (
      <AppBackground>
        <EmptyState icon="alert-circle-outline" title="No article specified" />
      </AppBackground>
    );
  }

  if (article === undefined) {
    return (
      <AppBackground>
        <LoadingSpinner label="Loading article…" />
      </AppBackground>
    );
  }

  if (article === null) {
    return (
      <AppBackground>
        <View style={styles.centeredWrap}>
          <EmptyState
            icon="document-outline"
            title="Article not found"
            subtitle="This article may have been removed or is not yet published."
            ctaLabel="Go Back"
            onCta={() => history.goBack(router)}
          />
        </View>
      </AppBackground>
    );
  }

  // ── Derived values ────────────────────────────────────────────────────────
  const authorName =
    (article as any).author?.name ??
    (article as any).author?.username ??
    "Unknown";
  const timeAgo   = formatTimeAgo(article.createdAt);
  const priceAmount = (article as any).priceAmount ?? 0;
  const priceToken  = (article as any).priceToken  ?? "USD";

  // Paywall is shown when: article is gated AND access is resolved AND no access
  const showPaywall = isGated && accessResolved && !resolvedAccess;
  // Show a spinner over the body area while the access check is still loading
  const showAccessSpinner = isGated && !accessResolved;

  return (
    <AppBackground>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPad }]}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={200}
        onLayout={(e) => {
          scrollHeightRef.current = e.nativeEvent.layout.height;
          updateScrollProgress();
        }}
      >
        <MobileCard>
          <TopNav showBackButton={false} feedLabel="ARTICLE" />
          {/* ── Nav bar ────────────────────────────────────────── */}
          <View style={[styles.navBar, { borderBottomColor: "rgba(85, 158, 253, 0.35)", backgroundColor: "transparent" }]}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => history.goBack(router)}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={[styles.navTitle, { color: "#FFFFFF" }]} numberOfLines={1}>Article</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* ── Cover image ────────────────────────────────────── */}
          {(() => {
            // Prefer resolved URL (same pattern as ArticleCard / feed.ts)
            const imageUri = (article as any).coverImageUrl || article.coverImage;
            return imageUri ? (
              <Image
                source={{ uri: imageUri }}
                style={styles.cover}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.coverPlaceholder, { backgroundColor: C.bgElevated }]}>
                <Ionicons name="newspaper-outline" size={40} color={C.isDark ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.15)"} />
              </View>
            );
          })()}

          <View
            style={styles.body}
            onLayout={(e) => {
              bodyContainerYRef.current = e.nativeEvent.layout.y;
              updateScrollProgress();
            }}
          >
            {/* ── Gated badge ──────────────────────────────────── */}
            {isGated && (
              <View style={[styles.gatedBadge, { backgroundColor: C.amberSurface, borderColor: C.amberBorder }]}>
                <Ionicons
                  name={resolvedAccess ? "lock-open" : "lock-closed"}
                  size={11}
                  color={C.statusWarning}
                />
                <Text style={[styles.gatedText, { color: C.statusWarning }]}>
                  {resolvedAccess ? "Unlocked" : "Premium"}
                </Text>
              </View>
            )}

            {/* ── Title ────────────────────────────────────────── */}
            <Text style={[styles.title, { color: C.textPrimary }]}>{article.title}</Text>

            {/* ── Subtitle ─────────────────────────────────────── */}
            {article.subtitle ? (
              <Text style={[styles.subtitle, { color: C.textMuted }]}>{article.subtitle}</Text>
            ) : null}

            {/* ── Author + meta ─────────────────────────────────── */}
            <View style={styles.metaRow}>
              <View style={styles.authorAvatar}>
                {(article as any).author?.avatar ? (
                  <Image
                    source={{ uri: (article as any).author.avatar }}
                    style={styles.avatarImg}
                  />
                ) : (
                  <Ionicons name="person-circle-outline" size={18} color={C.textMuted} />
                )}
              </View>
              <Text style={[styles.authorName, { color: C.textSecondary }]}>{authorName}</Text>
              <Text style={[styles.metaDot, { color: C.textMuted }]}>·</Text>
              <Text style={[styles.timestamp, { color: C.textMuted }]}>{timeAgo}</Text>
              {article.readTimeMin ? (
                <>
                  <Text style={[styles.metaDot, { color: C.textMuted }]}>·</Text>
                  <Text style={[styles.readTime, { color: C.textMuted }]}>{article.readTimeMin} min read</Text>
                </>
              ) : null}
            </View>

            {/* ── Community badge (for circle content) ──────────── */}
            {(article as any).circleInfo && (
              <CommunityBadge circleInfo={(article as any).circleInfo} variant="banner" />
            )}

            {/* ── Tags ─────────────────────────────────────────── */}
            {article.tags && article.tags.length > 0 && (
              <View style={styles.tagsRow}>
                {article.tags.map((tag) => (
                  <View key={tag} style={[styles.tag, { backgroundColor: C.bgElevated }]}>
                    <Text style={[styles.tagText, { color: C.textMuted }]}>#{tag}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={[styles.divider, { backgroundColor: C.borderSubtle }]} />

            {/* ── Access spinner ────────────────────────────────── */}
            {showAccessSpinner && (
              <View style={styles.accessSpinnerWrap}>
                <ActivityIndicator color={C.actionPrimary} />
                <Text style={[styles.accessSpinnerText, { color: C.textMuted }]}>Checking access…</Text>
              </View>
            )}

            {/* ── Full article body ─────────────────────────────── */}
            {canViewBody && article.contentHtml ? (
              <View
                onLayout={(e) => {
                  articleBodyYRef.current = e.nativeEvent.layout.y;
                  articleBodyHeightRef.current = e.nativeEvent.layout.height;
                  updateScrollProgress();
                }}
              >
                <ArticleBodyRenderer contentHtml={article.contentHtml} isDark={C.isDark} />
              </View>
            ) : canViewBody && !article.contentHtml ? (
              <View style={styles.emptyBodyWrap}>
                <Ionicons name="document-text-outline" size={32} color={C.textMuted} />
                <Text style={[styles.emptyBodyText, { color: C.textMuted }]}>No content available.</Text>
              </View>
            ) : null}

            {/* ── Paywall ───────────────────────────────────────── */}
            {showPaywall && (
              <View style={styles.paywallWrap}>
                {article.contentHtml ? (
                  <Text style={[styles.previewText, { color: C.textSecondary }]} numberOfLines={4}>
                    {article.contentHtml
                      .replace(/<[^>]*>/g, " ")
                      .replace(/\s+/g, " ")
                      .trim()
                      .slice(0, 220)}…
                  </Text>
                ) : null}
                <View style={[styles.paywallOverlay, { backgroundColor: C.bgBase }]} pointerEvents="none" />
                <View style={[styles.unlockCard, { backgroundColor: C.bgElevated, borderColor: C.amberBorder }]}>
                  <View style={[styles.unlockIconWrap, { backgroundColor: C.amberSurface }]}>
                    <Ionicons name="lock-closed" size={28} color={C.statusWarning} />
                  </View>
                  <Text style={[styles.unlockTitle, { color: C.textPrimary }]}>Premium Article</Text>
                  <Text style={[styles.unlockSubtitle, { color: C.textMuted }]}>
                    Unlock full access for{" "}
                    <Text style={[styles.unlockPrice, { color: C.statusWarning }]}>
                      {priceToken} {(priceAmount as number).toFixed(2)}
                    </Text>
                  </Text>
                  <TouchableOpacity
                    style={[styles.unlockBtn, { backgroundColor: C.actionPrimary }]}
                    onPress={() => setPaywallOpen(true)}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={`Unlock article for ${priceToken} ${priceAmount}`}
                  >
                    <Ionicons name="lock-open-outline" size={18} color="#fff" />
                    <Text style={styles.unlockBtnText}>Unlock Article</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* ── Engagement bar — inside MobileCard, below body ──── */}
          <ArticleEngagementBar
            articleId={articleId as Id<"articles">}
            title={article.title}
            authorUsername={(article as any).author?.username}
            authorId={(article as any).author?.id ?? (article as any).authorId}
            isGated={isGated}
            hasAccess={resolvedAccess}
          />
        </MobileCard>
      </ScrollView>

      {/* ── Paywall sheet ───────────────────────────────────────────── */}
      <ContentPaywallSheet
        visible={paywallOpen}
        contentType="article"
        contentId={articleId}
        price={priceAmount}
        currency={priceToken}
        title={article.title ?? ""}
        creatorName={authorName}
        onClose={() => setPaywallOpen(false)}
        onSuccess={(_paymentId) => {
          setAccessGranted(true);
          setPaywallOpen(false);
        }}
      />
    </AppBackground>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function countArticleParagraphs(html?: string | null): number {
  if (!html) return 0;
  const trimmed = html.trim();
  if (!trimmed) return 0;

  // Count non-empty block elements (paragraphs, headings, list items, blockquotes)
  const blockMatches = trimmed.match(/<(p|h[1-6]|li|blockquote|pre)\b[^>]*>[\s\S]*?<\/\1>/gi);
  if (blockMatches && blockMatches.length > 0) {
    const nonEmpty = blockMatches.filter(
      (block) => block.replace(/<[^>]*>/g, "").replace(/&nbsp;/gi, " ").trim().length > 0
    );
    if (nonEmpty.length > 0) return nonEmpty.length;
  }

  // Fallback for plain text or <br>-separated content
  const plainChunks = trimmed
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .split(/\n{1,}/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Math.max(1, plainChunks.length);
}

function formatTimeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

// ─── Styles ───────────────────────────────────────────────────────────────────
// NOTE: Color-dependent styles are applied inline via `C` (useColors hook).
// This stylesheet contains geometry only + a few cross-theme constant colors.
const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: {},
  centeredWrap: { flex: 1, alignItems: "center", justifyContent: "center" },

  navBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  navTitle: {
    fontSize: 16,
    fontWeight: "600",
  },

  cover: {
    width: "100%",
    aspectRatio: 16 / 9,
  },
  coverPlaceholder: {
    width: "100%",
    aspectRatio: 16 / 9,
    alignItems: "center",
    justifyContent: "center",
  },

  body: {
    padding: 20,
    gap: 12,
  },

  gatedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  gatedText: {
    fontSize: 11,
    fontWeight: "700",
  },

  title: {
    fontSize: 24,
    fontWeight: "700",
    lineHeight: 32,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },

  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  authorAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImg: { width: 22, height: 22, borderRadius: 11 },
  authorName: { fontSize: 13, fontWeight: "600" },
  metaDot: { fontSize: 13 },
  timestamp: { fontSize: 12 },
  readTime: { fontSize: 12 },

  tagsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: { fontSize: 11 },

  divider: {
    height: 1,
    marginVertical: 4,
  },

  // Access check spinner
  accessSpinnerWrap: {
    alignItems: "center",
    paddingVertical: 32,
    gap: 10,
  },
  accessSpinnerText: {
    fontSize: 13,
  },

  // Plain text fallback (when WebView not available)
  articleBodyPlain: {
    fontSize: 15,
    lineHeight: 26,
  },

  emptyBodyWrap: {
    alignItems: "center",
    paddingVertical: 32,
    gap: 10,
  },
  emptyBodyText: {
    fontSize: 14,
  },

  // Paywall
  paywallWrap: {
    position: "relative",
    overflow: "hidden",
    borderRadius: 12,
  },
  previewText: {
    fontSize: 15,
    lineHeight: 26,
  },
  paywallOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    marginTop: "30%",
    opacity: 0.92,
  },
  unlockCard: {
    marginTop: 16,
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    gap: 8,
  },
  unlockIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  unlockTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  unlockSubtitle: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  unlockPrice: {
    fontWeight: "700",
  },
  unlockBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
    height: 48,
    borderRadius: 999,
    paddingHorizontal: 24,
  },
  unlockBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#fff",
  },
});
