# ProfWhisper

รันโมเดล AI แบบ open model **บนเบราว์เซอร์ล้วน ๆ** เน้นเร็ว เบา ใช้ง่าย ไม่มีเซิร์ฟเวอร์ ไม่ต้องส่งข้อมูลออกจากเครื่อง

ฟีเจอร์ตอนนี้

- **แปลงเสียงพูดเป็นข้อความ** (Whisper Tiny / Base) เลือกโมเดล → เบราว์เซอร์ดาวน์โหลดและเก็บแคชไว้ → อัปโหลดไฟล์เสียง → ดาวน์โหลดผลเป็น `.txt`, `.srt`, `.vtt`

## เริ่มใช้งาน

```bash
npm install
npm run dev      # http://localhost:5173
npm run check    # type check
npm run build    # ได้ไฟล์ static ใน dist/
```

## Stack

- [Svelte 5](https://svelte.dev) + [Vite](https://vite.dev) + TypeScript (SPA ไม่ใช้ SvelteKit)
- [transformers.js](https://huggingface.co/docs/transformers.js) v4 ใช้ **WebGPU** ถ้ามี ไม่งั้น fallback เป็น **WASM (CPU)**
- โมเดลโหลดตรงจาก Hugging Face Hub แล้วเก็บใน Cache Storage ของเบราว์เซอร์ (ไม่ผ่าน hosting ของเรา)
- Deploy เป็น static site บน Cloudflare Workers (static assets)

## โครงสร้าง

```
src/
  App.svelte                 # เปลือกแอป (nav, footer) วางหน้า feature
  app.css                    # theme (CSS variables, light/dark)
  shared/                    # ของที่ทุก feature ใช้ร่วมกัน
    device.ts                #   ตรวจ WebGPU / WASM
    download.ts, format.ts   #   helper เล็ก ๆ
    ui/                      #   component กลาง (Card, ProgressBar)
  features/
    speech-to-text/          # 1 feature = 1 โฟลเดอร์ ลบ/เพิ่มได้ทั้งก้อน
      SpeechToText.svelte    #   หน้าของ feature
      components/            #   UI ย่อยของ feature
      stt.svelte.ts          #   state ทั้งหมด (Svelte runes) + คุยกับ worker
      stt.worker.ts          #   รันโมเดลใน Web Worker (UI ไม่ค้าง)
      protocol.ts            #   type ของข้อความระหว่างหน้า ↔ worker
      models.ts              #   รายการโมเดล (เพิ่มโมเดล = เพิ่ม 1 entry)
      audio.ts               #   แปลงไฟล์เสียงเป็น 16 kHz mono
      subtitles.ts           #   สร้าง .txt / .srt / .vtt
```

UI ทำตาม [`design.md`](design.md) (โทนขาว-ดำ, ปุ่มทรง pill, ไม่ใช้ CSS framework) token ทั้งหมดอยู่ใน `src/app.css` และ variant ของปุ่ม/badge ใช้ `data-variant` / `data-size` เช่น `<button data-variant="primary" data-size="lg">`

หลักการ: component แค่แสดงผลและเรียก method, state อยู่ที่เดียว (`stt.svelte.ts`), งานหนักอยู่ใน worker เท่านั้น

### เพิ่มโมเดล speech-to-text

เพิ่ม entry ใน `src/features/speech-to-text/models.ts` ใช้ repo ที่มีไฟล์ ONNX ในโฟลเดอร์ `onnx/` (เช่น `onnx-community/*`) และมีไฟล์ตาม dtype ใน `DTYPES`

### เพิ่ม feature ใหม่

สร้าง `src/features/<ชื่อ>/` ตามแบบ speech-to-text แล้ววางหน้าใน `App.svelte` (พอมีหลายหน้าค่อยใส่ hash router เล็ก ๆ)

## Deploy (Cloudflare Workers)

- Cloudflare Workers Builds ต่อกับ repo นี้ไว้แล้ว push ขึ้น `main` เมื่อไหร่ก็ build (`bun run build`) แล้ว deploy (`npx wrangler deploy`) ให้เอง
- ค่าของ Worker อยู่ใน `wrangler.jsonc`: เป็น Worker ที่มีแค่ static assets จาก `dist/` ไม่มีโค้ดฝั่ง server และ path ที่ไม่มีไฟล์จะได้ `index.html`
- `public/_headers` ตั้ง COOP/COEP ให้เว็บเป็น cross-origin isolated เพื่อให้ WASM ใช้หลาย thread ได้ (เร็วขึ้นมากบน CPU)
- Cloudflare จำกัดไฟล์ละ 25 MB เลยไม่ bundle ONNX Runtime `.wasm` (~27 MB) ไว้ใน `dist/` ตัว transformers.js โหลดจาก jsDelivr แล้วแคชเอง (ดู `vite.config.ts`)
