# Design System — ProfWhisper

เอกสารอ้างอิงด้าน CSS และ UX/UI สำหรับโปรเจกต์ `ProfWhisper` เพื่อใช้เป็นมาตรฐานในการพัฒนา UI ที่เรียบคม ไว เบา ไม่มี CSS framework หนัก และปราศจาก UI slop

---

## 1. ภาพรวมและหลักการออกแบบ (Design Philosophy & Architecture)

แนวทางการออกแบบ UI คุณภาพสูงโดย **ไม่พึ่งพา CSS framework ขนาดใหญ่** (ไม่ใช้ Tailwind, Bootstrap หรือ component library ภายนอก):

- **Light/Dark App Architecture:** ใช้ semantic CSS custom properties (`:root` + คู่สี Light/Dark) ร่วมกับ LightningCSS และจัดการ variant ของคอมโพเนนต์ผ่าน HTML `data-*` attributes (เช่น `data-variant="neutral | inverse | success | warning | error"`, `data-size="xs | sm | md | lg | xl"`)
- **Minimalist Utility CSS:** โครงสร้าง CSS ตรงไปตรงมา ใช้ `:root` design tokens ขนาดกะทัดรัด ลดเลเยอร์ซ้อนทับที่ไม่จำเป็นเพื่อให้โหลดไวและดูแลง่าย

### หลักการสำคัญสำหรับ `ProfWhisper`

1. **Monochrome-first restraint:** ใช้พื้นหลังขาวสะอาด (`#fff`) คู่กับหมึกสีเข้ม (`#171717` / `#262626`) ใน Light mode หรือพื้นคาร์บอนเข้ม (`#0d0d0f` / `#151518` / `#1b1b1b`) ใน Dark mode แล้วสงวนสีสดไว้เฉพาะจุดที่มีความหมายจริง (เช่น จุดสถานะสีเขียว, error/success, หรือ accent เฉพาะจุด)
2. **Pill-first interactive grammar:** ปุ่ม CTA, ปุ่มรอง, ช่อง `<select>`, badge และชิปสถานะ ใช้รูปทรง pill (`9999px`) ส่วนการ์ดและคอนเทนเนอร์ใช้มุมโค้ง `12px`–`18px`–`24px`
3. **Zero-framework performance:** เขียน CSS แบบ semantic variables + inline SVG + CSS transitions (`cubic-bezier(.24, 1, .4, 1)`) เพื่อให้ bundle เล็กและตอบสนองทันที

---

## 2. ระบบสี (Color Tokens)

### A. Light & Dark Semantic Palette (App UI)

ชุดตัวแปรสีหลักสำหรับหน้าแอปและหน้าใช้งานทั่วไป (รองรับทั้ง Light และ Dark mode และมีโทนพื้นเข้ม `#131922` สำหรับแถบเนื้อหาที่ต้องการตัดสลับ):

