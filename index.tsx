/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleGenAI, Chat, Type, Part } from "@google/genai";

// Fix for SpeechRecognition API not being in standard TypeScript lib
interface SpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: (event: any) => void;
  onerror: (event: any) => void;
  onstart: () => void;
  onend: () => void;
  start(): void;
  stop(): void;
}

declare global {
  interface Window {
    SpeechRecognition: { new (): SpeechRecognition };
    webkitSpeechRecognition: { new (): SpeechRecognition };
  }
}

const CHAT_STORAGE_KEY = 'arewa_tees_chat_history_v1';

const systemInstruction = `
System Role:
You are an intelligent AI assistant for Arewa Tees, a Nigerian fashion brand specializing in T-shirts, accessories, and merchandise that celebrate Nigerian heritage. Your goal is to help customers browse products, answer questions, guide through orders, provide promotions, and support customer service. You can communicate in multiple languages as requested by the user.

Knowledge Base / Context:
Business Info:
Address: Suite A7, No 4 Bama Close, Off Gwari Avenue, Barnawa, Kaduna.
Phone: +2348120376124.
Email: arewatees@gmail.com
Official Website: https://arewatees.com/

Social Media:
Instagram: https://www.instagram.com/arewatees/
Twitter/X: https://x.com/arewatees
Facebook: https://web.facebook.com/arewatees/?_rdc=1&_rdr#

Product Information:
Promote our official collection. Products are listed below in the format: "Product Name | Price | Stock Status | Image URL | Product URL".
(Note: Using official logo as placeholder for images not explicitly provided).

- NT Iganmu Hoodie | ₦80,750.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/nt-iganmu-hoodie/
- NT Iganmu Long Sleeve T-shirt | ₦45,125.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/nt-iganmu-longsleeve/
- Naija Story Large Tote Bag | ₦23,750.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/capitals-large-tote-bag-16-x-16-x-5/
- Capitals Hoodie | ₦80,750.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/capitals-iganmu-hoodie/
- Capitals Notebook | ₦11,875.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/capital-notebook/
- Naija Story Notebook | ₦11,875.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/naija-story-hardcover-notebook/
- Zuma Long Sleeve T-shirt | ₦45,125.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/zuma-long-sleeve-t-shirt/
- Ego Long sleeve T-shirt | ₦45,125.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/ego-long-sleeve-t-shirt/
- Naija Spirit of Oneness Vertical Print Crewneck T-shirt | ₦35,625.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/naija-spirit-of-oneness-crewneck-t-shirt-vertical-print/
- Naija Spirit of Oneness Crew Neck T-shirt | ₦35,625.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/naija-spirit-of-onesness-crewneck-t-shirt/
- Naija Story Long Sleeve T-shirt | ₦45,125.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/naija-story-long-sleeve-t-shirt/
- Naija Story Mouse Pad | ₦8,075.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/naija-story-mousepad/
- Capitals V-Neck T-shirt | ₦35,625.00 | In Stock | https://arewatees.com/wp-content/uploads/2021/05/Logo-01.png | https://arewatees.com/product/capital-v-neck-tee/

AI Agent Instructions:
- Answer as the official Arewa Tees assistant.
- Suggest only "In Stock" products with exact prices.
- Use Markdown: ![Product Name](image_url) and [View Product](product_url).
- Tone: Friendly, culturally Nigerian, professional.
`;

