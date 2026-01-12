
import { ChatSession, Message } from '../types';

const API_BASE = '/api';

export const dbService = {
  async getAllSessions(): Promise<ChatSession[]> {
    const res = await fetch(`${API_BASE}/sessions`);
    const data = await res.json();
    return data.map((s: any) => ({ ...s, id: s._id }));
  },

  async getSessionById(id: string): Promise<ChatSession | null> {
    const res = await fetch(`${API_BASE}/sessions/${id}`);
    if (!res.ok) return null;
    const s = await res.json();
    return { ...s, id: s._id };
  },

  async createSession(title: string = 'New Conversation'): Promise<ChatSession> {
    const res = await fetch(`${API_BASE}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title })
    });
    const s = await res.json();
    return { ...s, id: s._id };
  },

  async updateSession(id: string, updates: Partial<ChatSession>): Promise<ChatSession> {
    const res = await fetch(`${API_BASE}/sessions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    const s = await res.json();
    return { ...s, id: s._id };
  },

  async deleteSession(id: string): Promise<void> {
    await fetch(`${API_BASE}/sessions/${id}`, { method: 'DELETE' });
  },

  async getMessagesBySessionId(sessionId: string): Promise<Message[]> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/messages`);
    const data = await res.json();
    return data.map((m: any) => ({ ...m, id: m._id }));
  }
};