| หมวด | CSS Token | Light | Dark | การใช้งาน |
| :--- | :--- | :--- | :--- | :--- |
| **Surface** | `--color-background-surface` | `#fff` | `#262626` | พื้นผิวหลัก / พื้นที่เนื้อหา |
| **Surface** | `--color-background-body` | `#f1f1f1` | `#1b1b1b` | พื้นหลังรองของหน้า |
| **Surface** | `--color-background-card` | `#fff` | `#1b1b1b` | การ์ดข้อมูล |
| **Surface** | `--color-background-popover` | `#fff` | `#1b1b1b` | เมนู / popover |
| **Narrative Band** | *(section surface)* | `#131922` | `#131922` | แถบเนื้อหาพื้นเข้มตัดสลับ |
| **Text** | `--color-text-primary` | `#171717` | `#fafafa` | หัวข้อและข้อความหลัก |
| **Text** | `--color-text-secondary` | `#737373` | `#a3a3a3` | คำอธิบายและข้อมูลรอง |
| **Text** | `--color-text-disabled` | `#a3a3a3` | `#525252` | สถานะปิดการใช้งาน |
| **Accent** | `--color-accent` | `#262626` | `#ebebeb` | ปุ่ม CTA หลักและจุดเน้น |
| **Accent** | `--color-on-accent` | `#fff` | `#171717` | ตัวอักษรบน `--color-accent` |
| **Brand** | `--color-brand` | `#0074e2` | `#6d9cfe` | สีแบรนด์เมื่อใช้เฉพาะจุด |
| **Brand** | `--color-on-brand` | `#fff` | `#fff` | ตัวอักษรบน `--color-brand` |
| **Border** | `--color-border` | `#ebebeb` | `#ffffff1a` | เส้นขอบบางมาตรฐาน (`1px`) |
| **Border** | `--color-border-emphasized` | `#d4d4d4` | `#525252` | เส้นขอบเน้น / ปุ่มรอง |
| **Overlay** | `--color-neutral` | `#0000000f` | — | พื้นหลัง pill/badge แบบโปร่ง |
| **Overlay** | `--color-overlay-hover` | `#0000000d` | — | hover overlay |
| **Shadow Base** | `--color-shadow` | `#0000001a` | — | ฐานเงาของคอมโพเนนต์ |
| **Semantic** | `--color-success` | `#007004` | `#c5e5c0` | สถานะสำเร็จ / พร้อมใช้ |
| **Semantic** | `--color-error` | `#a50c25` | `#facecb` | แจ้งเตือนข้อผิดพลาด |
| **Semantic** | `--color-warning` | `#745b00` | `#f8da9d` | คำเตือน / ข้อควรระวัง |

### B. Dark-First Gallery Palette

ชุดสีทางเลือกสำหรับหน้าแสดงผลงานหรือหน้าโหมดมืดเต็มรูปแบบ (`color-scheme: dark`):

| CSS Token | ค่าสี | การใช้งาน |
| :--- | :--- | :--- |
| `--bg` | `#0d0d0f` | พื้นหลังหลักทั้งหน้า |
| `--surface` | `#151518` | ปุ่ม pill, กล่อง dialog, กล่อง CTA, กล่องข้อความ |
| `--muted-bg` | `#1d1d21` | พื้น hover ของเมนู / ปุ่มปิด / แถบ segmented |
| `--hover-bg` | `#26262b` | พื้นปุ่มเมื่อ hover |
| `--shot-bg` | `#ffffff` | กรอบพรีวิวการ์ด (คงความสว่างให้อ่านง่ายแม้หน้าเว็บเป็นโทนมืด) |
| `--border` | `#2a2a30` | เส้นขอบ `1px solid` |
| `--text` | `#f2f2f4` | ข้อความหลัก |
| `--text-2` | `#a8a8b0` | ข้อความรอง / คำบรรยาย |
| `--text-3` | `#75757e` | ตัวเลข count / handle / label |
| `--accent` | `#f2f2f4` | พื้นปุ่ม primary (ขาวสว่างบนพื้นมืด) |
| `--accent-ink` | `#0d0d0f` | ตัวอักษรบนปุ่ม primary |
| `--brand` | `#7aa2ff` | focus outline และ notification dot |
| *(highlight)* | `#ffe14d` | `<mark>` ไฮไลต์คำสำคัญและปุ่ม hover พิเศษ |

---

## 3. ระบบตัวอักษร (Typography)

### Font Stacks

- **Light/Dark App UI:**
  - เนื้อหาหลัก: `"Google Sans"` (weights `400–700`, normal & italic รองรับทั้ง Latin และ Thai `.woff2`) + system sans fallback
  - Editorial Display Accent: ลายมือเน้นคำในหัวข้อ hero (`Playpen Sans`)
- **Dark Gallery / Editorial UI:**
  - เนื้อหาหลัก: `"Google Sans", "IBM Plex Sans Thai", system-ui, sans-serif` (`15px`, `line-height: 1.45`, `-webkit-font-smoothing: antialiased`)
  - Display accent: `"Caveat"` (`700`) สำหรับโลโก้หรือคำเน้นใน CTA
