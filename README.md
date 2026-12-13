# ProfWhisper

รันโมเดลถอดเสียงภาษาไทยแบบ open model **บนเบราว์เซอร์ล้วน ๆ** เน้นเร็ว เบา ใช้ง่าย ไม่มีเซิร์ฟเวอร์ และไม่ส่งไฟล์เสียงออกนอกเครื่อง

**ลองใช้งานได้เลยที่ [profwhisper.icerust.dev](https://profwhisper.icerust.dev/)** ใครก็เข้าใช้ได้ ฟรี ไม่ต้องสมัครสมาชิกหรือติดตั้งอะไร แค่เปิดในเบราว์เซอร์

## ฟีเจอร์หลัก

- **ถอดเสียงภาษาไทยบนเบราว์เซอร์ 100%** — รองรับทั้งไฟล์เสียงและวิดีโอ (`MP3`, `M4A`, `WAV`, `OGG`, `WEBM`, `MP4`) ใช้ **WebGPU** อัตโนมัติเมื่อรองรับ และ fallback เป็น **CPU (WASM หลายเธรด)**
- **เลือกและจัดการโมเดลได้เอง** — มีโมเดลเปิดให้เลือก 8 ตัว (CTC, RNN-T, Whisper และ Paxa) แสดงสถานะแคช ขนาดไฟล์ อัตราตัวอักษรผิด (CER) แถบความคืบหน้าการดาวน์โหลด และถอนการติดตั้งโมเดลออกจากเครื่องได้
- **รองรับไฟล์ยาว** — ไฟล์เสียงยาวจะถูกแบ่งถอดทีละช่วงใน Web Worker ข้อความทยอยขึ้นระหว่างทาง พร้อมปุ่มหยุดและทำต่อจากจุดเดิมโดยไม่เสียส่วนที่ถอดแล้ว
- **คำเฉพาะที่ต้องการให้จำได้แม่นขึ้น (Boost Terms)** — พิมพ์ชื่อหรือคำศัพท์เฉพาะเพิ่มได้เอง พร้อมชุดคำสำเร็จรูปหมวด **การเงิน (130 คำ)** และ **คณิตศาสตร์ (146 คำ)** สำหรับโมเดลตระกูล RNN-T และ Paxa
- **เช็คสเปคเครื่อง (`เช็คสเปค`)** — ตรวจ WebGPU, จำนวนเธรด CPU, RAM และพื้นที่แคชในเบราว์เซอร์ พร้อมประเมินความเหมาะสมของแต่ละโมเดล
- **Potato Mode** — โหมดประหยัดทรัพยากรสำหรับเครื่องช้าหรือแรมน้อย คัดเฉพาะโมเดลขนาดเล็ก (`<= 200 MB`) ที่รันบน CPU ได้ดี ตัดเว็บฟอนต์และเอฟเฟกต์หนัก ๆ ออก
- **ส่งออกผลลัพธ์** — คัดลอกข้อความ หรือดาวน์โหลดเป็น `.txt`, `.srt`, `.vtt` พร้อมตัวเลือกแสดงเวลา (timestamps)

## โมเดลที่รองรับ

คะแนนตัวอักษรผิด (Weighted CER) อ้างอิงจาก [Thai ASR Leaderboard](https://thai-asr-leaderboard.visai.ai/) (โหมด Offline, Ignore Isan)

| โมเดล | Engine | ขนาดโดยประมาณ | CER | คำเฉพาะ | ผู้สร้าง / สัญญาอนุญาต |
| --- | --- | ---: | ---: | :---: | --- |
| **VISAI OpenSpeech** *(แนะนำ)* | CTC | ~170 MB | 16.8% | — | [VISAI AI](https://huggingface.co/VISAI-AI/visai-openspeech-offline-flash-preview) (CC BY-SA 4.0) |
| **OpenThai2.1 ASR Offline** | Whisper | ~800 MB | 14.9% | — | [iApp Technology (OpenThai)](https://huggingface.co/iapp/OpenThai2.1-ASR-Offline-20261212) (OpenThai Community License 1.1) |
| **Genius-Tree Pruksa v3.0** | RNN-T | ~465 MB | 16.1% | ✓ | [Genius-Tree](https://huggingface.co/geniustree/pruksa) (CC BY-SA 4.0) |
| **Paxa PoopeyASR** | Paxa | ~57 MB | 17.4% | ✓ | [Paxa Labs](https://paxalabs.com/models/paxa-poopeyasr) (CC BY-SA 4.0) |
| **Pathumma ASR RNNT 0.6B** | RNN-T | ~465 MB | 17.7% | ✓ | [NECTEC (Pathumma)](https://huggingface.co/nectec/Pathumma-asr-rnnt-0.6b) (CC BY 4.0) |
| **Pathumma STT Large** | RNN-T | ~171 MB | 20.1% | ✓ | [NECTEC (Pathumma)](https://huggingface.co/nectec/Pathumma-stt-th-fastconformer-rnnt-large) (CC BY 4.0) |
| **OpenThai2.1 ASR Edge** | RNN-T | ~68 MB | 21.9% | ✓ | [iApp Technology (OpenThai)](https://huggingface.co/iapp/OpenThai2.1-ASR-Edge-20261205) (OpenThai Community License 1.1) |
| **Lomasub-open** | Whisper | ~280 MB | 24.1% | — | [Loma Sub](https://huggingface.co/lomasub/lomasub-open) (Apache-2.0) |

## เริ่มใช้งาน

ใช้ได้ทั้ง `bun` หรือ `npm`:

```bash
bun install
bun --bun run dev       # http://localhost:5173
bun --bun run check     # svelte-check + tsc
bun --bun run build     # สร้างไฟล์ static ใน dist/
bun --bun run preview   # พรีวิวผล build
```

## Tech Stack

- [Svelte 5](https://svelte.dev) + [Vite](https://vite.dev) + TypeScript (SPA ไม่ใช้ CSS framework)
- [`onnxruntime-web`](https://onnxruntime.ai/) สำหรับโมเดล CTC และ RNN-T
- [`@huggingface/transformers`](https://huggingface.co/docs/transformers.js) v4 สำหรับโมเดลตระกูล Whisper
- [`@paxalabs/poopeyasr`](https://paxalabs.com/models/paxa-poopeyasr) สำหรับ Paxa PoopeyASR
- โมเดลโหลดตรงจาก Hugging Face Hub / Paxa Server แล้วเก็บใน Cache Storage ของเบราว์เซอร์ (ไม่ผ่านโฮสติ้งของเรา)

## โครงสร้างโปรเจกต์

```text
src/
  App.svelte                        # เปลือกแอป (topbar, ปุ่มเช็คสเปค, ลิงก์ GitHub, footer)
  app.css                           # design tokens (light / dark / potato mode) และ base styles
  shared/                           # โมดูลกลางที่ใช้ร่วมกันทุก feature
    device.ts                       #   ตรวจ WebGPU / WASM และสเปคเครื่องในเบราว์เซอร์
    download.ts, format.ts          #   helper ดาวน์โหลดไฟล์และจัดรูปแบบขนาด/เวลา
    potato.svelte.ts                #   state ของ Potato Mode (เก็บใน localStorage)
    ui/                             #   Icon, EditorialArt, PotatoSwitch, PotatoEvolution
  features/
    speech-to-text/                 # 1 feature = 1 โฟลเดอร์
      SpeechToText.svelte           #   หน้าหลักของฟีเจอร์ถอดเสียง
      stt.svelte.ts                 #   state ทั้งหมด (Svelte runes) + สื่อสารกับ worker
      stt.worker.ts                 #   รันโมเดลและถอดไฟล์ยาวใน Web Worker (UI ไม่ค้าง)
      protocol.ts                   #   type ข้อความระหว่างหน้าเว็บ ↔ worker
      models.ts                     #   รายการโมเดลและข้อมูลเครดิต (เพิ่มโมเดล = เพิ่ม 1 entry)
      languages.ts                  #   ตัวเลือกภาษาสำหรับโมเดล Whisper (ไทย / English / อัตโนมัติ)
      boostPresets.ts               #   ชุดคำเฉพาะสำเร็จรูป (การเงิน, คณิตศาสตร์)
      compatibility.ts              #   เกณฑ์ประเมินความเหมาะสมของแต่ละโมเดลตามสเปคเครื่อง
      audio.ts, long-audio.ts       #   ถอดรหัสเสียง 16 kHz mono และการแบ่งช่วงไฟล์ยาว
      subtitles.ts                  #   สร้างไฟล์ส่งออก .txt / .srt / .vtt
      engines/                      #   runtime ของแต่ละตระกูลโมเดล (ctc, rnnt, onnx-web, whisper, paxa)
      components/                   #   AudioInput, ModelPicker, ModelCredits, DeviceCheckModal, TranscriptView, ProgressWave
```

UI ยึดตามแนวทางใน [`design.md`](design.md) (โทนขาว–ดำเรียบสะอาด ปุ่มทรง pill ใช้ `data-variant` / `data-size` โดยไม่พึ่ง CSS framework) หลักการคือ component ทำหน้าที่แสดงผลและเรียก method เท่านั้น ส่วน state รวมอยู่ที่ `stt.svelte.ts` และงานประมวลผลหนักอยู่ใน Web Worker

### การขยายต่อ

- **เพิ่มโมเดล speech-to-text**: เพิ่ม entry ใหม่ใน `src/features/speech-to-text/models.ts` — หน้าต่างเลือกโมเดล ตารางเครดิตผู้สร้าง และหน้าเช็คสเปคจะอัปเดตตามอัตโนมัติ
- **เพิ่มชุดคำเฉพาะสำเร็จรูป**: เพิ่มหมวดใหม่ใน `src/features/speech-to-text/boostPresets.ts`
- **เพิ่ม feature ใหม่**: สร้างโฟลเดอร์ใหม่ใน `src/features/<ชื่อ>/` ตามโครงสร้าง `speech-to-text` แล้วนำมาวางใน `App.svelte`

## Deploy (Cloudflare Workers)

- ตั้งค่าไว้ใน `wrangler.jsonc` (เสิร์ฟไฟล์ static ใน `dist/` ผ่าน Cloudflare Workers Assets)
- **Build command**: `bun run build` (หรือ `npm run build`)
- **Deploy command**: `npx wrangler deploy`
- `public/_headers` ตั้งค่า `Cross-Origin-Opener-Policy` และ `Cross-Origin-Embedder-Policy` เพื่อให้เบราว์เซอร์เปิดโหมด cross-origin isolated สำหรับ WASM หลายเธรดและปุ่มหยุดถอดเสียงระหว่างทาง
- ไม่ bundle ไฟล์ ONNX Runtime `.wasm` (~27 MB) ไว้ใน `dist/` โดยโหลดจาก jsDelivr และแคชในเบราว์เซอร์แทน (ดู `dropOnnxWasm` ใน `vite.config.ts`)

## ขอบคุณ

ขอบคุณทีมวิจัยและชุมชนโอเพนซอร์สทุกทีมที่พัฒนาและเปิดเผยโมเดลภาษาไทย: **VISAI AI**, **iApp Technology (OpenThai)**, **Genius-Tree**, **Paxa Labs**, **NECTEC (Pathumma)** และ **Loma Sub** รวมถึงผู้จัดทำ [Thai ASR Leaderboard](https://thai-asr-leaderboard.visai.ai/)
