import { useState, useCallback, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { storage, db } from '../lib/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../App';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Upload as UploadIcon, X, Mic, Square, Trash2, AlertCircle } from 'lucide-react';
import { getAssistantResponse } from '../lib/gemini';
import { motion, AnimatePresence } from 'motion/react';
import clsx from 'clsx';
import { handleFirestoreError, OperationType } from '../lib/errorHandlers';

const MOODS = ['Calm', 'Deep', 'Chaos', 'Funny'];
const TONES = ['Funny', 'Deep', 'Aesthetic', 'Minimal'];
const BANNED_KEYWORDS = ['spam', 'hate', 'violence', 'scam'];

export default function Upload() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [mood, setMood] = useState('Calm');
  const [tone, setTone] = useState('Aesthetic');
  const [isEphemeral, setIsEphemeral] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Voice Recording
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorder = useRef<MediaRecorder | null>(null);

  const { user } = useAuth();
  const navigate = useNavigate();

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder.current = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mediaRecorder.current.ondataavailable = (e) => chunks.push(e.data);
      mediaRecorder.current.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
      };
      mediaRecorder.current.start();
      setIsRecording(true);
      setTimeout(() => stopRecording(), 15000); // 15s limit
    } catch (err) {
      console.error(err);
    }
  };

  const stopRecording = () => {
    if (mediaRecorder.current && isRecording) {
      mediaRecorder.current.stop();
      setIsRecording(false);
    }
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const selectedFile = acceptedFiles[0];
    setFile(selectedFile);
    setPreview(URL.createObjectURL(selectedFile));
    setAudioBlob(null);
    setAudioUrl(null);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': [], 'video/*': [] },
    multiple: false
  } as any);

  const generateCaption = async () => {
    setAiLoading(true);
    try {
      const prompt = `Generate a short, catchy, and trendy social media caption. 
      Tone: ${tone}. 
      Mood: ${mood}. 
      Type: ${file ? (file.type.startsWith('image') ? 'photo' : 'video') : 'voice post'}. 
      The vibe should be modern and cool.`;
      const response = await getAssistantResponse(prompt);
      setCaption(response || '');
    } catch (err) {
      console.error(err);
    } finally {
      setAiLoading(false);
    }
  };

  const handleUpload = async () => {
    if ((!file && !audioBlob && !caption.trim()) || !user) return;

    // Content Moderation
    const lowerCaption = caption.toLowerCase();
    if (BANNED_KEYWORDS.some(word => lowerCaption.includes(word))) {
      setError("Your caption contains prohibited content.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let url = '';
      let mediaType: 'image' | 'video' | 'audio' | 'text' = 'text';

      if (file) {
        const storageRef = ref(storage, `posts/${user.uid}/${Date.now()}_${file.name}`);
        await uploadBytes(storageRef, file);
        url = await getDownloadURL(storageRef);
        mediaType = file.type.startsWith('image') ? 'image' : 'video';
      } else if (audioBlob) {
        const storageRef = ref(storage, `posts/${user.uid}/${Date.now()}_voice.webm`);
        await uploadBytes(storageRef, audioBlob);
        url = await getDownloadURL(storageRef);
        mediaType = 'audio';
      } else {
        // Text only post
        mediaType = 'text';
        url = ''; // Rules require mediaUrl to be a string, so empty string is fine
      }

      const expiresAt = isEphemeral ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() : null;

      await addDoc(collection(db, 'posts'), {
        authorId: user.uid,
        authorName: user.displayName || 'Anonymous',
        authorPhoto: user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`,
        caption,
        mediaUrl: url,
        mediaType,
        mood,
        isEphemeral,
        expiresAt,
        isAnonymous,
        createdAt: serverTimestamp(),
        likesCount: 0,
        reactions: {},
        repostCount: 0
      });

      navigate('/');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'posts');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-black italic">NEW FLICK</h1>

      {error && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-red-500/10 border border-red-500/20 p-4 rounded-2xl flex items-center gap-3 text-red-500"
        >
          <AlertCircle size={20} />
          <p className="text-xs font-bold uppercase tracking-widest">{error}</p>
        </motion.div>
      )}

      {!preview && !audioUrl ? (
        <div className="space-y-6">
          <div 
            {...getRootProps()} 
            className={`border-2 border-dashed rounded-[2.5rem] p-12 flex flex-col items-center justify-center gap-4 transition-all cursor-pointer ${
              isDragActive ? 'border-white bg-zinc-900 scale-[0.98]' : 'border-zinc-800 hover:border-zinc-700 bg-zinc-900/50'
            }`}
          >
            <input {...getInputProps()} />
            <div className="bg-zinc-900 p-5 rounded-full border border-white/5">
              <UploadIcon size={32} className="text-zinc-400" />
            </div>
            <div className="text-center">
              <p className="font-black italic uppercase tracking-widest">Drop your media</p>
              <p className="text-xs text-zinc-500 mt-1 uppercase tracking-widest font-bold">Images or videos up to 50MB</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="h-[1px] flex-1 bg-zinc-900" />
            <span className="text-[10px] font-black text-zinc-600 uppercase tracking-[0.3em]">OR</span>
            <div className="h-[1px] flex-1 bg-zinc-900" />
          </div>

          <button
            onClick={isRecording ? stopRecording : startRecording}
            className={clsx(
              "w-full py-8 rounded-[2.5rem] flex flex-col items-center justify-center gap-3 transition-all border-2",
              isRecording ? "bg-red-500/10 border-red-500 animate-pulse" : "bg-zinc-900/50 border-zinc-800 hover:border-zinc-700"
            )}
          >
            <div className={clsx("p-4 rounded-full", isRecording ? "bg-red-500" : "bg-zinc-800")}>
              {isRecording ? <Square size={24} /> : <Mic size={24} />}
            </div>
            <div className="text-center">
              <p className="font-black italic uppercase tracking-widest">
                {isRecording ? 'RECORDING...' : 'VOICE POST'}
              </p>
              <p className="text-[10px] text-zinc-500 mt-1 uppercase tracking-widest font-bold">Max 15 seconds</p>
            </div>
          </button>

          <button
            onClick={() => setPreview('text-only')}
            className="w-full py-6 rounded-[2.5rem] bg-zinc-900/50 border-2 border-zinc-800 hover:border-zinc-700 transition-all flex items-center justify-center gap-3"
          >
            <Sparkles size={20} className="text-zinc-400" />
            <span className="font-black italic uppercase tracking-widest">Text Only Post</span>
          </button>
        </div>
      ) : (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-8"
        >
          <div className="relative aspect-[9/16] max-h-[400px] mx-auto bg-zinc-900 rounded-[2.5rem] overflow-hidden border border-zinc-800 shadow-2xl">
            {preview === 'text-only' ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-6 p-8 bg-gradient-to-br from-zinc-800 to-black">
                <Sparkles size={40} className="text-zinc-500" />
                <p className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500 italic">Text Flick Preview</p>
              </div>
            ) : audioUrl ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-6 p-8 bg-gradient-to-br from-zinc-800 to-black">
                <div className="w-24 h-24 bg-white/10 rounded-full flex items-center justify-center animate-pulse">
                  <Mic size={40} className="text-white" />
                </div>
                <audio src={audioUrl} controls className="w-full" />
                <p className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500 italic">Voice Flick Preview</p>
              </div>
            ) : file?.type.startsWith('video') ? (
              <video src={preview!} className="w-full h-full object-cover" controls />
            ) : (
              <img src={preview!} className="w-full h-full object-cover" alt="Preview" />
            )}
            <button 
              onClick={() => { setFile(null); setPreview(null); setAudioBlob(null); setAudioUrl(null); }}
              className="absolute top-6 right-6 bg-black/50 p-3 rounded-full backdrop-blur-md hover:bg-black/80 transition-all border border-white/10"
            >
              <X size={20} />
            </button>
          </div>

          <div className="space-y-8">
            {/* Mood & Tone Selectors */}
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 ml-2">MOOD</label>
                <div className="flex flex-wrap gap-2">
                  {MOODS.map(m => (
                    <button
                      key={m}
                      onClick={() => setMood(m)}
                      className={clsx(
                        "px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                        mood === m ? "bg-white text-black" : "bg-zinc-900 text-zinc-500 hover:text-zinc-300"
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 ml-2">AI TONE</label>
                <div className="flex flex-wrap gap-2">
                  {TONES.map(t => (
                    <button
                      key={t}
                      onClick={() => setTone(t)}
                      className={clsx(
                        "px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                        tone === t ? "bg-white text-black" : "bg-zinc-900 text-zinc-500 hover:text-zinc-300"
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Caption */}
            <div className="relative group">
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write a caption..."
                className="w-full bg-zinc-900/50 border border-zinc-800 rounded-3xl px-6 py-6 min-h-[140px] focus:outline-none focus:border-white transition-all resize-none font-medium leading-relaxed"
              />
              <button
                onClick={generateCaption}
                disabled={aiLoading}
                className="absolute bottom-6 right-6 flex items-center gap-2 bg-white text-black px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all hover:scale-105 disabled:opacity-50 shadow-xl"
              >
                <Sparkles size={14} />
                {aiLoading ? 'Thinking...' : 'AI CAPTION'}
              </button>
            </div>

            {/* Toggles */}
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => setIsEphemeral(!isEphemeral)}
                className={clsx(
                  "flex items-center justify-between px-6 py-4 rounded-2xl border transition-all",
                  isEphemeral ? "bg-white/5 border-white text-white" : "bg-zinc-900/50 border-zinc-800 text-zinc-500"
                )}
              >
                <span className="text-[10px] font-black uppercase tracking-widest">Ephemeral (24h)</span>
                <div className={clsx("w-8 h-4 rounded-full relative transition-colors", isEphemeral ? "bg-white" : "bg-zinc-700")}>
                  <div className={clsx("absolute top-1 w-2 h-2 rounded-full bg-black transition-all", isEphemeral ? "right-1" : "left-1")} />
                </div>
              </button>
              <button
                onClick={() => setIsAnonymous(!isAnonymous)}
                className={clsx(
                  "flex items-center justify-between px-6 py-4 rounded-2xl border transition-all",
                  isAnonymous ? "bg-white/5 border-white text-white" : "bg-zinc-900/50 border-zinc-800 text-zinc-500"
                )}
              >
                <span className="text-[10px] font-black uppercase tracking-widest">Anonymous</span>
                <div className={clsx("w-8 h-4 rounded-full relative transition-colors", isAnonymous ? "bg-white" : "bg-zinc-700")}>
                  <div className={clsx("absolute top-1 w-2 h-2 rounded-full bg-black transition-all", isAnonymous ? "right-1" : "left-1")} />
                </div>
              </button>
            </div>

            <button
              onClick={handleUpload}
              disabled={loading}
              className="w-full bg-white text-black font-black py-6 rounded-3xl hover:bg-zinc-200 transition-all uppercase tracking-[0.2em] shadow-2xl hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'UPLOADING...' : 'POST FLICK'}
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
