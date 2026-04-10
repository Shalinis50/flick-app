import { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import { collection, query, where, orderBy, onSnapshot, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { useAuth } from '../App';
import { motion, AnimatePresence } from 'motion/react';
import { Bell, Heart, Repeat2, MessageCircle, UserPlus, Trash2, CheckCircle2 } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../lib/errorHandlers';
import clsx from 'clsx';

interface Notification {
  id: string;
  type: 'reaction' | 'repost' | 'message' | 'follow' | 'comment';
  fromName: string;
  fromPhoto: string;
  content: string;
  createdAt: any;
  read: boolean;
}

export default function Notifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setNotifications(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Notification)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'notifications'));
    return unsubscribe;
  }, [user]);

  const markAsRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const deleteNotification = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `notifications/${id}`);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'reaction': return <Heart className="text-red-500" size={18} />;
      case 'repost': return <Repeat2 className="text-green-500" size={18} />;
      case 'message': return <MessageCircle className="text-blue-500" size={18} />;
      case 'follow': return <UserPlus className="text-purple-500" size={18} />;
      case 'comment': return <MessageCircle className="text-yellow-500" size={18} />;
      default: return <Bell className="text-zinc-500" size={18} />;
    }
  };

  return (
    <div className="min-h-screen bg-black text-white pb-24">
      <div className="p-6 flex justify-between items-center border-b border-zinc-900">
        <h1 className="text-2xl font-black italic uppercase tracking-tighter">NOTIFICATIONS</h1>
        <div className="bg-zinc-900 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest text-zinc-500">
          {notifications.filter(n => !n.read).length} NEW
        </div>
      </div>

      <div className="p-4 space-y-2">
        <AnimatePresence mode="popLayout">
          {notifications.map(notification => (
            <motion.div
              layout
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              key={notification.id}
              className={clsx(
                "p-4 rounded-3xl flex items-center gap-4 transition-all group",
                notification.read ? "bg-zinc-900/30 border border-transparent" : "bg-zinc-900 border border-white/10 shadow-xl"
              )}
              onClick={() => markAsRead(notification.id)}
            >
              <div className="relative">
                <img 
                  src={notification.fromPhoto} 
                  className="w-12 h-12 rounded-2xl object-cover border border-white/5" 
                  alt={notification.fromName}
                  referrerPolicy="no-referrer"
                />
                <div className="absolute -bottom-1 -right-1 bg-black p-1 rounded-lg border border-white/10">
                  {getIcon(notification.type)}
                </div>
              </div>
              
              <div className="flex-1 space-y-0.5">
                <p className="text-sm font-medium leading-tight">
                  <span className="font-black italic uppercase tracking-tighter mr-1">{notification.fromName}</span>
                  <span className="text-zinc-400">{notification.content}</span>
                </p>
                <p className="text-[10px] font-black text-zinc-600 uppercase tracking-widest">Just now</p>
              </div>

              <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                {!notification.read && (
                  <button 
                    onClick={(e) => { e.stopPropagation(); markAsRead(notification.id); }}
                    className="p-2 bg-white text-black rounded-xl hover:scale-110 transition-transform"
                  >
                    <CheckCircle2 size={16} />
                  </button>
                )}
                <button 
                  onClick={(e) => { e.stopPropagation(); deleteNotification(notification.id); }}
                  className="p-2 bg-zinc-800 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {notifications.length === 0 && (
          <div className="py-20 flex flex-col items-center justify-center text-zinc-700 space-y-4">
            <div className="p-6 bg-zinc-900 rounded-[2.5rem]">
              <Bell size={48} className="opacity-20" />
            </div>
            <p className="text-sm font-black uppercase tracking-widest">All caught up!</p>
          </div>
        )}
      </div>
    </div>
  );
}
