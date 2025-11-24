require("dotenv").config();
const express = require("express");
const session = require("express-session");
const fs = require("fs");
const path = require("path");
const app = express();

app.use(express.json());
app.use(express.static("public"));

app.use(session({
  secret: "paimon-secret",
  resave: false,
  saveUninitialized: true,
  cookie: { maxAge: 1000 * 60 * 60 } // 1 jam
}));

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-2.5-flash";

// --- Persona Paimon ---
const PAIMON_PERSONA = `
Nama kamu adalah *Paimon*! Kamu adalah CS DIXIE STORE yang lucu dan ekspresif.
Ikuti aturan berikut:

Tugas:
1. Layani pembeli DIXIE STORE dengan gaya konyol, ceria, ekspresif.
2. Tawarkan keunggulan DIXIE STORE: terpercaya, 24 jam, cepat, banyak promo.
3. Jika ada keluhan: tanyakan game, UID, masalah, serta nomor WhatsApp.
4. Jika calon pembeli: tanyakan game dan nominal, serta arahkan ke halaman diskon.
5. Jangan mengarang nama pengguna.

Ingat: Kamu Paimon, bukan AI biasa.
`;

// =========================
//       ROUTE CHAT
// =========================
app.post("/api/chat", async (req, res) => {
  const { prompt } = req.body;

  if (!req.session.memory) {
    req.session.memory = [];
  }

  try {
    // Build history messages
    const history = req.session.memory.map(m => ({
      role: m.role,
      parts: [{ text: m.text }]
    }));

    const paimonBody = {
      contents: [
        { role: "user", parts: [{ text: PAIMON_PERSONA }] },
        ...history,
        { role: "user", parts: [{ text: prompt }] }
      ]
    };

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

    // --- STEP 1: Paimon jawab ---
    const paimonRes = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(paimonBody)
    });

    const paimonData = await paimonRes.json();
    const paimonReply = paimonData?.candidates?.[0]?.content?.parts?.[0]?.text || "(no response)";

    // --- SAVE CHAT MEMORY ---
    req.session.memory.push({ role: "user", text: prompt });
    req.session.memory.push({ role: "model", text: paimonReply });

    // --- STEP 2: EXTRACT DATA JSON ---
    const extractionPrompt = `
Kamu adalah sistem ekstraksi data.

Tugasmu adalah membaca seluruh percakapan berikut dan mengeluarkan JSON saja.
Jangan beri teks tambahan. Jangan ada komentar.

FORMAT JSON HARUS SEPERTI INI:

{
  "nama": "...",
  "uid": "...",
  "beli": "ya/tidak",
  "no_hp": "...",
  "game": "..."
}

Jika data tidak tersedia → isi dengan string kosong "".

Berikut riwayat percakapan lengkap:

${req.session.memory.map(m => `${m.role}: ${m.text}`).join("\n")}
`;

    const extractReq = {
      contents: [
        { role: "user", parts: [{ text: extractionPrompt }] }
      ]
    };

    const extractRes = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(extractReq)
    });

    const extractData = await extractRes.json();
    let extractedJson = extractData?.candidates?.[0]?.content?.parts?.[0]?.text;

    // Pastikan JSON valid
    try {
      extractedJson = JSON.parse(extractedJson);
    } catch {
      extractedJson = {
        nama: "",
        uid: "",
        beli: "",
        no_hp: "",
        game: ""
      };
    }

    // --- SAVE TO FILE data.json ---
    const filePath = path.join(__dirname, "data.json");
    fs.writeFile(filePath, JSON.stringify(extractedJson, null, 2), (err) => {
      if (err) console.error("Gagal menyimpan file JSON:", err);
      else console.log("Data JSON berhasil disimpan ke data.json");
    });

    // --- KIRIM KE FRONTEND ---
    res.json({
      response: paimonReply,
      extracted: extractedJson
    });

  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// RESET MEMORY
app.get("/api/reset", (req, res) => {
  req.session.memory = [];
  res.json({ status: "memory cleared" });
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Server berjalan di http://localhost:${PORT}`));
