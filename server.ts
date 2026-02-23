import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const db = new Database("wealth.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT DEFAULT 'member' -- 'admin' or 'member'
  );

  CREATE TABLE IF NOT EXISTS family_groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS holdings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    symbol TEXT NOT NULL,
    quantity REAL NOT NULL,
    avg_price REAL NOT NULL,
    bucket_color TEXT DEFAULT '#10b981',
    bucket_name TEXT DEFAULT 'General',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  // API Routes
  app.get("/api/holdings", (req, res) => {
    const holdings = db.prepare("SELECT * FROM holdings").all();
    res.json(holdings);
  });

  app.post("/api/holdings/sync", (req, res) => {
    const { userId, symbol, quantity, avgPrice, bucketName, bucketColor } = req.body;
    
    // Simple upsert logic for demo/prototype
    const existing = db.prepare("SELECT id FROM holdings WHERE user_id = ? AND symbol = ?").get(userId, symbol);
    
    if (existing) {
      db.prepare("UPDATE holdings SET quantity = ?, avg_price = ?, bucket_name = ?, bucket_color = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(quantity, avgPrice, bucketName, bucketColor, existing.id);
    } else {
      db.prepare("INSERT INTO holdings (user_id, symbol, quantity, avg_price, bucket_name, bucket_color) VALUES (?, ?, ?, ?, ?, ?)")
        .run(userId, symbol, quantity, avgPrice, bucketName, bucketColor);
    }
    
    res.json({ success: true });
  });

  app.post("/api/ocr", async (req, res) => {
    const { image } = req.body; // base64
    if (!image) return res.status(400).json({ error: "No image provided" });

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            parts: [
              { text: "Extract stock holdings from this screenshot. Return a JSON array of objects with keys: symbol, quantity, avg_price. Only return the JSON." },
              { inlineData: { mimeType: "image/png", data: image.split(',')[1] } }
            ]
          }
        ],
        config: {
          responseMimeType: "application/json"
        }
      });

      const data = JSON.parse(response.text || "[]");
      res.json(data);
    } catch (error) {
      console.error("OCR Error:", error);
      res.status(500).json({ error: "Failed to process image" });
    }
  });

  app.post("/api/market-data", async (req, res) => {
    const { symbols } = req.body;
    if (!symbols || !symbols.length) return res.json({});

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Provide current market price, 24h change percentage, and a brief 1-sentence news summary for these stocks: ${symbols.join(", ")}. Return as JSON object keyed by symbol.`,
        config: {
          tools: [{ googleSearch: {} }],
          responseMimeType: "application/json"
        }
      });

      const data = JSON.parse(response.text || "{}");
      res.json(data);
    } catch (error) {
      console.error("Market Data Error:", error);
      res.status(500).json({ error: "Failed to fetch market data" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
