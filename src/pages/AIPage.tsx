import React, { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { getAssistantResponse, analyzeImage } from '../lib/gemini';
import { Sparkles, Search, Send, Image as ImageIcon, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function AIPage() {
  const [activeTab, setActiveTab] = useState<'assistant' | 'search'>('assistant');
  const [prompt, setPrompt] = useState('');
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'model', parts: { text: string }[] }[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchResult, setSearchResult] = useState<string | null>(null);
  const [searchImage, setSearchImage] = useState<string | null>(null);
  const [searchImageBase64, setSearchImageBase64] = useState<string | null>(null);
  const [searchImageType, setSearchImageType] = useState<string | null>(null);
  const [tapPosition, setTapPosition] = useState<{ x: number, y: number } | null>(null);

  const handleSend = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    const userMsg = { role: 'user' as const, parts: [{ text: prompt }] };
    setChatHistory(prev => [...prev, userMsg]);
    setPrompt('');

    try {
      const response = await getAssistantResponse(prompt, chatHistory);
      setChatHistory(prev => [...prev, { role: 'model' as const, parts: [{ text: response || '' }] }]);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(',')[1];
      setSearchImage(reader.result as string);
      setSearchImageBase64(base64);
      setSearchImageType(file.type);
      setLoading(true);
      setSearchResult(null);
      setTapPosition(null);
      try {
        const result = await analyzeImage(base64, file.type);
        setSearchResult(result || 'No objects detected.');
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    reader.readAsDataURL(file);
  }, []);

  const handleTapToSearch = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!searchImageBase64 || !searchImageType || loading) return;
    
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    
    setTapPosition({ x, y });
    setLoading(true);
    setSearchResult(null);
    
    try {
      const prompt = `I am tapping on this image at coordinates (x: ${x.toFixed(1)}%, y: ${y.toFixed(1)}%). What object is likely at this location? Give a very short answer.`;
      const result = await analyzeImage(searchImageBase64, searchImageType, prompt);
      setSearchResult(`Detected at tap: ${result}`);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const { getRootProps, getInputProps } = useDropzone({
    onDrop,
    accept: { 'image/*': [] },
    multiple: false
  } as any);

  return (
    <div className="max-w-4xl mx-auto p-6 flex flex-col h-[calc(100vh-64px)]">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-black italic flex items-center gap-2">
          FLICK AI <Sparkles className="text-yellow-400" />
        </h1>
        <div className="flex bg-zinc-900 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('assistant')}
            className={clsx("px-4 py-2 rounded-lg text-sm font-bold transition-all", activeTab === 'assistant' ? "bg-white text-black shadow-lg" : "text-zinc-500")}
          >
            Assistant
          </button>
          <button
            onClick={() => setActiveTab('search')}
            className={clsx("px-4 py-2 rounded-lg text-sm font-bold transition-all", activeTab === 'search' ? "bg-white text-black shadow-lg" : "text-zinc-500")}
          >
            Image Search
          </button>
        </div>
      </div>

      {activeTab === 'assistant' ? (
        <div className="flex-1 flex flex-col bg-zinc-900/50 rounded-3xl border border-zinc-800 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {chatHistory.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 text-zinc-500">
                <Sparkles size={48} className="opacity-20" />
                <p>I'm your Flick Assistant.<br />Ask me for captions, starters, or help!</p>
              </div>
            )}
            {chatHistory.map((msg, i) => (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                key={i}
                className={clsx("flex", msg.role === 'user' ? "justify-end" : "justify-start")}
              >
                <div className={clsx(
                  "max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed",
                  msg.role === 'user' ? "bg-white text-black rounded-tr-none" : "bg-zinc-800 text-white rounded-tl-none"
                )}>
                  {msg.parts[0].text}
                </div>
              </motion.div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-zinc-800 p-4 rounded-2xl rounded-tl-none">
                  <Loader2 className="animate-spin" size={16} />
                </div>
              </div>
            )}
          </div>
          <div className="p-4 border-t border-zinc-800 flex gap-3">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Ask anything..."
              className="flex-1 bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3 focus:outline-none focus:border-white transition-colors"
            />
            <button
              onClick={handleSend}
              disabled={loading}
              className="bg-white text-black p-3 rounded-2xl hover:bg-zinc-200 transition-colors disabled:opacity-50"
            >
              <Send size={20} />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-8">
          <div 
            {...getRootProps()} 
            className="border-2 border-dashed border-zinc-800 rounded-3xl p-12 flex flex-col items-center justify-center gap-4 hover:border-zinc-600 transition-colors cursor-pointer bg-zinc-900/30"
          >
            <input {...getInputProps()} />
            <div className="bg-zinc-900 p-4 rounded-full">
              <ImageIcon size={32} className="text-zinc-400" />
            </div>
            <div className="text-center">
              <p className="font-bold">Upload image to search</p>
              <p className="text-sm text-zinc-500">AI will detect objects and places</p>
            </div>
          </div>

          <AnimatePresence>
            {(searchImage || loading) && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid md:grid-cols-2 gap-8"
              >
                <div className="space-y-4">
                  <div 
                    onClick={handleTapToSearch}
                    className="aspect-square rounded-[2.5rem] overflow-hidden bg-zinc-900 border border-zinc-800 relative cursor-crosshair group shadow-2xl"
                  >
                    {searchImage && <img src={searchImage} className="w-full h-full object-cover transition-transform group-hover:scale-105" alt="Search" />}
                    {tapPosition && (
                      <motion.div 
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="absolute w-8 h-8 border-2 border-white rounded-full bg-white/20 backdrop-blur-sm pointer-events-none"
                        style={{ left: `${tapPosition.x}%`, top: `${tapPosition.y}%`, transform: 'translate(-50%, -50%)' }}
                      />
                    )}
                    <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <p className="text-[10px] font-black uppercase tracking-widest bg-black/60 px-4 py-2 rounded-full backdrop-blur-md">Tap to identify object</p>
                    </div>
                  </div>
                  <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest text-center">Tap anywhere on the image to search</p>
                </div>

                <div className="bg-zinc-900 rounded-[2.5rem] p-10 border border-zinc-800 flex flex-col justify-center relative overflow-hidden shadow-2xl">
                  <div className="absolute top-0 right-0 p-8 opacity-5">
                    <Search size={120} />
                  </div>
                  <h3 className="text-zinc-500 uppercase tracking-[0.3em] text-[10px] font-black mb-6 flex items-center gap-2">
                    <Search size={14} /> AI ANALYSIS
                  </h3>
                  {loading ? (
                    <div className="flex items-center gap-4 text-white font-black italic text-xl">
                      <Loader2 className="animate-spin" size={24} /> ANALYZING...
                    </div>
                  ) : (
                    <div className="space-y-6 relative z-10">
                      <p className="text-3xl font-black italic uppercase tracking-tighter leading-tight">{searchResult}</p>
                      <div className="h-[1px] w-12 bg-white/20" />
                      <p className="text-[10px] text-zinc-500 font-black uppercase tracking-widest">Powered by Gemini Vision 1.5</p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function clsx(...classes: any[]) {
  return classes.filter(Boolean).join(' ');
}
