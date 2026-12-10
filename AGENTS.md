# AGENTS.md — Frontend (Next.js)

> **สำคัญ:** อ่าน [`../AGENTS.md`](../AGENTS.md) (Root) ควบคู่กับไฟล์นี้ก่อนเริ่มทำงานทุกครั้ง

---

## 1. กฎการทำงานฝั่ง Frontend

1. **ห้ามแก้ข้าม Flow (Strict Scope Isolation)**
   - แก้ไขเฉพาะหน้า (Page), คอมโพเนนต์, หรือ hook ที่เกี่ยวข้องกับ Flow ที่ได้รับมอบหมายเท่านั้น
   - ห้ามแก้ไข Shared Component, Layout หลัก, หรือ Global Styles โดยไม่จำเป็น หากจำเป็นต้องแก้ต้องตรวจสอบก่อนว่าจะไม่ทำให้ Flow อื่นพัง
2. **อ่านก่อนทำเสมอ**
   - หากไม่รู้ว่าหน้าไหนเรียก API อะไร หรือใช้ State/Type จากที่ไหน ให้ตรวจสอบไฟล์ใน `src/` และ `AGENTS.md` ก่อนเสมอ ห้ามเดาโครงสร้าง API เองโดยไม่เช็กฝั่ง `backend/`
3. **การสื่อสารกับ Backend**
   - เรียก Backend ผ่าน `process.env.NEXT_PUBLIC_API_URL` (ค่าเริ่มต้น `http://localhost:4000` ใน `.env.local`) ห้าม hardcode URL ของเซิร์ฟเวอร์ลงในโค้ด
   - แยกฟังก์ชันเรียก API ให้เป็นระเบียบ (เช่น ใน `src/lib/api/` หรือ `src/services/`) ไม่กระจาย `fetch` แบบซ้ำซ้อน

---

## 2. กฎความปลอดภัยฝั่ง Frontend (Frontend Security)

1. **ห้ามใส่ข้อมูลลับในโค้ด Frontend:** ห้ามใส่ DB password, Secret key, หรือ Private API key ในโค้ดหรือตัวแปร `NEXT_PUBLIC_*` เด็ดขาด เพราะข้อมูลนี้ถูกส่งไปที่เบราว์เซอร์ของผู้ใช้
2. **ห้ามใช้ Client เป็นตัวตัดสินราคา/สิทธิ์:** การคำนวณราคารวมในตะกร้าใช้เพื่อแสดงผล (UI) เท่านั้น ตอนกดสั่งซื้อให้ส่งเฉพาะ `id` และ `quantity` ไปให้ Backend คำนวณราคาจริง
3. **ป้องกัน XSS:** หลีกเลี่ยงการใช้ `dangerouslySetInnerHTML` และไม่นำ input จากผู้ใช้มาแทรกเป็น HTML โดยตรง
4. **การจัดการ Auth:** หากมีระบบ Login/Admin ให้ใช้ HttpOnly Cookie (หรือแนวทางที่ Backend กำหนดอย่างปลอดภัย) และไม่เก็บข้อมูลละเอียดอ่อนไว้ใน `localStorage` โดยไม่จำเป็น
5. **ตรวจสอบ Error Handling:** แสดงข้อความ Error ที่เป็นมิตรกับผู้ใช้ ไม่แสดง Stack Trace หรือข้อมูลโครงสร้างภายในของเซิร์ฟเวอร์บนหน้าจอ

---

## 3. โครงสร้างและบันทึก Flows ฝั่ง Frontend

- `src/app/` — Next.js App Router pages & layouts
- `.env.local` — ตั้งค่า `NEXT_PUBLIC_API_URL`

### รายการ Flows (อัปเดตเมื่อสร้างแต่ละหน้า)
- [x] **Home / Menu Flow** (`/`) — แสดงรายการเมนูพิซซ่าจาก Backend, เลือกแป้งนุ่ม/กรอบ + เพิ่มชีส (+20฿), อัปเดตเมนู/สถานะร้านแบบ Real-time (Guest ดูเมนูได้อย่างเดียว กดสั่งซื้อจะพาไป `/login`)
- [x] **Customer Auth Flow** (`/login`, `/register`) — สมัครสมาชิกและเข้าสู่ระบบด้วย Email/Password ผ่าน HttpOnly Cookie (`pizza_customer_session`), แสดงชื่อผู้ใช้และปุ่มออกจากระบบบน Header พร้อมเติมข้อมูลชื่อ/เบอร์ในฟอร์มสั่งซื้ออัตโนมัติ
- [x] **Cart & Checkout Flow** (`/` Sidebar บนคอม + Bottom Drawer บนมือถือ/iPad) — จัดการตะกร้า (เฉพาะลูกค้าที่ล็อกอินแล้ว), เลือกรับหน้าร้าน/จัดส่ง (จ่ายปลายทาง/หน้าร้าน) และส่งคำสั่งซื้อ
- [x] **Order Status & History Flow** (`/my-orders`, `/orders/[orderCode]`) — ดูรายการออเดอร์ที่กำลังดำเนินการพร้อมแถบสถานะ 4 ขั้นตอนแบบ Real-time, ดูประวัติการสั่งซื้อทั้งหมดของตัวเอง (แยกแท็บ กำลังดำเนินการ / ประวัติการสั่งซื้อ / ทั้งหมด) และติดตามสถานะรายออเดอร์ผ่าน Socket.IO
- [x] **Admin Flow** (`/admin` — ซ่อนลิงก์จากหน้าร้านลูกค้า ให้เจ้าของร้านเข้า URL ตรง) — ล็อกอินด้วยบัญชีแอดมินจริง (Username + Password, ไม่มีหน้าสมัครแอดมิน), ดูออเดอร์เข้าพร้อมเสียงเตือน Real-time, เปลี่ยนสถานะออเดอร์, เพิ่ม/แก้ไข/เปิด-ปิด/ลบเมนู + อัปโหลดรูปจากเครื่อง, เปิด-ปิดร้าน

---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
