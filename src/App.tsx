import { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { Mic, Square, Loader2, Volume2, User, MessageSquare, MicOff, Globe } from 'lucide-react';
import { AudioRecorder, AudioPlayer } from './lib/audioUtils';
import ReactMarkdown from 'react-markdown';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isFinal: boolean;
};

const LANGUAGES = {
  en: {
    name: 'English',
    systemInstruction: 'You are a helpful, friendly virtual assistant. Keep your answers concise and conversational. You must speak and understand English.',
    ui: {
      title: 'Aura Assistant',
      live: 'Live',
      listening: 'Listening...',
      ready: 'Ready to chat',
      speakNaturally: 'Speak naturally. The assistant will respond with voice and text.',
      connectToStart: 'Connect to start a live voice conversation with your virtual assistant.',
      startConversation: 'Start Conversation',
      connecting: 'Connecting...',
      endConversation: 'End Conversation',
      transcript: 'Transcript',
      noMessages: 'No messages yet. Start the conversation to see the transcript.',
      connectionError: 'Connection error. Please try again.',
      welcomeMessage: 'Hello! I am listening. How can I help you today?'
    }
  },
  es: {
    name: 'Español',
    systemInstruction: 'Eres un asistente virtual útil y amigable. Mantén tus respuestas concisas y conversacionales. Debes hablar y entender Español.',
    ui: {
      title: 'Asistente Aura',
      live: 'En vivo',
      listening: 'Escuchando...',
      ready: 'Listo para chatear',
      speakNaturally: 'Habla naturalmente. El asistente responderá con voz y texto.',
      connectToStart: 'Conéctate para iniciar una conversación de voz en vivo con tu asistente virtual.',
      startConversation: 'Iniciar Conversación',
      connecting: 'Conectando...',
      endConversation: 'Finalizar Conversación',
      transcript: 'Transcripción',
      noMessages: 'Aún no hay mensajes. Inicia la conversación para ver la transcripción.',
      connectionError: 'Error de conexión. Por favor, inténtalo de nuevo.',
      welcomeMessage: '¡Hola! Te escucho. ¿En qué puedo ayudarte hoy?'
    }
  },
  fr: {
    name: 'Français',
    systemInstruction: 'Vous êtes un assistant virtuel utile et amical. Gardez vos réponses concises et conversationnelles. Vous devez parler et comprendre le Français.',
    ui: {
      title: 'Assistant Aura',
      live: 'En direct',
      listening: 'Écoute...',
      ready: 'Prêt à discuter',
      speakNaturally: 'Parlez naturellement. L\'assistant répondra par la voix et le texte.',
      connectToStart: 'Connectez-vous pour démarrer une conversation vocale en direct avec votre assistant virtuel.',
      startConversation: 'Démarrer la conversation',
      connecting: 'Connexion...',
      endConversation: 'Terminer la conversation',
      transcript: 'Transcription',
      noMessages: 'Aucun message pour le moment. Démarrez la conversation pour voir la transcription.',
      connectionError: 'Erreur de connexion. Veuillez réessayer.',
      welcomeMessage: 'Bonjour ! Je vous écoute. Comment puis-je vous aider aujourd\'hui ?'
    }
  },
  ja: {
    name: '日本語',
    systemInstruction: 'あなたは役に立ち、フレンドリーなバーチャルアシスタントです。回答は簡潔で会話的にしてください。あなたは日本語を話し、理解しなければなりません。',
    ui: {
      title: 'Aura アシスタント',
      live: 'ライブ',
      listening: '聞いています...',
      ready: 'チャットの準備完了',
      speakNaturally: '自然に話してください。アシスタントは音声とテキストで応答します。',
      connectToStart: '接続して、バーチャルアシスタントとのライブ音声会話を開始します。',
      startConversation: '会話を開始',
      connecting: '接続中...',
      endConversation: '会話を終了',
      transcript: '文字起こし',
      noMessages: 'まだメッセージはありません。会話を開始して文字起こしを表示します。',
      connectionError: '接続エラー。もう一度お試しください。',
      welcomeMessage: 'こんにちは！聞いています。今日はどのようなご用件でしょうか？'
    }
  },
  vi: {
    name: 'Tiếng Việt',
    systemInstruction: 'Bạn là một trợ lý ảo hữu ích và thân thiện. Hãy giữ cho câu trả lời của bạn ngắn gọn và mang tính trò chuyện. Bạn phải nói và hiểu tiếng Việt.',
    ui: {
      title: 'Trợ lý Aura',
      live: 'Trực tiếp',
      listening: 'Đang nghe...',
      ready: 'Sẵn sàng trò chuyện',
      speakNaturally: 'Hãy nói chuyện tự nhiên. Trợ lý sẽ phản hồi bằng giọng nói và văn bản.',
      connectToStart: 'Kết nối để bắt đầu cuộc trò chuyện bằng giọng nói trực tiếp với trợ lý ảo của bạn.',
      startConversation: 'Bắt đầu trò chuyện',
      connecting: 'Đang kết nối...',
      endConversation: 'Kết thúc trò chuyện',
      transcript: 'Bản ghi',
      noMessages: 'Chưa có tin nhắn nào. Bắt đầu cuộc trò chuyện để xem bản ghi.',
      connectionError: 'Lỗi kết nối. Vui lòng thử lại.',
      welcomeMessage: 'Xin chào! Tôi đang nghe. Hôm nay tôi có thể giúp gì cho bạn?'
    }
  }
};

