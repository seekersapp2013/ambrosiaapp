<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->

# Ambrosia Agent Instructions & Steering Guidelines

When starting any task or chat in this project, **ALWAYS read and obey the steering documents first**:
1. Single source of truth for UI, branding, styling, tokens, and components:
   **`.kiro/steering/brand-design-guide.md`**
2. Reference screen index and mappings:
   **`.kiro/steering/screen-reference-index.md`**

---

## Core Brand & Design Rules (Summary)

### 1. Screen Architecture & Background
- All main tab screens (`for-you.tsx`, `learn.tsx`, etc.) use the standard full-screen background:
  ```tsx
  <AppBackground>
    <ImageBackground
      source={require("@/assets/images/bg.png")}
      style={styles.patternBg}
      resizeMode="cover"
    >
      <MobileCard enabled={false} containerStyle={styles.cardContainer} style={styles.card}>
        {/* Transparent headerInner so background pattern seamlessly extends behind TopNav */}
        <View style={styles.headerInner}>
          <TopNav variant="feed" feedLabel="SCREEN_NAME" />
          ...
        </View>
        ...
      </MobileCard>
    </ImageBackground>
  </AppBackground>
  ```

### 2. Header Architecture
- Use `<TopNav variant="feed" feedLabel="..." />`:
  - **Left**: Ambrosia logo + "Welcome \n {firstName}"
  - **Center**: Centered bold electric green (`#00E600`) feed label (e.g. `FOR YOU`, `LEARN`)
  - **Right**: Theme toggle (light/dark), notification bell with unread badge, and user avatar.
- Underneath TopNav:
  - **For You**: `HomeSearchBar` with category filters and search input.
  - **Learn**: Three category tab pills (`All content`, `My Courses`, `Enrolled`).
    - Active tab: `#FFFFFF` fill with `#0B2253` bold text.
    - Inactive tabs: `#559EFD` sky blue fill with `#0B2253` text.

### 3. Signature Content Card (`components/stream/ContentCard.tsx` / `FeedSignatureCard.tsx`)
- Outer card: 16px radius with subtle blue border `1px solid rgba(85, 158, 253, 0.45)`.
- Image: Top cover image (~180-200px) with objectFit cover.
- Badge: Top-left `Article` / `Pulse` badge with gradient `linear-gradient(0deg, #113174 0%, #30D521 88.1%)`, 5.57px radius, and Roboto 7.66px uppercase text.
- Split bottom bar:
  - Left: Deep red block (`#9E000E`) with organic curved transition, category/title in bold white, author avatar + name.
  - Right: Royal blue strip (`#0B3B8F`) with engagement icons (heart, comment, bookmark, share) at ~18-20px, and compact gradient Follow button (`#D60A1D → #7A000A`).
  - Alignment must stay balanced and non-skewed whether following or unfollowed.

### 4. Custom Empty States with Doctor Illustrations
- For empty states in Learn:
  - **All content**: `require("@/assets/images/learnbg2.png")` (Female doctor) + Title: `"No content yet"` + Subtitle: `"Articles and reels assigned to a course will appear here."`
  - **My Courses**: `require("@/assets/images/learnbg1.png")` (Male doctor) + Title: `"No course content yet"` + Subtitle: `"Articles and reels assigned to a course will appear here."`
  - **Enrolled**: `require("@/assets/images/learnbg3.png")` (Both doctors) + Title: `"No enrolled courses yet"` + Subtitle: `"Articles and reels assigned to a course will appear here."`
  - Responsive sizing: `maxWidth: 320, height: 320, resizeMode: "contain"` in a centered flex container.

### 5. Bottom Navigation Bar
- 5 tabs: `FOR YOU`, `LEARN`, `CIRCLE`, `WALLET`, `BOOKING`.
- **Active tab**: `#FFFFFF` (white icon and text) on elevated block `#0E2963`.
- **Inactive tabs**: `#559EFD` (sky blue icons and text).

### 6. AI Dual-Feed Engine & API Keys
- Development (`__DEV__`): Uses `VITE_NOVA_API_KEY`.
- Production (APK release): Uses `NOVA_API_KEY`.
- Both keys configured on Convex dashboard.
- Pass `{ isDev: __DEV__ }` to `api.feedAI.generateFeedRecommendations`.
- If key fails or AI ranking is unavailable, gracefully display the AI offline component with a "Try again" retry button without crashing.
- Dev AI Inspector: Floating yellow bug button (`floatingDevBtn`) at bottom-left in `__DEV__` mode only.

### 7. Auth & Content Submissions
- Sign-In screen: "OR" divider and Google sign-in button are disabled/commented out per requirements.
- Article & Pulse creation: When provider submits, display feedback confirming the content is under review and navigate away to prevent duplicate submissions.
