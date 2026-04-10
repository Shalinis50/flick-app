import React, { useState, useEffect } from 'react';
import { PhoneOff, Mic, MicOff, Video, VideoOff, Volume2, VolumeX, User as UserIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import clsx from 'clsx';

interface CallScreenProps {
  type: 'voice' | 'video';
  callerName: string;
  onClose: () => void;
}

export default function CallScreen({ type, callerName, onClose }: CallScreenProps) {
  const [status, setStatus] = useState<'connecting' | 'connected'>('connecting');
  const [timer, setTimer] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(type === 'voice');
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);

  useEffect(() => {
    const connectTimeout = setTimeout(() => setStatus('connected'), 2000);
    return () => clearTimeout(connectTimeout);
  }, []);

  useEffect(() => {
    let interval: any;
    if (status === 'connected') {
      interval = setInterval(() => setTimer(prev => prev + 1), 1000);
    }
    return () => clearInterval(interval);
  }, [status]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] bg-black flex flex-col items-center justify-between p-12"
    >
      {/* Background Video/Avatar */}
      <div className="absolute inset-0 z-0 opacity-40">
        {type === 'video' && !isVideoOff ? (
          <div className="w-full h-full bg-zinc-900 flex items-center justify-center">
            <Video size={120} className="text-zinc-800 animate-pulse" />
          </div>
        ) : (
          <div className="w-full h-full bg-gradient-to-b from-zinc-800 to-black" />
        )}
      </div>

      {/* Caller Info */}
      <div className="relative z-10 text-center space-y-4 pt-20">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="w-32 h-32 rounded-[2.5rem] bg-zinc-800 border-4 border-white/10 mx-auto flex items-center justify-center overflow-hidden shadow-2xl"
        >
          <UserIcon size={64} className="text-zinc-600" />
        </motion.div>
        <div className="space-y-1">
          <h2 className="text-4xl font-black italic uppercase tracking-tighter">{callerName}</h2>
          <p className="text-xs font-black uppercase tracking-[0.3em] text-zinc-500">
            {status === 'connecting' ? 'CONNECTING...' : formatTime(timer)}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="relative z-10 w-full max-w-sm grid grid-cols-4 gap-4 pb-12">
        <button 
          onClick={() => setIsMuted(!isMuted)}
          className={clsx(
            "aspect-square rounded-3xl flex items-center justify-center transition-all",
            isMuted ? "bg-white text-black" : "bg-zinc-900 text-white hover:bg-zinc-800"
          )}
        >
          {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
        </button>
        
        {type === 'video' && (
          <button 
            onClick={() => setIsVideoOff(!isVideoOff)}
            className={clsx(
              "aspect-square rounded-3xl flex items-center justify-center transition-all",
              isVideoOff ? "bg-white text-black" : "bg-zinc-900 text-white hover:bg-zinc-800"
            )}
          >
            {isVideoOff ? <VideoOff size={24} /> : <Video size={24} />}
          </button>
        )}

        <button 
          onClick={() => setIsSpeakerOn(!isSpeakerOn)}
          className={clsx(
            "aspect-square rounded-3xl flex items-center justify-center transition-all",
            !isSpeakerOn ? "bg-white text-black" : "bg-zinc-900 text-white hover:bg-zinc-800"
          )}
        >
          {isSpeakerOn ? <Volume2 size={24} /> : <VolumeX size={24} />}
        </button>

        <button 
          onClick={onClose}
          className="aspect-square rounded-3xl bg-red-500 text-white flex items-center justify-center hover:bg-red-600 transition-all shadow-xl shadow-red-500/20"
        >
          <PhoneOff size={24} />
        </button>
      </div>
    </motion.div>
  );
}
