
import { Message } from "../types";

export interface ChatResponse {
  userMessage: Message;
  assistantMessage: Message;
}

export class GeminiService {
  /**
   * Delegates AI chat processing to the backend.
   * Returns both the saved user message and assistant response.
   */
  async generateChatResponse(sessionId: string, currentMessage: string): Promise<ChatResponse> {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        content: currentMessage
      })
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || "Failed to get AI response");
    }

    const data = await res.json();
    // Map _id from MongoDB to standard id for frontend
    return {
      userMessage: { ...data.userMessage, id: data.userMessage._id },
      assistantMessage: { ...data.assistantMessage, id: data.assistantMessage._id }
    };
  }

  /**
   * Calls the backend to generate a relevant session title using AI.
   */
  async generateSessionTitle(firstMessage: string): Promise<string> {
    try {
      const res = await fetch('/api/generate-title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: firstMessage })
      });
      
      if (!res.ok) return "New Conversation";
      
      const data = await res.json();
      return data.title || "New Conversation";
    } catch (error) {
      console.error("Title Generation Error:", error);
      return "New Conversation";
    }
  }
}

export const geminiService = new GeminiService();
