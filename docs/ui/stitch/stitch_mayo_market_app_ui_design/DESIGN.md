---
name: Kinetic Urbanism
colors:
  surface: '#fbf9fb'
  surface-dim: '#dbd9dc'
  surface-bright: '#fbf9fb'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f5f3f6'
  surface-container: '#efedf0'
  surface-container-high: '#e9e7ea'
  surface-container-highest: '#e4e2e5'
  on-surface: '#1b1b1e'
  on-surface-variant: '#44474d'
  inverse-surface: '#303033'
  inverse-on-surface: '#f2f0f3'
  outline: '#75777e'
  outline-variant: '#c5c6ce'
  surface-tint: '#4d5f7e'
  primary: '#000d23'
  on-primary: '#ffffff'
  primary-container: '#10233f'
  on-primary-container: '#798bac'
  inverse-primary: '#b5c7eb'
  secondary: '#9c4500'
  on-secondary: '#ffffff'
  secondary-container: '#ff7a1b'
  on-secondary-container: '#5e2700'
  tertiary: '#001009'
  on-tertiary: '#ffffff'
  tertiary-container: '#00291b'
  on-tertiary-container: '#009d73'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d6e3ff'
  primary-fixed-dim: '#b5c7eb'
  on-primary-fixed: '#071b37'
  on-primary-fixed-variant: '#364765'
  secondary-fixed: '#ffdbca'
  secondary-fixed-dim: '#ffb68e'
  on-secondary-fixed: '#331200'
  on-secondary-fixed-variant: '#773300'
  tertiary-fixed: '#77fac7'
  tertiary-fixed-dim: '#58ddac'
  on-tertiary-fixed: '#002115'
  on-tertiary-fixed-variant: '#00513a'
  background: '#fbf9fb'
  on-background: '#1b1b1e'
  surface-variant: '#e4e2e5'
typography:
  display-ar:
    fontFamily: Cairo
    fontSize: 32px
    fontWeight: '800'
    lineHeight: 44px
  headline-lg:
    fontFamily: Cairo
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  headline-md:
    fontFamily: Cairo
    fontSize: 20px
    fontWeight: '700'
    lineHeight: 28px
  body-lg:
    fontFamily: Cairo
    fontSize: 18px
    fontWeight: '500'
    lineHeight: 28px
  body-md:
    fontFamily: Cairo
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  label-md:
    fontFamily: Cairo
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  caption:
    fontFamily: Cairo
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 16px
  margin-mobile: 20px
---

## Brand & Style
The design system is built on the concept of "Kinetic Urbanism"—capturing the pulse of Egyptian city life while providing a structured, premium layer of reliability. It targets a youthful, tech-savvy demographic that values efficiency and smart logistics. 

The aesthetic is **Modern & Bold**, utilizing a mix of **Corporate Modern** structural integrity with **High-Contrast** action points. The interface relies on asymmetric color blocking and generous whitespace to guide the user through complex multi-stop workflows without cognitive overload. The emotional response should be one of "controlled energy"—fast, smart, and dependable.

## Colors
The palette is rooted in the contrast between the authoritative **Deep Navy** and the high-vis **Warm Orange**. 

- **Primary (Deep Navy):** Used for global navigation, headers, and primary branding to establish trust.
- **Action (Warm Orange):** Reserved exclusively for interactive elements, CTA buttons, and movement-related indicators (live tracking).
- **Success (Fresh Green):** Used for completed stops, delivered status, and price savings.
- **Base (Warm Off-White):** A sophisticated background that reduces eye strain compared to pure white, providing a premium "paper" feel.
- **Surfaces (White):** Elevated cards and sheets use pure white to pop against the off-white background.

## Typography
The system uses **Cairo** (or a similar high-quality modern Arabic typeface) as the primary font to ensure cultural resonance and exceptional readability in RTL layouts. 

- **Weight Strategy:** Use Black (900) or Bold (700) for section titles to create an "Editorial" look. 
- **Hierarchy:** High contrast between titles and body text is essential. Titles should be tight (reduced letter spacing for Arabic scripts) to feel impactful.
- **Mobile First:** All body text starts at 16px to ensure accessibility during on-the-go usage.
- **RTL Alignment:** All type is right-aligned by default, with numerical data using Western Arabic numerals (1, 2, 3) for speed of reading in a commercial context.

## Layout & Spacing
This design system utilizes a strict **8-point grid** for all spatial relationships. 

- **Grid:** 4-column fluid grid for mobile, with 20px side margins and 16px gutters.
- **Multi-Stop USP:** Vertical space is prioritized to visualize the route timeline (Up to 3 stops). Stop markers are connected by a 2px Navy dashed line.
- **Touch Targets:** All interactive elements (buttons, stop selectors) must have a minimum height of 48px, though 56px is preferred for primary actions.
- **Asymmetry:** Use color-blocked headers that bleed to the edges, while content cards sit inset with consistent margins.

## Elevation & Depth
Depth is created through **Tonal Layering** combined with soft, directional shadows. 

- **Level 0 (Background):** Warm Off-White (#F7F4EE).
- **Level 1 (Cards):** White (#FFFFFF) with a very soft shadow (0px 4px 20px rgba(16, 35, 63, 0.06)).
- **Level 2 (Active/Floating):** White (#FFFFFF) with a defined shadow (0px 8px 30px rgba(16, 35, 63, 0.12)). Used for Bottom Sheets and the Floating Action Button.
- **Interaction:** On press, cards should physically "sink" (reduce shadow and scale slightly) to give tactile feedback.

## Shapes
The shape language is friendly and modern, characterized by significant "squircle-style" rounding.

- **Standard Containers:** 16px border-radius.
- **Large Sections/Sheets:** 24px border-radius (top only for bottom sheets).
- **Buttons:** 12px or fully pill-shaped (rounded-full) depending on the urgency.
- **Form Inputs:** 12px to maintain a balance between the organic feel of the cards and the technical nature of data entry.

## Components

### Buttons
- **Primary:** Warm Orange background, White text. Bold weight. Minimal 56px height.
- **Secondary:** Deep Navy border (2px), Navy text, transparent background.
- **Ghost:** Navy text, no border. Used for "Cancel" or "Add another stop".

### Multi-Stop Timeline
- **Stop Marker:** Circular Navy ring for "Pending," Solid Navy for "Completed," and Orange for "Active."
- **Connector:** Vertical dashed line connecting stops. 
- **Labels:** Stop 1 (A), Stop 2 (B), Stop 3 (C) using localized Arabic letters if preferred.

### Cards & Sheets
- **Service Cards:** Feature a simple vector illustration on the left (RTL) and text on the right. 
- **Bottom Sheets:** Use a 4px wide "handle" at the top. The sheet should take up no more than 90% of the screen height.

### Status Chips
- **Success:** Green background (10% opacity) with Green text.
- **Warning/Alert:** Orange background (10% opacity) with Orange text.
- **Neutral:** Grey background with Navy text.

### Bottom Navigation
- **Style:** Pure white surface, no border, soft top shadow. 
- **Icons:** 24px stroke-based icons. Active state uses Warm Orange for the icon and a 4px dot below the label.
- **Labels:** Cairo Bold, 12px. (الرئيسية | طلباتي | العناوين | حسابي).