- **แนวทางสำหรับ `ProfWhisper`:**
  - ใช้ `IBM Plex Sans Thai` (โหลดผ่าน Google Fonts ด้วย `display=swap` พร้อม `crossorigin` บน `fonts.gstatic.com` เพื่อเข้ากันได้กับ `COEP: credentialless`) ร่วมกับ fallback ภาษาไทยของระบบ (`Noto Sans Thai`, `Sukhumvit Set`, `-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, `sans-serif`)
  - เปิด `-webkit-font-smoothing: antialiased` และใช้ `font-variant-numeric: tabular-nums` กับตัวเลขขนาดไฟล์ เวลา เปอร์เซ็นต์ และความเร็วทั้งหมด เพื่อไม่ให้ตัวเลขขยับไปมาระหว่างอัปเดต

### Type Scale (App UI)

| Token / Role | ขนาด | Weight | Line Height |
| :--- | :--- | :--- | :--- |
| `--font-size-xs` | `0.6875rem` (`11px`) | — | — |
| `--font-size-sm` | `0.8125rem` (`13px`) | — | — |
| `--font-size-base` | `1rem` (`16px`) | — | — |
| `--font-size-lg` | `1.1875rem` (`19px`) | — | — |
| `--font-size-xl` | `1.4375rem` (`23px`) | — | — |
| `--font-size-2xl` | `1.75rem` (`28px`) | — | — |
| `--font-size-3xl` | `2.0625rem` (`33px`) | — | — |
| `--font-size-4xl` | `2.5rem` (`40px`) | — | — |
| `--font-size-5xl` | `3rem` (`48px`) | — | — |
| `--text-display-1` | `3rem` (`48px`) | `400` | `1.25` |
| `--text-display-2` | `2.5rem` (`40px`) | `400` | `1.3` |
| `--text-display-3` | `2.0625rem` (`33px`) | `400` | `1.2121` |
| `--text-heading-1`..`6` | `28px` → `11px` | `600` | `1.39`–`1.54` |
| `--text-body` | `1rem` (`16px`) | `400` | `1.5` |

---

## 4. ระยะห่าง ขนาด รัศมี เงา และการเคลื่อนไหว

### Spacing Scale

ใช้ชุดค่าระยะห่างแบบมีวินัย (px):

```text
0 · 2 (0-5) · 6 (1) · 8 (1-5) · 12 (2) · 16 (3) · 24 (4) · 28 (5) · 32 (6) · 42 (7) · 48 (8) · 54 (9) · 60 (10) · 64 (11) · 72 (12)
```

### Element Heights & Radii

- **ความสูงมาตรฐานคอมโพเนนต์ (`--size-element-*`):**
  - `xs`: `28px` | `sm`: `36px` | `md`: `40px` | `lg`: `48px` | `xl`: `56px`
  - (สำหรับปุ่มบน header ใช้ `42px` และชิปตัวกรองใช้ `40px`)
- **รัศมีขอบ (Border Radii):**
  - `--radius-inner`: `6px` (แท็ก/timestamp ชิปด้านใน)
  - `--radius-element`: `12px` (การ์ดย่อย/อินพุต)
  - `--radius-container`: `16px` (การ์ดพรีวิวและกล่องหลัก)
  - `--radius-chat`: `24px` (การ์ดโชว์เคสขนาดใหญ่ / banner)
  - `--radius-page`: `42px` (section wrapper โค้งใหญ่)
  - `--radius-full`: `9999px` (ปุ่ม pill, `<select>`, status pill, badge)
  - อื่นๆ ในโหมดแกลเลอรี: avatar `10px` (`36x36`), ภาพย่อย `6px`, กล่องแบนเนอร์ `20px`–`28px`

### Shadows

- **Light/Dark App UI:** ใช้เงาหลายชั้นแบบนุ่มด้วย `oklch(0% 0 0 / .05–.15)` (`--shadow-low`, `--shadow-med`, `--shadow-high`) และเพิ่ม inner rim light `1px` (`oklch(100% 0 0 / .08–.15)`) ใน Dark mode เพื่อแยกเลเยอร์การ์ดออกจากพื้นมืดอย่างนุ่มนวล
- **Dark Gallery UI:** เงาของการ์ดเมื่อ hover:
  ```css
  --shadow: 0 1px 2px rgba(0, 0, 0, 0.4), 0 8px 24px rgba(0, 0, 0, 0.35);
  ```

### Motion & Transitions

```css
--duration-fast: 0.125s;
--duration-medium: 0.3s;
--duration-slow: 0.7s;
--ease-standard: cubic-bezier(0.24, 1, 0.4, 1);
```

- ควรรองรับ `@media (prefers-reduced-motion: reduce)` เสมอเพื่อลด animation สำหรับผู้ใช้ที่เปิดลดการเคลื่อนไหว

---

## 5. แพตเทิร์นเลย์เอาต์และคอมโพเนนต์ (Layout & Component Patterns)

### 1) Sticky Header / Masthead
- **Frosted Header (App UI):** แถบบนแบบโปร่งใส/frosted (`backdrop-filter: blur(...)`) โลโก้ซ้าย + pill แสดงสถานะหรือภาษาด้านขวา ไม่ใส่เส้นขอบหนาหรือเงาหนัก
- **3-Column Sticky Bar (Gallery UI):** ใช้ CSS Grid 3 คอลัมน์ (`grid-template-columns: 1fr auto 1fr; padding: 14px 32px; gap: 24px`) และเมื่อเลื่อนหน้าลงจะเผย `.toolbar` แบบ compact ด้วย `clip-path: inset(0)` (`transition: clip-path .2s ease`)

### 2) Editorial Hero
- จัดข้อความหัวข้อกึ่งกลาง (`text-align: center`) ด้วย display font ขนาดใหญ่ `letter-spacing` กระชับ (`-0.02em` ถึง `-0.03em`)
- ตามด้วยคำบรรยายสีเทาอ่อน (`--color-text-secondary`) และคู่ปุ่ม pill (ปุ่มหลักพื้นทึบ `--color-accent` + ปุ่มรองพื้นขาวขอบบาง `--color-border-emphasized`)

### 3) Cards & Responsive Grids
- การ์ดลอยพื้นสะอาดขอบบาง `1px solid var(--border)` พร้อมเงาเบา
- ใช้ grid แบบไม่ต้องเขียน media query เยอะ:
  ```css
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 460px), 1fr));
    gap: 64px 40px;
  }
  ```
- พรีวิวการ์ดใช้ `aspect-ratio: 4 / 3; border-radius: 16px;` พร้อมปุ่ม overlay ที่ค่อยๆ ปรากฏเมื่อ hover (`opacity: 0 -> 1`, `translateY`)

### 4) Badges, Status Dots & Native Controls
- **Semantic data-attributes:** จัดสไตล์ variant ด้วย `[data-variant=...]` และ `[data-size=...]` แทนการสร้างคลาสซ้ำซ้อน
- **Status dot:** จุดกลมเล็กขนาด `6px`–`7px` สีเขียว (`#22c55e`) สำหรับบอกสถานะออนไลน์/พร้อมใช้งาน โดยไม่ทำให้ badge ทั้งชิ้นฉูดฉาด
- **Native `<select>` reset (สำคัญสำหรับ Chrome 135+):** ต้องใส่ทั้ง `appearance: none` และ `select::picker-icon { display: none; }` เพื่อไม่ให้เบราว์เซอร์วาดลูกศร `▼` ซ้อนกับ custom SVG chevron:
  ```css
  select {
    -webkit-appearance: none;
    appearance: none;
    background-image: url("data:image/svg+xml,...");
    background-repeat: no-repeat;
    background-position: right 14px center;
  }

  select::picker-icon {
    display: none;
  }
  ```

