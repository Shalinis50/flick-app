import React, { useState, useEffect } from 'react';
import { auth, db } from '../lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, deleteDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../App';
import { Settings, Grid, Bookmark, LogOut, Trash2, User as UserIcon, Shield, ShieldOff, Zap, Activity } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import clsx from 'clsx';

interface Post {
  id: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
}

type TabType = 'posts' | 'saved' | 'tagged';

export default function Profile() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [activeTab, setActiveTab] = useState<TabType>('posts');
  const [stats, setStats] = useState({ posts: 0, followers: 0, following: 0 });
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [preferredMoods, setPreferredMoods] = useState<string[]>([]);
  const [insights, setInsights] = useState({ mostUsed: 'Relatable', activity: 'High' });

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'posts'), where('authorId', '==', user.uid), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setPosts(snapshot.docs.map(doc => ({ id: doc.id, mediaUrl: doc.data().mediaUrl, mediaType: doc.data().mediaType } as Post)));
      setStats(prev => ({ ...prev, posts: snapshot.size }));
    });
    return unsubscribe;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    
    // Followers
    const followersQuery = query(collection(db, 'follows'), where('followingId', '==', user.uid));
    const unsubscribeFollowers = onSnapshot(followersQuery, (snapshot) => {
      setStats(prev => ({ ...prev, followers: snapshot.size }));
    });

    // Following
    const followingQuery = query(collection(db, 'follows'), where('followerId', '==', user.uid));
    const unsubscribeFollowing = onSnapshot(followingQuery, (snapshot) => {
      setStats(prev => ({ ...prev, following: snapshot.size }));
    });

    return () => {
      unsubscribeFollowers();
      unsubscribeFollowing();
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        setIsAnonymous(data.anonymousMode || false);
        setPreferredMoods(data.preferredMoods || []);
      }
    });
    return unsubscribe;
  }, [user]);

  const toggleMood = async (mood: string) => {
    if (!user) return;
    const newMoods = preferredMoods.includes(mood)
      ? preferredMoods.filter(m => m !== mood)
      : [...preferredMoods, mood];
    
    try {
      await updateDoc(doc(db, 'users', user.uid), { preferredMoods: newMoods });
    } catch (error) {
      console.error("Error updating moods:", error);
    }
  };

  const toggleAnonymous = async () => {
    if (!user) return;
    const newMode = !isAnonymous;
    setIsAnonymous(newMode);
    await updateDoc(doc(db, 'users', user.uid), {
      anonymousMode: newMode
    });
  };

  const handleLogout = () => {
    auth.signOut();
  };

  const handleDelete = async (e: React.MouseEvent, postId: string) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this flick?')) return;
    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (error) {
      console.error("Error deleting post:", error);
      alert("Failed to delete post.");
    }
  };

  if (!user) return null;

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-12 pb-24">
      {/* Anonymous Mode Banner */}
      <AnimatePresence>
        {isAnonymous && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-zinc-900 border border-white/10 rounded-3xl p-4 flex items-center justify-between overflow-hidden"
          >
            <div className="flex items-center gap-3">
              <div className="bg-white text-black p-2 rounded-full">
                <Shield size={16} />
              </div>
              <p className="text-[10px] font-black uppercase tracking-widest">Anonymous Mode Active</p>
            </div>
            <button onClick={toggleAnonymous} className="text-[10px] font-black uppercase tracking-widest text-zinc-500 hover:text-white transition-colors">
              DEACTIVATE
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col md:flex-row items-center gap-8 md:gap-12">
        <div className="relative">
          <img 
            src={isAnonymous ? `https://api.dicebear.com/7.x/bottts/svg?seed=${user.uid}` : (user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`)} 
            className={clsx(
              "w-32 h-32 md:w-40 md:h-40 rounded-full border-4 object-cover transition-all",
              isAnonymous ? "border-white" : "border-zinc-900"
            )}
            alt={user.displayName || 'Profile'}
            referrerPolicy="no-referrer"
          />
          <button 
            onClick={toggleAnonymous}
            className="absolute bottom-2 right-2 bg-white text-black p-2 rounded-full border-4 border-black hover:scale-110 transition-transform"
          >
            {isAnonymous ? <Shield size={16} /> : <ShieldOff size={16} />}
          </button>
        </div>

        <div className="flex-1 text-center md:text-left space-y-6">
          <div className="flex flex-col md:flex-row md:items-center gap-4">
            <h1 className="text-3xl font-black italic uppercase tracking-tighter">
              {isAnonymous ? 'ANONYMOUS USER' : user.displayName}
            </h1>
            <div className="flex gap-2 justify-center md:justify-start">
              <button className="bg-zinc-900 hover:bg-zinc-800 px-6 py-2 rounded-xl text-sm font-bold transition-colors">
                Edit Profile
              </button>
              <button 
                onClick={handleLogout}
                className="bg-zinc-900 hover:bg-red-900/20 hover:text-red-500 px-3 py-2 rounded-xl text-sm font-bold transition-colors"
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>

          {/* Insights */}
          <div className="flex flex-wrap justify-center md:justify-start gap-4">
            <div className="flex items-center gap-2 bg-zinc-900/50 px-4 py-2 rounded-2xl border border-white/5">
              <Zap size={14} className="text-yellow-500" />
              <span className="text-[10px] font-black uppercase tracking-widest">{insights.mostUsed}</span>
            </div>
            <div className="flex items-center gap-2 bg-zinc-900/50 px-4 py-2 rounded-2xl border border-white/5">
              <Activity size={14} className="text-green-500" />
              <span className="text-[10px] font-black uppercase tracking-widest">{insights.activity} ACTIVITY</span>
            </div>
          </div>

          <div className="flex justify-center md:justify-start gap-8">
            <div className="text-center md:text-left">
              <p className="font-black text-xl leading-none">{stats.posts}</p>
              <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1 font-bold">Posts</p>
            </div>
            <div className="text-center md:text-left">
              <p className="font-black text-xl leading-none">{stats.followers}</p>
              <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1 font-bold">Followers</p>
            </div>
            <div className="text-center md:text-left">
              <p className="font-black text-xl leading-none">{stats.following}</p>
              <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1 font-bold">Following</p>
            </div>
          </div>

          <p className="text-zinc-400 max-w-md mx-auto md:mx-0 text-sm leading-relaxed">
            Digital creator & Flick enthusiast. Sharing my journey one flick at a time. ✨
          </p>

          {/* Vibe Selector */}
          <div className="space-y-3">
            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 ml-2">YOUR VIBE (AI FEED RANKING)</label>
            <div className="flex flex-wrap gap-2 justify-center md:justify-start">
              {['Calm', 'Deep', 'Chaos', 'Funny'].map(mood => (
                <button
                  key={mood}
                  onClick={() => toggleMood(mood)}
                  className={clsx(
                    "px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                    preferredMoods.includes(mood) ? "bg-white text-black" : "bg-zinc-900 text-zinc-500 hover:text-zinc-300"
                  )}
                >
                  {mood}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Grid Section */}
      <div className="space-y-6">
        {/* Tab Navigation */}
        <div className="flex justify-center border-t border-zinc-900">
          <div className="flex gap-8 md:gap-16">
            <button 
              onClick={() => setActiveTab('posts')}
              className={`flex items-center gap-2 py-4 border-t-2 transition-all font-bold text-xs tracking-widest uppercase ${
                activeTab === 'posts' ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'
              } -mt-[2px]`}
            >
              <Grid size={16} /> POSTS
            </button>
            <button 
              onClick={() => setActiveTab('saved')}
              className={`flex items-center gap-2 py-4 border-t-2 transition-all font-bold text-xs tracking-widest uppercase ${
                activeTab === 'saved' ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'
              } -mt-[2px]`}
            >
              <Bookmark size={16} /> SAVED
            </button>
            <button 
              onClick={() => setActiveTab('tagged')}
              className={`flex items-center gap-2 py-4 border-t-2 transition-all font-bold text-xs tracking-widest uppercase ${
                activeTab === 'tagged' ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'
              } -mt-[2px]`}
            >
              <UserIcon size={16} /> TAGGED
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'posts' && (
              <div className="grid grid-cols-3 gap-1 md:gap-4">
                {posts.map((post) => (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    key={post.id}
                    className="aspect-square bg-zinc-900 rounded-lg overflow-hidden relative group cursor-pointer"
                  >
                    {post.mediaType === 'video' ? (
                      <video src={post.mediaUrl} className="w-full h-full object-cover" />
                    ) : (
                      <img src={post.mediaUrl} className="w-full h-full object-cover" alt="Post" referrerPolicy="no-referrer" />
                    )}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                      <p className="text-white font-bold text-xs">View Flick</p>
                      <button 
                        onClick={(e) => handleDelete(e, post.id)}
                        className="p-2 bg-red-500/20 text-red-500 rounded-full hover:bg-red-500 hover:text-white transition-all"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </motion.div>
                ))}
                {posts.length === 0 && (
                  <div className="col-span-3 py-20 text-center text-zinc-600">
                    <p className="text-sm font-medium">No flicks yet. Start creating!</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'saved' && (
              <div className="py-20 text-center text-zinc-600">
                <Bookmark size={48} className="mx-auto mb-4 opacity-20" />
                <p className="text-sm font-medium">No saved flicks yet.</p>
                <p className="text-xs text-zinc-700 mt-1">Flicks you save will appear here.</p>
              </div>
            )}

            {activeTab === 'tagged' && (
              <div className="py-20 text-center text-zinc-600">
                <UserIcon size={48} className="mx-auto mb-4 opacity-20" />
                <p className="text-sm font-medium">No tagged flicks yet.</p>
                <p className="text-xs text-zinc-700 mt-1">When people tag you in flicks, they'll appear here.</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
