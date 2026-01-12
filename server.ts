
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Explicitly load .env from the current directory
dotenv.config({ path: path.resolve(__dirname, '.env') });

const app = express();
app.use(cors() as any);
app.use(express.json() as any);

/**
 * Helper to get and clean the API key.
 * Trimming prevents errors caused by accidental spaces or quotes in .env
 */
const getApiKey = () => {
  const rawKey = process.env.API_KEY || process.env.VITE_GEMINI_API_KEY || '';
  return rawKey.trim().replace(/^["']|["']$/g, ''); // Remove quotes if present
};

const API_KEY = getApiKey();

if (!API_KEY) {
  console.error("❌ ERROR: API_KEY is missing from environment variables.");
} else {
  // Log masked key for verification
  const maskedKey = `${API_KEY.substring(0, 6)}...${API_KEY.substring(API_KEY.length - 4)}`;
  console.log(`✅ API_KEY detected: ${maskedKey}`);
}

// Support both MONGODB_URI and MONGO_URI from your .env file
const MONGODB_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb+srv://eram:eram1205@cluster0.akakr7n.mongodb.net/nirvahi';

mongoose.connect(MONGODB_URI)
  .then(() => console.log('✅ Connected to MongoDB Atlas'))
  .catch(err => {
    console.error('❌ MongoDB Connection Error:', err.message);
  });

// --- Database Schemas ---
const sessionSchema = new mongoose.Schema({
  title: { type: String, default: 'New Chat' },
  lastMessage: String,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const messageSchema = new mongoose.Schema({
  sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

const Session = mongoose.model('Session', sessionSchema);
const Message = mongoose.model('Message', messageSchema);

// --- API Endpoints ---

app.post('/api/sessions', async (req, res) => {
  try {
    const session = new Session({ title: req.body.title || 'New Chat' });
    await session.save();
    res.status(201).json(session);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create session' });
  }
});

app.get('/api/sessions', async (req, res) => {
  try {
    const sessions = await Session.find().sort({ updatedAt: -1 });
    res.json(sessions);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch sessions' });
  }
});

app.get('/api/sessions/:id', async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    res.json(session);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch session' });
  }
});

app.patch('/api/sessions/:id', async (req, res) => {
  try {
    const session = await Session.findByIdAndUpdate(
      req.params.id, 
      { ...req.body, updatedAt: new Date() }, 
      { new: true }
    );
    res.json(session);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update session' });
  }
});

app.get('/api/sessions/:id/messages', async (req, res) => {
  try {
    const messages = await Message.find({ sessionId: req.params.id }).sort({ timestamp: 1 });
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

app.post('/api/generate-title', async (req, res) => {
  const { text } = req.body;
  const key = getApiKey();
  if (!key) return res.status(500).json({ error: "Backend API Key missing" });

  try {
    const ai = new GoogleGenAI({ apiKey: key });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Generate a short, professional 3-6 word title for a chat that starts with this message: "${text}". Return ONLY the title text.`,
    });
    res.json({ title: response.text?.trim() || "Chat Session" });
  } catch (error: any) {
    console.error('Title Gen Error:', error.message);
    res.status(500).json({ error: error.message || 'Failed to generate title' });
  }
});

app.post('/api/chat', async (req, res) => {
  const { sessionId, content } = req.body;
  const key = getApiKey();
  
  if (!key) {
    return res.status(500).json({ error: "API Key missing in backend. Please check your .env file." });
  }

  try {
    // 1. Save user message
    const userMsg = new Message({ sessionId, role: 'user', content });
    await userMsg.save();

    // 2. Fetch context (last 10 messages)
    const history = await Message.find({ sessionId }).sort({ timestamp: -1 }).limit(10);
    const geminiHistory = history.reverse().map(m => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.content }]
    }));

    // 3. Generate AI response
    const ai = new GoogleGenAI({ apiKey: key });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: geminiHistory,
      config: { 
        temperature: 0.7,
        systemInstruction: "You are a professional AI assistant. Be concise, structured, and helpful."
      }
    });

    const aiContent = response.text || "I'm sorry, I couldn't process that.";
    const aiMsg = new Message({ sessionId, role: 'assistant', content: aiContent });
    await aiMsg.save();

    // 4. Update session preview
    await Session.findByIdAndUpdate(sessionId, { 
      lastMessage: content.substring(0, 50),
      updatedAt: new Date() 
    });

    res.json({ userMessage: userMsg, assistantMessage: aiMsg });
  } catch (error: any) {
    console.error('AI Error:', error.message);
    res.status(500).json({ 
      error: error.message || 'AI processing failed',
      details: error.status === 'INVALID_ARGUMENT' ? 'The API Key provided is invalid. Please check your AI Studio dashboard.' : undefined
    });
  }
});

app.delete('/api/sessions/:id', async (req, res) => {
  try {
    await Session.findByIdAndDelete(req.params.id);
    await Message.deleteMany({ sessionId: req.params.id });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete session' });
  }
});

const PORT = 3001;
app.listen(PORT, () => {
    console.log(`🚀 Backend Server listening on http://localhost:${PORT}`);
});
