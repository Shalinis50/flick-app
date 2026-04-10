import React, { useState, useEffect, useRef } from 'react';
import { db } from '../lib/firebase';
import { collection, query, where, orderBy, onSnapshot, addDoc, serverTimestamp, doc, updateDoc, getDocs } from 'firebase/firestore';
import { useAuth } from '../App';
import { Send, Phone, Video, Image as ImageIcon, X, MessageCircle, Plus, Search, Users, MoreVertical } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import CallScreen from '../components/CallScreen';
import { handleFirestoreError, OperationType } from '../lib/errorHandlers';
import clsx from 'clsx';

interface Chat {
  id: string;
  participants: string[];
  lastMessage?: string;
  updatedAt: any;
  type: 'direct' | 'group';
  name?: string;
}

interface Message {
  id: string;
  senderId: string;
  text: string;
  imageUrl?: string;
  createdAt: any;
}

const QUICK_REPLIES = ["Same here", "Tell me more", "Why?"];

export default function Messages() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCall, setShowCall] = useState<null | 'voice' | 'video'>(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatEmail, setNewChatEmail] = useState('');
  const { user } = useAuth();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'chats'), 
      where('participants', 'array-contains', user.uid), 
      orderBy('updatedAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setChats(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Chat)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'chats'));
    return unsubscribe;
  }, [user]);

  useEffect(() => {
    if (!selectedChat) return;
    const q = query(
      collection(db, 'chats', selectedChat.id, 'messages'), 
      orderBy('createdAt', 'asc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Message)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, `chats/${selectedChat.id}/messages`));
    return unsubscribe;
  }, [selectedChat]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e?: React.FormEvent, textOverride?: string) => {
    e?.preventDefault();
    const text = textOverride || newMessage;
    if (!text.trim() || !selectedChat || !user) return;

    const messageData = {
      chatId: selectedChat.id,
      senderId: user.uid,
      text: text,
      createdAt: serverTimestamp()
    };

    if (!textOverride) setNewMessage('');
    
    try {
      await addDoc(collection(db, 'chats', selectedChat.id, 'messages'), messageData);
      await updateDoc(doc(db, 'chats', selectedChat.id), {
        lastMessage: text,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `chats/${selectedChat.id}/messages`);
    }
  };

  const startNewChat = async () => {
    if (!newChatEmail.trim() || !user) return;
    try {
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', newChatEmail.trim()));
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) {
        alert("User not found!");
        return;
      }

      const targetUser = snapshot.docs[0].data();
      if (targetUser.uid === user.uid) {
        alert("You can't chat with yourself!");
        return;
      }

      const existingChat = chats.find(c => c.type === 'direct' && c.participants.includes(targetUser.uid));
      if (existingChat) {
        setSelectedChat(existingChat);
        setShowNewChat(false);
        return;
      }

      const newChatRef = await addDoc(collection(db, 'chats'), {
        participants: [user.uid, targetUser.uid],
        type: 'direct',
        updatedAt: serverTimestamp(),
        lastMessage: 'Started a conversation'
      });

      setSelectedChat({ 
        id: newChatRef.id, 
        participants: [user.uid, targetUser.uid], 
        type: 'direct', 
        updatedAt: new Date() 
      });
      setShowNewChat(false);
      setNewChatEmail('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'chats');
    }
  };

  const getChatName = (chat: Chat) => {
    if (chat.type === 'group') return chat.name || 'Group Chat';
    return 'Direct Message'; 
  };

  return (
    <div className="flex h-[calc(100vh-64px)] bg-black overflow-hidden">
      {/* Sidebar */}
      <div className={clsx(
        "w-full md:w-80 border-r border-zinc-900 flex flex-col",
        selectedChat ? "hidden md:flex" : "flex"
      )}>
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-black italic uppercase tracking-tighter">MESSAGES</h1>
            <button 
              onClick={() => setShowNewChat(true)}
              className="p-2 bg-white text-black rounded-full hover:scale-110 transition-transform"
            >
              <Plus size={20} />
            </button>
          </div>
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={18} />
            <input 
              type="text"
              placeholder="SEARCH..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl pl-12 pr-4 py-3 text-sm focus:outline-none focus:border-white transition-colors font-bold uppercase tracking-widest"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-24 no-scrollbar">
          {chats.map(chat => (
            <button
              key={chat.id}
              onClick={() => setSelectedChat(chat)}
              className={clsx(
                "w-full p-4 rounded-3xl flex items-center gap-4 transition-all mb-2",
                selectedChat?.id === chat.id ? "bg-zinc-900 border border-white/10" : "hover:bg-zinc-900/50"
              )}
            >
              <div className="relative">
                <div className="w-14 h-14 rounded-2xl bg-zinc-800 flex items-center justify-center border border-white/5">
                  {chat.type === 'group' ? <Users size={24} /> : <div className="w-full h-full rounded-2xl bg-gradient-to-br from-zinc-700 to-zinc-900" />}
                </div>
                <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 border-2 border-black rounded-full" />
              </div>
              <div className="flex-1 text-left overflow-hidden">
                <div className="flex justify-between items-center mb-1">
                  <span className="font-black text-sm uppercase tracking-widest italic truncate">
                    {getChatName(chat)}
                  </span>
                  <span className="text-[10px] font-bold text-zinc-600">12:45</span>
                </div>
                <p className="text-xs text-zinc-500 truncate font-medium">{chat.lastMessage || 'No messages yet'}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Chat Area */}
      <div className={clsx(
        "flex-1 flex flex-col bg-zinc-950",
        !selectedChat ? "hidden md:flex items-center justify-center text-zinc-500" : "flex"
      )}>
        {selectedChat ? (
          <>
            <div className="p-4 border-b border-zinc-900 flex items-center justify-between bg-black/50 backdrop-blur-md sticky top-0 z-10">
              <div className="flex items-center gap-3">
                <button onClick={() => setSelectedChat(null)} className="md:hidden p-2 -ml-2">
                  <X size={20} />
                </button>
                <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center border border-white/5">
                  {selectedChat.type === 'group' ? <Users size={20} /> : <div className="w-full h-full rounded-xl bg-gradient-to-br from-zinc-700 to-zinc-900" />}
                </div>
                <div>
                  <h2 className="font-black text-sm uppercase tracking-widest italic">{getChatName(selectedChat)}</h2>
                  <p className="text-[10px] font-black text-green-500 uppercase tracking-widest">Online</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setShowCall('voice')} className="p-2 hover:bg-zinc-900 rounded-full transition-colors">
                  <Phone size={20} />
                </button>
                <button onClick={() => setShowCall('video')} className="p-2 hover:bg-zinc-900 rounded-full transition-colors">
                  <Video size={20} />
                </button>
                <button className="p-2 hover:bg-zinc-900 rounded-full transition-colors">
                  <MoreVertical size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 no-scrollbar">
              {messages.map((msg) => {
                const isMe = msg.senderId === user?.uid;
                return (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    key={msg.id}
                    className={clsx(
                      "flex flex-col max-w-[80%]",
                      isMe ? "ml-auto items-end" : "items-start"
                    )}
                  >
                    <div className={clsx(
                      "px-6 py-4 rounded-[2rem] text-sm font-medium leading-relaxed shadow-xl",
                      isMe ? "bg-white text-black rounded-tr-none" : "bg-zinc-900 text-white rounded-tl-none border border-white/5"
                    )}>
                      {msg.text}
                    </div>
                    <span className="text-[10px] font-black text-zinc-600 mt-2 uppercase tracking-widest">
                      {isMe ? 'Sent' : 'Received'} • 12:46
                    </span>
                  </motion.div>
                );
              })}
              <div ref={scrollRef} />
            </div>

            {/* Quick Replies */}
            <div className="px-4 py-2 flex gap-2 overflow-x-auto no-scrollbar bg-black/50">
              {QUICK_REPLIES.map(reply => (
                <button
                  key={reply}
                  onClick={() => handleSendMessage(undefined, reply)}
                  className="px-4 py-2 bg-zinc-900 border border-zinc-800 rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-white hover:text-black transition-all whitespace-nowrap"
                >
                  {reply}
                </button>
              ))}
            </div>

            <form onSubmit={handleSendMessage} className="p-4 border-t border-zinc-900 flex items-center gap-3 bg-black">
              <button type="button" className="p-2 text-zinc-500 hover:text-white transition-colors">
                <ImageIcon size={20} />
              </button>
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="TYPE A MESSAGE..."
                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-full px-6 py-3 text-sm focus:outline-none focus:border-white transition-colors font-bold uppercase tracking-widest"
              />
              <button 
                type="submit" 
                disabled={!newMessage.trim()}
                className="p-3 bg-white text-black rounded-full hover:bg-zinc-200 transition-colors disabled:opacity-50"
              >
                <Send size={20} />
              </button>
            </form>
          </>
        ) : (
          <div className="text-center space-y-4">
            <div className="w-24 h-24 bg-zinc-900 rounded-[2.5rem] flex items-center justify-center mx-auto border border-white/5">
              <MessageCircle size={48} className="opacity-20" />
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-black italic uppercase tracking-tighter">SELECT A CHAT</h3>
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Start vibing with your friends</p>
            </div>
          </div>
        )}
      </div>

      {/* New Chat Modal */}
      <AnimatePresence>
        {showNewChat && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/90 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-[2.5rem] p-8 space-y-6"
            >
              <h3 className="text-2xl font-black italic text-center uppercase tracking-tighter">START NEW CHAT</h3>
              <div className="space-y-4">
                <input 
                  type="email"
                  placeholder="USER EMAIL..."
                  value={newChatEmail}
                  onChange={(e) => setNewChatEmail(e.target.value)}
                  className="w-full bg-black border border-zinc-800 rounded-2xl px-6 py-4 text-sm focus:outline-none focus:border-white transition-colors font-bold uppercase tracking-widest"
                />
                <div className="grid grid-cols-2 gap-4">
                  <button 
                    onClick={() => setShowNewChat(false)}
                    className="py-4 rounded-2xl bg-zinc-800 font-bold hover:bg-zinc-700 transition-colors uppercase tracking-widest text-xs"
                  >
                    CANCEL
                  </button>
                  <button 
                    onClick={startNewChat}
                    className="py-4 rounded-2xl bg-white text-black font-bold hover:bg-zinc-200 transition-colors uppercase tracking-widest text-xs"
                  >
                    START
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Call Screen */}
      <AnimatePresence>
        {showCall && (
          <CallScreen 
            type={showCall} 
            onClose={() => setShowCall(null)} 
            callerName={selectedChat ? getChatName(selectedChat) : 'Unknown'}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