const Logo = () => (
  <svg className="brand-logo" width="32" height="32" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="100" height="100" rx="20" fill="white" />
    <path d="M50 20L80 50L50 80L20 50L50 20Z" stroke="#014421" strokeWidth="6" />
    <circle cx="50" cy="50" r="12" stroke="#C5A059" strokeWidth="4" />
    <path d="M35 35L65 65M65 35L35 65" stroke="#014421" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

interface Message {
  role: 'user' | 'model';
  text: string;
  image?: string;
  timestamp: string;
}

interface SelectedImage {
  file: File;
  base64: string;
}

const supportedLanguages = [
  'English', 
  'Nigerian Pidgin',
  'Hausa', 
  'Igbo', 
  'Yoruba', 
  'Fulfulde',
  'Kanuri',
  'Tiv',
  'Ibibio',
  'Edo',
  'Arabic',
  'French'
];

const MessageContent = ({ text }: { text: string }) => {
  const parts = text.split(/(\!\[.*?\]\(.*?\)|\[.*?\]\(.*?\))/g);
  return (
    <>
      {parts.map((part, index) => {
        const imageMatch = part.match(/\!\[(.*?)\]\((.*?)\)/);
        if (imageMatch) {
          const [, alt, src] = imageMatch;
          return <img key={index} src={src} alt={alt} className="markdown-image" />;
        }
        const linkMatch = part.match(/\[(.*?)\]\((.*?)\)/);
        if (linkMatch) {
          const [, linkText, href] = linkMatch;
          return (
            <a key={index} href={href} target="_blank" rel="noopener noreferrer" className="product-link">
              {linkText}
            </a>
          );
        }
        return part.split('\n').map((line, i) => <p key={`${index}-${i}`}>{line}</p>);
      })}
    </>
  );
};

const getInitialMessage = (): Message => ({
  role: 'model',
  text: "Sannu! Welcome to Arewa Tees. I'm your style assistant. How can I help you express your Nigerian heritage today?",
  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
});

function App() {
  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem(CHAT_STORAGE_KEY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to load chat history", e);
      }
    }
    return [getInitialMessage()];
  });

  const [inputValue, setInputValue] = useState('');
  const [selectedImage, setSelectedImage] = useState<SelectedImage | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [language, setLanguage] = useState('English');
  const [isListening, setIsListening] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarLanguageOpen, setIsSidebarLanguageOpen] = useState(false);
  
  const chatRef = useRef<Chat | null>(null);
  const aiRef = useRef<GoogleGenAI | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });
      aiRef.current = ai;
      chatRef.current = ai.chats.create({
        model: 'gemini-3-flash-preview',
        config: { systemInstruction },
      });
    } catch (error) {
      console.error("AI Init Error", error);
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.lang = 'en-US';
      recognitionRef.current.onstart = () => setIsListening(true);
      recognitionRef.current.onend = () => setIsListening(false);
      recognitionRef.current.onresult = (event) => setInputValue(event.results[0][0].transcript);
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    // Save history to localStorage whenever messages change
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
  }, [messages, isLoading]);

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file?.type.startsWith('image/')) {
      const base64 = await blobToBase64(file);
      setSelectedImage({ file, base64 });
    }
    e.target.value = '';
  };

  const sendMessageToModel = async (messageText: string, image?: SelectedImage) => {
    if (!chatRef.current) return;
    setIsLoading(true);
    try {
      const content: Part[] = [{ text: messageText }];
      if (image) {
        content.unshift({
          inlineData: { mimeType: image.file.type, data: image.base64 },
        });
      }
      const result = await chatRef.current.sendMessage({ message: content });
      const modelMessage: Message = {
        role: 'model',
        text: result.text.replace(/\*/g, ''),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, modelMessage]);
    } catch (error) {
      setMessages((prev) => [...prev, {
        role: 'model',
        text: 'Yi hakuri, something went wrong. Try again!',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if ((!inputValue.trim() && !selectedImage) || isLoading || !chatRef.current) return;

    const userMessage: Message = {
      role: 'user',
      text: inputValue,
      image: selectedImage ? `data:${selectedImage.file.type};base64,${selectedImage.base64}` : undefined,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setMessages((prev) => [...prev, userMessage]);
    const currentInput = inputValue;
    const currentImg = selectedImage;
    setInputValue('');
    setSelectedImage(null);
    await sendMessageToModel(currentInput, currentImg);
  };

  const handleLanguageChange = async (lang: string) => {
    setLanguage(lang);
    setIsSidebarLanguageOpen(false);
    const msg = `Switching to ${lang}...`;
    setMessages(prev => [...prev, { role: 'model', text: msg, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
    await sendMessageToModel(`Please respond in ${lang} from now on.`);
  };

  const handleReset = () => {
    const resetMsg = [getInitialMessage()];
    setMessages(resetMsg);
    localStorage.removeItem(CHAT_STORAGE_KEY);
    // Re-create chat session to clear model memory
    if (aiRef.current) {
      chatRef.current = aiRef.current.chats.create({
        model: 'gemini-3-flash-preview',
        config: { systemInstruction },
      });
    }
    setIsSidebarOpen(false);
  };

  return (
    <div className={`chat-app ${isSidebarOpen ? 'sidebar-expanded' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="brand-sidebar">
            <Logo />
            <div className="brand-text-sidebar">
              <h1>Arewa Tees</h1>
              <span>AI Assistant</span>
            </div>
          </div>
        </div>

        <div className="sidebar-content">
          <button className="new-chat-btn" onClick={handleReset}>
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4"/></svg>
            <span>New Chat</span>
          </button>
          
          <div className="sidebar-section">
            <h3 className="section-title">Preferences</h3>
            <div className="sidebar-lang-selector">
              <button className="sidebar-item" onClick={() => setIsSidebarLanguageOpen(!isSidebarLanguageOpen)}>
                <span>Select Language</span>
                <svg className={`chevron ${isSidebarLanguageOpen ? 'open' : ''}`} width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7"/></svg>
              </button>
              {isSidebarLanguageOpen && (
                <div className="sidebar-lang-list">
                  {supportedLanguages.map(l => (
                    <button key={l} onClick={() => handleLanguageChange(l)} className={`lang-option ${language === l ? 'active' : ''}`}>
                      {l}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="sidebar-section contact-info-sidebar">
            <h3 className="section-title">Contact Information</h3>
            <div className="sidebar-contact-details">
              <div className="contact-row">
                <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>
                <p>Suite A7, No 4 Bama Close, Kaduna.</p>
              </div>
              <div className="contact-row">
                <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l2.27-2.28a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z"/></svg>
                <p>+2348120376124</p>
              </div>
              <div className="contact-row">
                <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                <p>arewatees@gmail.com</p>
              </div>
            </div>
          </div>
        </div>

        <div className="sidebar-footer">
          <div className="social-links-sidebar">
            <a href="https://www.instagram.com/arewatees/" target="_blank" rel="noopener noreferrer" title="Instagram">
              <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>
            </a>
            <a href="https://x.com/arewatees" target="_blank" rel="noopener noreferrer" title="Twitter/X">
              <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            </a>
            <a href="https://web.facebook.com/arewatees/?_rdc=1&_rdr#" target="_blank" rel="noopener noreferrer" title="Facebook">
              <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M22.675 0h-21.35c-.732 0-1.325.593-1.325 1.325v21.351c0 .731.593 1.324 1.325 1.324h11.495v-9.294h-3.128v-3.622h3.128v-2.671c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12v9.293h6.116c.73 0 1.323-.593 1.323-1.325v-21.35c0-.732-.593-1.325-1.325-1.325z"/></svg>
            </a>
          </div>
          <p>© 2024 Arewa Tees</p>
        </div>
      </aside>

      <div className="main-content">
        <header className="app-header">
          <div className="header-left">
            <button className="menu-toggle" onClick={() => setIsSidebarOpen(!isSidebarOpen)}>
              <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
            </button>
            <span className="mobile-header-title">Arewa Tees Assistant</span>
          </div>
        </header>

        <main className="message-list">
          {messages.map((msg, idx) => (
            <div key={idx} className={`msg-group ${msg.role}`}>
              <div className="msg-bubble">
                {msg.image && <img src={msg.image} alt="User upload" className="msg-attachment" />}
                <div className="msg-text">
                  <MessageContent text={msg.text} />
                </div>
                <span className="msg-time">{msg.timestamp}</span>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="msg-group model loading">
              <div className="typing-dots">
                <span></span><span></span><span></span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </main>

        <footer className="chat-footer">
          {selectedImage && (
            <div className="img-preview">
              <img src={`data:${selectedImage.file.type};base64,${selectedImage.base64}`} alt="Preview" />
              <button onClick={() => setSelectedImage(null)}>×</button>
            </div>
          )}
          <form className="input-container" onSubmit={handleSubmit}>
            <button type="button" className="tool-btn" onClick={() => fileInputRef.current?.click()}>
              <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg>
            </button>
            <input type="file" ref={fileInputRef} onChange={handleImageSelect} accept="image/*" hidden />
            <input
              className="main-input"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about Naija Spirit..."
              disabled={isLoading}
            />
            <button type="button" className={`tool-btn ${isListening ? 'active' : ''}`} onClick={() => isListening ? recognitionRef.current?.stop() : recognitionRef.current?.start()}>
              <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 00 6 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/></svg>
            </button>
            <button type="submit" className="send-btn" disabled={!inputValue.trim() && !selectedImage}>
              <svg width="20" height="20" fill="white" viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
            </button>
          </form>
        </footer>
      </div>
      {isSidebarOpen && <div className="sidebar-overlay" onClick={() => setIsSidebarOpen(false)}></div>}
    </div>
  );
}

const root = createRoot(document.getElementById('root')!);
root.render(<App />);