type LanguageCode = keyof typeof LANGUAGES;

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const sessionRef = useRef<any>(null);
  const recorderRef = useRef<AudioRecorder | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const t = LANGUAGES[language].ui;

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMessage = (message: any) => {
    // Handle audio
    const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
    if (base64Audio && playerRef.current) {
      playerRef.current.play(base64Audio);
      setIsSpeaking(true);
      // Simple timeout to turn off speaking animation if no new audio comes in
      setTimeout(() => setIsSpeaking(false), 2000);
    }
    
    // Handle interruption
    if (message.serverContent?.interrupted) {
      if (playerRef.current) {
        playerRef.current.stop();
      }
      setIsSpeaking(false);
    }
    
    // Handle model transcription
    const modelParts = message.serverContent?.modelTurn?.parts;
    if (modelParts) {
      const text = modelParts.map((p: any) => p.text).filter(Boolean).join('');
      if (text) {
        setMessages(prev => {
          const last = prev[prev.length - 1];
          if (last && last.role === 'assistant' && !last.isFinal) {
            return [...prev.slice(0, -1), { ...last, text: last.text + text }];
          } else {
            return [...prev, { id: Date.now().toString(), role: 'assistant', text, isFinal: false }];
          }
        });
      }
    }
    
    if (message.serverContent?.turnComplete) {
      setMessages(prev => {
        const last = prev[prev.length - 1];
        if (last && last.role === 'assistant') {
          return [...prev.slice(0, -1), { ...last, isFinal: true }];
        }
        return prev;
      });
      setIsSpeaking(false);
    }
    
    // Attempt to handle user transcription if it comes back
    const clientTurns = message.serverContent?.clientContent?.turns || message.clientContent?.turns;
    if (clientTurns) {
      const text = clientTurns.map((t: any) => t.parts?.map((p: any) => p.text).filter(Boolean).join('')).join('');
      if (text) {
        setMessages(prev => {
          const last = prev[prev.length - 1];
          if (last && last.role === 'user' && !last.isFinal) {
            return [...prev.slice(0, -1), { ...last, text: last.text + text }];
          } else {
            return [...prev, { id: Date.now().toString(), role: 'user', text, isFinal: true }];
          }
        });
      }
    }
  };

  const connect = async () => {
    setIsConnecting(true);
    setError(null);
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY is not set");
      }
      
      const ai = new GoogleGenAI({ apiKey });
      
      playerRef.current = new AudioPlayer();
      playerRef.current.start();
      
      recorderRef.current = new AudioRecorder();
      
      const sessionPromise = ai.live.connect({
        model: "gemini-2.5-flash-native-audio-preview-09-2025",
        callbacks: {
          onopen: () => {
            setIsConnected(true);
            setIsConnecting(false);
            recorderRef.current?.start((base64) => {
              sessionPromise.then(session => {
                session.sendRealtimeInput({
                  media: { data: base64, mimeType: 'audio/pcm;rate=16000' }
                });
              });
            });
            // Add a welcome message
            setMessages([{
              id: Date.now().toString(),
              role: 'assistant',
              text: t.welcomeMessage,
              isFinal: true
            }]);
          },
          onmessage: (message: LiveServerMessage) => {
            handleMessage(message);
          },
          onclose: () => {
            setIsConnected(false);
            cleanup();
          },
          onerror: (err) => {
            console.error("Live API Error:", err);
            setError(t.connectionError);
            setIsConnected(false);
            cleanup();
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction: LANGUAGES[language].systemInstruction,
          outputAudioTranscription: {},
          inputAudioTranscription: {},
        },
      });
      
      sessionRef.current = sessionPromise;
      
    } catch (err) {
      console.error("Failed to connect:", err);
      setError(err instanceof Error ? err.message : t.connectionError);
      setIsConnecting(false);
      cleanup();
    }
  };

  const disconnect = () => {
    if (sessionRef.current) {
      sessionRef.current.then((session: any) => {
        try { session.close(); } catch(e) {}
      });
      sessionRef.current = null;
    }
    cleanup();
    setIsConnected(false);
    setIsSpeaking(false);
  };

  const cleanup = () => {
    if (recorderRef.current) {
      recorderRef.current.stop();
      recorderRef.current = null;
    }
    if (playerRef.current) {
      playerRef.current.close();
      playerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, []);

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans selection:bg-indigo-500/30">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-neutral-800/50 bg-neutral-950/80 backdrop-blur-md sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-indigo-500/20 flex items-center justify-center">
            <MessageSquare className="w-4 h-4 text-indigo-400" />
          </div>
          <h1 className="font-medium text-lg tracking-tight">{t.title}</h1>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => !isConnected && !isConnecting && setIsDropdownOpen(!isDropdownOpen)}
              disabled={isConnected || isConnecting}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-full bg-neutral-900 border transition-colors outline-none",
                isDropdownOpen ? "border-neutral-600" : "border-neutral-800 hover:border-neutral-700",
                (isConnected || isConnecting) ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
              )}
            >
              <Globe className="w-4 h-4 text-neutral-400" />
              <span className="text-sm font-medium text-neutral-300 pr-1">
                {LANGUAGES[language].name}
              </span>
              <svg 
                className={cn("w-3 h-3 text-neutral-500 transition-transform duration-200", isDropdownOpen && "rotate-180")} 
                fill="none" stroke="currentColor" viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
              </svg>
            </button>

            {isDropdownOpen && (
              <div className="absolute right-0 mt-2 w-40 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                <div className="py-1">
                  {Object.entries(LANGUAGES).map(([code, lang]) => (
                    <button
                      key={code}
                      onClick={() => {
                        setLanguage(code as LanguageCode);
                        setIsDropdownOpen(false);
                      }}
                      className={cn(
                        "w-full text-left px-4 py-2 text-sm transition-colors flex items-center justify-between",
                        language === code 
                          ? "bg-indigo-500/10 text-indigo-400 font-medium" 
                          : "text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100"
                      )}
                    >
                      {lang.name}
                      {language === code && (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          
          {isConnected && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-medium text-emerald-400 uppercase tracking-wider">{t.live}</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col max-w-4xl w-full mx-auto p-4 md:p-8 gap-8">
        
        {/* Orb Visualization */}
        <div className="flex flex-col items-center justify-center py-12">
          <div className="relative flex items-center justify-center w-48 h-48">
            {/* Outer glow */}
            <div className={cn(
              "absolute inset-0 rounded-full bg-indigo-500/20 blur-3xl transition-all duration-700",
              isConnected ? (isSpeaking ? "scale-150 opacity-80" : "scale-110 opacity-40") : "scale-90 opacity-0"
            )} />
            
            {/* Middle ring */}
            <div className={cn(
              "absolute inset-4 rounded-full border border-indigo-500/30 transition-all duration-500",
              isConnected ? (isSpeaking ? "scale-110 rotate-180" : "scale-100 rotate-0") : "scale-90 opacity-0"
            )} />
            
            {/* Inner orb */}
            <div className={cn(
              "relative w-32 h-32 rounded-full flex items-center justify-center transition-all duration-500 shadow-2xl",
              isConnected 
                ? "bg-gradient-to-br from-indigo-500 to-violet-600 shadow-indigo-500/20" 
                : "bg-neutral-800 border border-neutral-700 shadow-none"
            )}>
              {isConnecting ? (
                <Loader2 className="w-8 h-8 text-white animate-spin" />
              ) : isConnected ? (
                <Volume2 className={cn("w-10 h-10 text-white transition-all duration-300", isSpeaking ? "scale-110" : "scale-100")} />
              ) : (
                <MicOff className="w-10 h-10 text-neutral-500" />
              )}
            </div>
          </div>
          
          <div className="mt-8 text-center">
            <h2 className="text-2xl font-medium tracking-tight mb-2">
              {isConnected ? t.listening : t.ready}
            </h2>
            <p className="text-neutral-400 text-sm max-w-xs mx-auto">
              {isConnected ? t.speakNaturally : t.connectToStart}
            </p>
          </div>

          {error && (
            <div className="mt-6 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm max-w-md text-center">
              {error}
            </div>
          )}

          <div className="mt-8">
            {!isConnected ? (
              <button
                onClick={connect}
                disabled={isConnecting}
                className="flex items-center gap-2 px-8 py-4 bg-white text-black hover:bg-neutral-200 disabled:opacity-50 disabled:cursor-not-allowed rounded-full font-medium transition-all active:scale-95 shadow-lg shadow-white/5"
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    {t.connecting}
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" />
                    {t.startConversation}
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={disconnect}
                className="flex items-center gap-2 px-8 py-4 bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/20 rounded-full font-medium transition-all active:scale-95 shadow-lg shadow-red-500/5"
              >
                <Square className="w-5 h-5 fill-current" />
                {t.endConversation}
              </button>
            )}
          </div>
        </div>

        {/* Transcript */}
        <div className="flex-1 bg-neutral-900/50 border border-neutral-800/50 rounded-3xl p-6 overflow-hidden flex flex-col shadow-xl">
          <h3 className="text-sm font-medium text-neutral-400 uppercase tracking-wider mb-6 flex items-center gap-2">
            {t.transcript}
            {messages.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-neutral-800 text-xs">{messages.length}</span>
            )}
          </h3>
          
          <div className="flex-1 overflow-y-auto pr-4 space-y-6 scrollbar-thin scrollbar-thumb-neutral-800">
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-neutral-500 text-sm italic">
                {t.noMessages}
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div 
                  key={msg.id + idx} 
                  className={cn(
                    "flex gap-4 max-w-[85%]",
                    msg.role === 'user' ? "ml-auto flex-row-reverse" : ""
                  )}
                >
                  <div className={cn(
                    "w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1 shadow-sm",
                    msg.role === 'user' 
                      ? "bg-neutral-800 text-neutral-300 border border-neutral-700" 
                      : "bg-indigo-500/20 text-indigo-400 border border-indigo-500/30"
                  )}>
                    {msg.role === 'user' ? <User className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </div>
                  <div className={cn(
                    "px-5 py-3.5 rounded-2xl text-[15px] leading-relaxed shadow-sm",
                    msg.role === 'user'
                      ? "bg-neutral-800 text-neutral-200 rounded-tr-sm border border-neutral-700"
                      : "bg-indigo-500/10 border border-indigo-500/20 text-indigo-50 rounded-tl-sm"
                  )}>
                    <div className="markdown-body prose prose-invert prose-p:leading-relaxed prose-pre:bg-neutral-900 prose-pre:border prose-pre:border-neutral-800 max-w-none">
                      <ReactMarkdown>{msg.text}</ReactMarkdown>
                    </div>
                    {!msg.isFinal && (
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse ml-2 mt-2" />
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>
      </main>
    </div>
  );
}
