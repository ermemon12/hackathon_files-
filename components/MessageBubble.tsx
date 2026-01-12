
import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Message } from '../types';

interface MessageBubbleProps {
  message: Message;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message }) => {
  const isUser = message.role === 'user';

  return (
    <div className={`flex w-full mb-8 ${isUser ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-3 duration-500`}>
      <div className={`flex max-w-[95%] md:max-w-[85%] lg:max-w-[80%] ${isUser ? 'flex-row-reverse' : 'flex-row'} gap-4`}>
        {/* Avatar */}
        <div className={`flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-[10px] font-black shadow-sm border ${
          isUser 
            ? 'bg-indigo-600 text-white border-indigo-500 shadow-indigo-200 dark:shadow-none' 
            : 'bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200/60 dark:border-slate-700 shadow-slate-100 dark:shadow-none'
        }`}>
          {isUser ? 'ME' : 'AI'}
        </div>

        {/* Bubble Content */}
        <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} overflow-hidden min-w-0`}>
          <div className={`p-4 md:p-6 rounded-2xl shadow-sm transition-all overflow-hidden w-full ${
            isUser 
            ? 'bg-indigo-600 text-white rounded-tr-none shadow-indigo-100 dark:shadow-none' 
            : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-200 rounded-tl-none border border-slate-200/60 dark:border-slate-700/50'
          }`}>
            <div className={`prose prose-sm md:prose-base max-w-none break-words ${
              isUser 
                ? 'prose-p:text-white prose-headings:text-white prose-li:text-white prose-strong:text-white prose-code:text-indigo-100' 
                : 'prose-slate dark:prose-invert prose-headings:font-black prose-p:leading-relaxed'
            }`}>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {message.content}
              </ReactMarkdown>
            </div>
          </div>
          <div className="flex items-center gap-2 mt-2 px-1">
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest opacity-80">
              {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            {isUser && (
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
