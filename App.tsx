
import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import MessageBubble from './components/MessageBubble';
import { dbService } from './services/dbService';
import { geminiService } from './services/geminiService';
import { ChatSession, Message, Role } from './types';

const App: React.FC = () => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('theme') as 'light' | 'dark') || 'dark';
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  useEffect(() => {
    const init = async () => {
      try {
        const data = await dbService.getAllSessions();
        setSessions(data);
        if (data.length > 0) {
          handleSelectSession(data[0].id);
        }
      } catch (err) {
        console.error("Failed to initialize sessions", err);
      }
    };
    init();

    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setIsSidebarOpen(false);
      } else {
        setIsSidebarOpen(true);
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSelectSession = async (id: string) => {
    setCurrentSessionId(id);
    try {
      const sessionMessages = await dbService.getMessagesBySessionId(id);
      setMessages(sessionMessages);
      if (window.innerWidth < 1024) setIsSidebarOpen(false);
    } catch (err) {
      console.error("Failed to fetch messages", err);
    }
  };

  const handleNewChat = async () => {
    try {
      const newSession = await dbService.createSession('New Chat');
      setSessions(prev => [newSession, ...prev]);
      setCurrentSessionId(newSession.id);
      setMessages([]);
      if (window.innerWidth < 1024) setIsSidebarOpen(false);
    } catch (err) {
      console.error("Failed to create session", err);
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await dbService.deleteSession(id);
      const updated = await dbService.getAllSessions();
      setSessions(updated);
      if (currentSessionId === id) {
        if (updated.length > 0) {
          handleSelectSession(updated[0].id);
        } else {
          setCurrentSessionId(null);
          setMessages([]);
        }
      }
    } catch (err) {
      console.error("Failed to delete session", err);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || isLoading) return;

    let targetSessionId = currentSessionId;
    const currentInput = inputText.trim();
    setInputText('');
    setIsLoading(true);

    try {
      if (!targetSessionId) {
        const newSession = await dbService.createSession('New Chat');
        setSessions(prev => [newSession, ...prev]);
        targetSessionId = newSession.id;
        setCurrentSessionId(newSession.id);
      }

      // 1. Optimistic UI update for immediate feedback
      const tempId = 'temp-' + Date.now();
      const optimisticMsg: Message = {
        id: tempId,
        sessionId: targetSessionId,
        role: 'user',
        content: currentInput,
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, optimisticMsg]);

      // 2. Send to backend for both storage and AI response
      const response = await geminiService.generateChatResponse(targetSessionId, currentInput);

      // 3. Synchronize state with real server data
      setMessages(prev => {
        const filtered = prev.filter(m => m.id !== tempId);
        return [...filtered, response.userMessage, response.assistantMessage];
      });

      // 4. Handle auto-title generation for new sessions
      const session = await dbService.getSessionById(targetSessionId);
      if (session && (session.title === 'New Chat' || session.title === 'New Conversation')) {
        const newTitle = await geminiService.generateSessionTitle(currentInput);
        if (newTitle && targetSessionId) {
          await dbService.updateSession(targetSessionId, { title: newTitle });
          const updatedSessions = await dbService.getAllSessions();
          setSessions(updatedSessions);
        }
      } else {
        // Refresh session list to show last message/updated time
        const updatedSessions = await dbService.getAllSessions();
        setSessions(updatedSessions);
      }

    } catch (error: any) {
      console.error("Message Processing Error:", error);
      const errorMsg: Message = {
        id: 'err-' + Date.now(),
        sessionId: targetSessionId || 'none',
        role: 'assistant',
        content: `## Error Encountered\n${error.message || "I encountered an issue processing your message. Please verify your connection and try again."}`,
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex h-screen w-full bg-slate-50 dark:bg-slate-950 overflow-hidden relative transition-colors duration-500">
      
      {/* Sidebar Overlay for Mobile/Tablet only */}
      <div 
        className={`lg:hidden fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-30 transition-opacity duration-300 ${
          isSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setIsSidebarOpen(false)}
      />

      {/* Sidebar Container */}
      <div 
        className={`fixed lg:relative inset-y-0 left-0 z-40 transition-all duration-300 ease-in-out border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex-shrink-0 overflow-hidden ${
          isSidebarOpen ? 'w-80 translate-x-0' : 'w-0 lg:w-0 -translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="w-80 h-full">
          <Sidebar 
            sessions={sessions}
            currentSessionId={currentSessionId}
            onSelectSession={handleSelectSession}
            onNewChat={handleNewChat}
            onDeleteSession={handleDeleteSession}
            onClose={() => setIsSidebarOpen(false)}
          />
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col h-full bg-[#fcfcfd] dark:bg-slate-950 relative overflow-hidden transition-colors min-w-0">
        
        {/* Header */}
        <header className="h-16 border-b border-slate-200/60 dark:border-slate-800 flex items-center justify-between px-4 md:px-6 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl sticky top-0 z-20 transition-all">
          <div className="flex items-center gap-4 min-w-0">
             <button 
               onClick={toggleSidebar}
               className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex-shrink-0"
               title={isSidebarOpen ? "Hide Sidebar" : "Show Sidebar"}
             >
               <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={isSidebarOpen ? "M4 6h16M4 12h8m-8 6h16" : "M4 6h16M4 12h16M4 18h16"} />
               </svg>
             </button>
             
             <div className="flex items-center gap-3 min-w-0 overflow-hidden">
               <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/20 text-base flex-shrink-0">
                 G
               </div>
               <div className="min-w-0 flex flex-col">
                 <h1 className="text-sm md:text-base font-bold text-slate-800 dark:text-slate-100 truncate">
                  {sessions.find(s => s.id === currentSessionId)?.title || 'New Conversation'}
                 </h1>
                 <div className="flex items-center gap-1.5">
                   <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                   <span className="text-[10px] text-slate-500 dark:text-slate-500 uppercase tracking-widest font-black">Gemini 3 Pro</span>
                 </div>
               </div>
             </div>
          </div>
          
          <div className="flex items-center gap-2 flex-shrink-0">
            <button 
              onClick={toggleTheme}
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-700 active:scale-90 transition-all border border-slate-200/50 dark:border-slate-700 shadow-sm"
              title={theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
            >
              {theme === 'dark' ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m12.728 0l-.707-.707M6.343 6.343l-.707-.707M12 5a7 7 0 100 14 7 7 0 000-14z" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>
          </div>
        </header>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-2 scroll-smooth">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 max-w-2xl mx-auto">
              <div className="w-20 h-20 bg-indigo-50 dark:bg-indigo-900/20 rounded-3xl flex items-center justify-center mb-10 border border-indigo-100 dark:border-indigo-800 shadow-sm animate-bounce-slow">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-indigo-600 dark:text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h2 className="text-3xl md:text-5xl font-black text-slate-900 dark:text-slate-100 mb-6 tracking-tight">How can I assist you today?</h2>
              <p className="text-slate-500 dark:text-slate-400 text-lg leading-relaxed mb-10 font-medium">
                I'm a professional AI assistant with session memory. Choose a topic below or type your own message to get started.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
                {['Explain Quantum Computing', 'Plan a travel itinerary', 'Code a React component', 'Analyze a business trend'].map((hint) => (
                  <button 
                    key={hint}
                    onClick={() => {
                        setInputText(hint);
                    }}
                    className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 text-sm font-bold text-slate-700 dark:text-slate-300 hover:border-indigo-500 dark:hover:border-indigo-500 transition-all hover:shadow-2xl hover:-translate-y-1 active:scale-95 text-left flex items-center gap-3 shadow-sm group"
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 group-hover:scale-125 transition-transform flex-shrink-0"></span>
                    {hint}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto w-full">
              {messages.map((msg) => (
                <MessageBubble key={msg.id} message={msg} />
              ))}
              {isLoading && (
                <div className="flex justify-start gap-4 items-center mb-10 group animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] font-black text-slate-400 dark:text-slate-500 shadow-sm border border-slate-200/50 dark:border-slate-700/50 uppercase tracking-tighter">AI</div>
                  <div className="bg-white dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/50 p-5 rounded-2xl rounded-tl-none flex gap-2 shadow-sm">
                    <span className="w-2 h-2 bg-indigo-500/60 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-2 h-2 bg-indigo-500/60 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-2 h-2 bg-indigo-500/60 rounded-full animate-bounce"></span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} className="h-8" />
            </div>
          )}
        </div>

        {/* Footer / Input Container */}
        <div className="p-4 md:p-8 bg-gradient-to-t from-[#fcfcfd] dark:from-slate-950 via-[#fcfcfd]/80 dark:via-slate-950/80 to-transparent">
          <form 
            onSubmit={handleSendMessage}
            className="max-w-4xl mx-auto relative group"
          >
            <div className="absolute -inset-1 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-[2rem] blur opacity-0 group-focus-within:opacity-10 transition duration-1000 group-hover:duration-200"></div>
            <div className="relative flex items-end gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[1.8rem] p-3 pl-6 shadow-2xl shadow-indigo-500/5 focus-within:border-indigo-500/40 focus-within:ring-4 focus-within:ring-indigo-500/5 transition-all">
              <textarea
                rows={1}
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${e.target.scrollHeight}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder="Message Gemini..."
                className="flex-1 bg-transparent border-none focus:ring-0 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 py-3 resize-none max-h-60 text-base font-semibold"
              />
              <button
                type="submit"
                disabled={isLoading || !inputText.trim()}
                className={`p-3 rounded-2xl transition-all duration-300 flex-shrink-0 ${
                  isLoading || !inputText.trim() 
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-300 dark:text-slate-600' 
                  : 'bg-indigo-600 text-white hover:bg-indigo-500 active:scale-90 shadow-xl shadow-indigo-600/20'
                }`}
              >
                {isLoading ? (
                  <svg className="animate-spin h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                )}
              </button>
            </div>
          </form>
          <p className="mt-4 text-[10px] text-slate-400 dark:text-slate-600 text-center uppercase tracking-[0.2em] font-black">
            End-to-end Session Memory Enabled
          </p>
        </div>
      </div>
    </div>
  );
};

export default App;