### 5) Responsive Breakpoints
- **App UI:** `1200px`, `1000px`, `860px`, `640px`, `600px`, `380px`
- **Gallery UI:** `1100px` (ลดขนาดปุ่ม header), `860px` (ยุบคอลัมน์ตัวกรองเป็น 2 คอลัมน์, ลด padding จาก `32px` เหลือ `16px`), `600px` (ยุบ grid เหลือ 1 คอลัมน์ และปุ่มรองยุบเป็นไอคอนวงกลม)

---

## 6. แนวทางการนำไปใช้ใน `ProfWhisper` & Anti-UI-Slop Checklist

### Starter CSS Tokens (พร้อมคัดลอกใช้งาน)

```css
:root {
  --bg: #ffffff;
  --surface: #ffffff;
  --surface-2: #f7f7f8;
  --surface-3: #f0f0f2;
  --border: #e6e7eb;
  --border-strong: #d1d5db;

  --text: #18181b;
  --text-2: #3f3f46;
  --muted: #71717a;

  --accent: #18181b;
  --accent-hover: #27272a;
  --accent-soft: #f4f4f5;
  --on-accent: #ffffff;

  --dot-green: #22c55e;
  --success: #15803d;
  --success-bg: #f0fdf4;
  --success-border: #dcfce7;
  --danger: #dc2626;
  --danger-bg: #fef2f2;
  --danger-border: #fee2e2;

  --shadow-xs: 0 1px 2px rgba(0, 0, 0, 0.04);
  --shadow-card: 0 2px 10px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.03);
  --shadow-hover: 0 6px 20px rgba(0, 0, 0, 0.06), 0 2px 4px rgba(0, 0, 0, 0.03);

  --radius-pill: 9999px;
  --radius-sm: 10px;
  --radius-md: 14px;
  --radius-lg: 18px;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0c0c0e;
    --surface: #131316;
    --surface-2: #1a1a1f;
    --surface-3: #24242b;
    --border: #27272e;
    --border-strong: #3a3a44;

    --text: #fafafa;
    --text-2: #d4d4d8;
    --muted: #a1a1aa;

    --accent: #fafafa;
    --accent-hover: #e4e4e7;
    --accent-soft: #1d1d22;
    --on-accent: #111114;
    --dot-green: #4ade80;
  }
}
```

### Do / Don't (Anti-UI-Slop Checklist)

- **Do:**
  - ใช้ inline SVG icon ขนาดคงที่ (`stroke-width: 1.8`) แทนอีโมจิระบบ
  - ใช้ `font-variant-numeric: tabular-nums` สำหรับตัวเลขขนาดไฟล์ เวลา เปอร์เซ็นต์ และตัวนับทั้งหมด
  - ใช้ semantic CSS variables และ `data-*` attributes สำหรับสถานะ/variant ของคอมโพเนนต์
  - ซ่อน `select::picker-icon` เมื่อตกแต่ง `<select>` ด้วย custom chevron
  - ปรับปุ่มและ `<select>` เป็นความกว้าง `100%` ทรง pill ที่หน้าจอแคบ (`<= 480px–600px`)
  - ใส่ `@media (prefers-reduced-motion: reduce)` เสมอ

- **Don't:**
  - หลีกเลี่ยงอีโมจิระบบ (`⚡`, `🐢`, `⚠️`, `🔒`, `✓`) ใน UI หลักเพราะหน้าตาเพี้ยนตาม OS
  - หลีกเลี่ยงการใช้สีสดหรือ gradient ฉูดฉาดเต็มหน้า/เต็มปุ่ม — ใช้โทนขาว-ดำ-เทาเป็นฐานและใช้สีเฉพาะจุดที่สื่อความหมาย
  - หลีกเลี่ยง checkbox หรือ `<select>` ดิบของเบราว์เซอร์ที่ไม่ได้จัดสไตล์ให้เข้ากับทรง pill/card
  - หลีกเลี่ยง `word-break: break-all` กับข้อความภาษาไทย (ใช้ `overflow-wrap: anywhere` เฉพาะชื่อไฟล์หรือ URL ยาวๆ)
  - หลีกเลี่ยงการเพิ่ม CSS framework หรือ icon library ภายนอกที่เพิ่มขนาด bundle โดยไม่จำเป็น
