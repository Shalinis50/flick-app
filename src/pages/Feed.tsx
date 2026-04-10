import React, { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import { collection, query, orderBy, onSnapshot, updateDoc, doc, increment, deleteDoc, addDoc, serverTimestamp, where, getDocs, setDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { Heart, MessageCircle, Share2, Repeat2, MoreVertical, Trash2, UserPlus, UserMinus, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../App';
import { handleFirestoreError, OperationType } from '../lib/errorHandlers';
import { sendNotification } from '../lib/notifications';

interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  caption: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'audio' | 'text';
  likesCount: number;
  reactions: Record<string, string>;
  repostCount: number;
  type?: 'original' | 'repost';
  originalPostId?: string;
  repostedBy?: string;
  reason?: string;
  createdAt: any;
  mood?: string;
  isAnonymous?: boolean;
  hitReasons?: Record<string, string>;
  expiresAt?: string;
}

interface Comment {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  createdAt: any;
  parentId?: string;
}

const MOODS = ['All', 'Calm', 'Deep', 'Chaos', 'Funny'];
const HIT_OPTIONS = ['I relate', 'Reminds me of something', 'Didn’t expect this'];

export default function Feed() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeMood, setActiveMood] = useState('All');
  const [showHitModal, setShowHitModal] = useState(false);
  const [pendingReaction, setPendingReaction] = useState<{ postId: string, type: string } | null>(null);
  const [following, setFollowing] = useState<string[]>([]);
  const [preferredMoods, setPreferredMoods] = useState<string[]>([]);
  const { user } = useAuth();

  useEffect(() => {
    let q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const postsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Post));
      setPosts(postsData);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'posts'));
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'follows'), where('followerId', '==', user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setFollowing(snapshot.docs.map(doc => doc.data().followingId));
    });
    return unsubscribe;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        setPreferredMoods(doc.data().preferredMoods || []);
      }
    });
    return unsubscribe;
  }, [user]);

  // AI Ranking: Sort posts based on preferred moods
  const rankedPosts = [...posts].sort((a, b) => {
    const aMatch = preferredMoods.includes(a.mood || '') ? 1 : 0;
    const bMatch = preferredMoods.includes(b.mood || '') ? 1 : 0;
    return bMatch - aMatch;
  });

  const filteredPosts = (activeMood === 'All' 
    ? rankedPosts 
    : rankedPosts.filter(p => p.mood === activeMood)
  ).filter(p => {
    if (!p.expiresAt) return true;
    return new Date(p.expiresAt) > new Date();
  });

  const handleLike = async (postId: string) => {
    if (!user) return;
    const post = posts.find(p => p.id === postId);
    if (!post) return;

    try {
      const postRef = doc(db, 'posts', postId);
      await updateDoc(postRef, {
        likesCount: increment(1)
      });

      if (post.authorId !== user.uid) {
        await sendNotification(
          post.authorId,
          'reaction',
          user.displayName || 'Someone',
          user.photoURL || '',
          'liked your flick'
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
    }
  };

  const handleReaction = async (postId: string, type: string) => {
    if (!user) return;
    const post = posts.find(p => p.id === postId);
    if (!post) return;

    try {
      const postRef = doc(db, 'posts', postId);
      await updateDoc(postRef, {
        [`reactions.${user.uid}`]: type
      });

      if (post.authorId !== user.uid) {
        await sendNotification(
          post.authorId,
          'reaction',
          user.displayName || 'Someone',
          user.photoURL || '',
          `reacted with "${type}" to your flick`
        );
      }

      if (type === 'Deep' || type === 'Relatable') {
        setPendingReaction({ postId, type });
        setShowHitModal(true);
      } else {
        advanceFeed();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
    }
  };

  const handleHitReason = async (reason: string) => {
    if (!user || !pendingReaction) return;
    try {
      const postRef = doc(db, 'posts', pendingReaction.postId);
      await updateDoc(postRef, {
        [`hitReasons.${user.uid}`]: reason
      });
      setShowHitModal(false);
      setPendingReaction(null);
      advanceFeed();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `posts/${pendingReaction.postId}`);
    }
  };

  const advanceFeed = () => {
    if (currentIndex < filteredPosts.length - 1) {
      setCurrentIndex(prev => prev + 1);
    }
  };

  const handleDelete = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'posts', postId));
      if (currentIndex >= posts.length - 1 && currentIndex > 0) {
        setCurrentIndex(prev => prev - 1);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
    }
  };

  const handleRepost = async (postId: string, reason: string) => {
    if (!user) return;
    const originalPost = posts.find(p => p.id === postId);
    if (!originalPost) return;

    try {
      await addDoc(collection(db, 'posts'), {
        type: 'repost',
        originalPostId: postId,
        repostedBy: user.displayName,
        repostedByUid: user.uid,
        reason,
        authorId: originalPost.authorId,
        authorName: originalPost.authorName,
        authorPhoto: originalPost.authorPhoto,
        caption: originalPost.caption,
        mediaUrl: originalPost.mediaUrl,
        mediaType: originalPost.mediaType,
        likesCount: 0,
        repostCount: 0,
        reactions: {},
        createdAt: serverTimestamp()
      });

      const postRef = doc(db, 'posts', postId);
      await updateDoc(postRef, {
        repostCount: increment(1)
      });

      if (originalPost.authorId !== user.uid) {
        await sendNotification(
          originalPost.authorId,
          'repost',
          user.displayName || 'Someone',
          user.photoURL || '',
          'reposted your flick'
        );
      }
      
      alert("Reposted successfully!");
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'posts');
    }
  };

  const handleFollow = async (targetUserId: string) => {
    if (!user || user.uid === targetUserId) return;
    const followId = `${user.uid}_${targetUserId}`;
    try {
      if (following.includes(targetUserId)) {
        const q = query(collection(db, 'follows'), where('followerId', '==', user.uid), where('followingId', '==', targetUserId));
        const snapshot = await getDocs(q);
        snapshot.forEach(async (d) => await deleteDoc(d.ref));
      } else {
        await setDoc(doc(db, 'follows', followId), {
          followerId: user.uid,
          followingId: targetUserId,
          createdAt: serverTimestamp()
        });

        await sendNotification(
          targetUserId,
          'follow',
          user.displayName || 'Someone',
          user.photoURL || '',
          'started following you'
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'follows');
    }
  };

  if (posts.length === 0) {
    return (
      <div className="flex items-center justify-center h-screen bg-black text-zinc-500">
        No posts yet. Be the first to flick!
      </div>
    );
  }

  return (
    <div className="h-screen w-full overflow-hidden bg-black relative">
      <div className="absolute top-6 left-0 right-0 z-[60] flex justify-center px-4">
        <div className="flex gap-2 p-1.5 bg-black/40 backdrop-blur-xl rounded-2xl border border-white/10 overflow-x-auto no-scrollbar">
          {MOODS.map(mood => (
            <button
              key={mood}
              onClick={() => {
                setActiveMood(mood);
                setCurrentIndex(0);
              }}
              className={clsx(
                "px-4 py-1.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap",
                activeMood === mood ? "bg-white text-black" : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              {mood}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {filteredPosts[currentIndex] && (
          <PostCard 
            post={filteredPosts[currentIndex]}
            posts={posts}
            onLike={() => handleLike(filteredPosts[currentIndex].id)}
            onReaction={(type) => handleReaction(filteredPosts[currentIndex].id, type)}
            onDelete={() => handleDelete(filteredPosts[currentIndex].id)}
            onRepost={(reason) => handleRepost(filteredPosts[currentIndex].id, reason)}
            onFollow={() => handleFollow(filteredPosts[currentIndex].authorId)}
            isFollowing={following.includes(filteredPosts[currentIndex].authorId)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showHitModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/90 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-[2.5rem] p-8 space-y-8"
            >
              <div className="text-center space-y-2">
                <h3 className="text-3xl font-black italic uppercase tracking-tighter">WHY DID THIS HIT?</h3>
                <p className="text-zinc-500 text-sm font-medium">Be honest. How did it feel?</p>
              </div>

              <div className="space-y-3">
                {HIT_OPTIONS.map(option => (
                  <button
                    key={option}
                    onClick={() => handleHitReason(option)}
                    className="w-full py-5 rounded-3xl bg-zinc-800 hover:bg-white hover:text-black transition-all font-black text-sm uppercase tracking-widest border border-white/5"
                  >
                    {option}
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PostCard({ post, posts, onLike, onReaction, onDelete, onRepost, onFollow, isFollowing }: { 
  post: Post, 
  posts: Post[],
  onLike: () => void, 
  onReaction: (type: string) => void, 
  onDelete: () => void, 
  onRepost: (reason: string) => void,
  onFollow: () => void,
  isFollowing: boolean
}) {
  const [dragInfo, setDragInfo] = useState({ x: 0, y: 0 });
  const [showMenu, setShowMenu] = useState(false);
  const [showRepostModal, setShowRepostModal] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [repostStep, setRepostStep] = useState(1);
  const [repostReason, setRepostReason] = useState('');
  const [customReason, setCustomReason] = useState('');
  const { user } = useAuth();

  const handleRepostConfirm = () => {
    if (repostStep === 1) {
      setRepostStep(2);
    } else {
      const finalReason = repostReason === 'Add thoughts' ? customReason : repostReason;
      onRepost(finalReason);
      setShowRepostModal(false);
      setRepostStep(1);
      setRepostReason('');
      setCustomReason('');
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/post/${post.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      alert("Link copied to clipboard!");
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  const handleDragEnd = (_: any, info: any) => {
    const threshold = 100;
    if (info.offset.x > threshold) onReaction('Relatable');
    else if (info.offset.x < -threshold) onReaction('Not interested');
    else if (info.offset.y < -threshold) onReaction('Deep');
    else if (info.offset.y > threshold) onReaction('Skip');
  };

  const isAuthor = user?.uid === post.authorId;

  return (
    <motion.div
      drag
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      onDrag={(_, info) => setDragInfo({ x: info.offset.x, y: info.offset.y })}
      onDragEnd={handleDragEnd}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.1 }}
      className="absolute inset-0 flex flex-col"
    >
      <div className="flex-1 relative bg-zinc-900">
        {post.mediaType === 'video' ? (
          <video 
            src={post.mediaUrl} 
            className="w-full h-full object-cover"
            autoPlay 
            loop 
            muted 
            playsInline
          />
        ) : post.mediaType === 'text' ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-12 bg-gradient-to-br from-zinc-800 via-black to-zinc-900">
            <div className="max-w-xs text-center space-y-6">
              <Sparkles size={48} className="mx-auto text-zinc-700 opacity-50" />
              <p className="text-2xl font-black italic leading-tight tracking-tight uppercase">
                {post.caption}
              </p>
            </div>
          </div>
        ) : (
          <img 
            src={post.mediaUrl} 
            alt={post.caption} 
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        )}

        {isAuthor && (
          <div className="absolute top-6 right-6 z-50">
            <button 
              onClick={() => setShowMenu(!showMenu)}
              className="bg-black/20 p-2 rounded-full backdrop-blur-md hover:bg-black/40 transition-colors"
            >
              <MoreVertical size={24} />
            </button>
            <AnimatePresence>
              {showMenu && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: -10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: -10 }}
                  className="absolute right-0 mt-2 w-48 bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl"
                >
                  <button
                    onClick={() => {
                      onDelete();
                      setShowMenu(false);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-red-500 hover:bg-zinc-800 transition-colors text-sm font-bold"
                  >
                    <Trash2 size={18} />
                    DELETE FLICK
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        <AnimatePresence>
          {Math.abs(dragInfo.x) > 50 && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className={clsx(
                "absolute top-1/2 -translate-y-1/2 px-8 py-4 rounded-full text-4xl font-black italic border-4 z-50",
                dragInfo.x > 0 ? "right-10 border-green-500 text-green-500 rotate-12" : "left-10 border-red-500 text-red-500 -rotate-12"
              )}
            >
              {dragInfo.x > 0 ? 'RELATABLE' : 'NOT INTERESTED'}
            </motion.div>
          )}
          {Math.abs(dragInfo.y) > 50 && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className={clsx(
                "absolute left-1/2 -translate-x-1/2 px-8 py-4 rounded-full text-4xl font-black italic border-4 z-50",
                dragInfo.y < 0 ? "top-20 border-blue-500 text-blue-500" : "bottom-20 border-zinc-500 text-zinc-500"
              )}
            >
              {dragInfo.y < 0 ? 'DEEP' : 'SKIP'}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/80 to-transparent">
          {post.type === 'repost' && (
            <div className="mb-2 flex flex-col gap-1">
              <div className="flex items-center gap-2 text-zinc-400 text-xs font-bold uppercase tracking-widest">
                <Repeat2 size={14} />
                Reposted by {post.repostedBy}
              </div>
              <div className="text-white text-sm font-medium bg-white/10 px-3 py-1 rounded-lg w-fit">
                Reason: {post.reason}
              </div>
            </div>
          )}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <img 
                src={post.isAnonymous ? `https://api.dicebear.com/7.x/bottts/svg?seed=${post.id}` : post.authorPhoto} 
                className="w-10 h-10 rounded-full border border-white/20 object-cover" 
                alt={post.isAnonymous ? 'Anonymous' : post.authorName}
                referrerPolicy="no-referrer"
              />
              <div className="flex flex-col">
                <span className="font-black text-lg italic uppercase tracking-tighter leading-none">
                  {post.isAnonymous ? 'ANONYMOUS' : `@${post.authorName}`}
                </span>
                {post.mood && (
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">
                    {post.mood}
                  </span>
                )}
              </div>
            </div>
            {!isAuthor && !post.isAnonymous && (
              <button 
                onClick={onFollow}
                className={clsx(
                  "px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border",
                  isFollowing ? "bg-zinc-800 border-zinc-700 text-zinc-400" : "bg-white text-black border-white"
                )}
              >
                {isFollowing ? <UserMinus size={14} /> : <UserPlus size={14} />}
              </button>
            )}
          </div>
          {post.mediaType !== 'text' && (
            <p className="text-sm text-zinc-200 line-clamp-2 font-medium leading-relaxed">{post.caption}</p>
          )}
          
          {post.hitReasons && Object.keys(post.hitReasons).length > 0 && (
            <div className="mt-4 flex items-center gap-2">
              <div className="flex -space-x-2">
                {[...Array(Math.min(3, Object.keys(post.hitReasons).length))].map((_, i) => (
                  <div key={i} className="w-5 h-5 rounded-full bg-zinc-800 border border-black flex items-center justify-center text-[8px] font-bold">
                    {i + 1}
                  </div>
                ))}
              </div>
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">
                {Object.keys(post.hitReasons).length} people felt this because: {Object.values(post.hitReasons)[0]}
              </p>
            </div>
          )}
        </div>

        <div className="absolute right-4 bottom-24 flex flex-col gap-6 items-center">
          <button onClick={onLike} className="flex flex-col items-center gap-1">
            <div className="bg-zinc-900/50 p-3 rounded-full backdrop-blur-md">
              <Heart size={28} className={post.likesCount > 0 ? "fill-red-500 text-red-500" : ""} />
            </div>
            <span className="text-xs font-bold">{post.likesCount}</span>
          </button>
          <button onClick={() => setShowComments(true)} className="flex flex-col items-center gap-1">
            <div className="bg-zinc-900/50 p-3 rounded-full backdrop-blur-md">
              <MessageCircle size={28} />
            </div>
            <span className="text-xs font-bold">0</span>
          </button>
          <button onClick={() => setShowRepostModal(true)} className="flex flex-col items-center gap-1">
            <div className="bg-zinc-900/50 p-3 rounded-full backdrop-blur-md">
              <Repeat2 size={28} />
            </div>
            <span className="text-xs font-bold">{post.repostCount}</span>
          </button>
          <button onClick={handleShare} className="flex flex-col items-center gap-1">
            <div className="bg-zinc-900/50 p-3 rounded-full backdrop-blur-md">
              <Share2 size={28} />
            </div>
          </button>
        </div>

        {/* Comments Drawer */}
        <AnimatePresence>
          {showComments && (
            <CommentDrawer 
              postId={post.id} 
              posts={posts}
              onClose={() => setShowComments(false)} 
            />
          )}
        </AnimatePresence>

        {/* Repost Modal */}
        <AnimatePresence>
          {showRepostModal && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-6"
              >
                {repostStep === 1 ? (
                  <>
                    <h3 className="text-2xl font-black italic text-center">REPOST THIS?</h3>
                    <p className="text-zinc-400 text-center">Are you sure you want to share this flick with your followers?</p>
                    <div className="grid grid-cols-2 gap-4">
                      <button 
                        onClick={() => setShowRepostModal(false)}
                        className="py-4 rounded-2xl bg-zinc-800 font-bold hover:bg-zinc-700 transition-colors"
                      >
                        CANCEL
                      </button>
                      <button 
                        onClick={handleRepostConfirm}
                        className="py-4 rounded-2xl bg-white text-black font-bold hover:bg-zinc-200 transition-colors"
                      >
                        YES
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <h3 className="text-2xl font-black italic text-center">WHY REPOST?</h3>
                    <div className="space-y-3">
                      {['Relatable', 'Important', 'Add thoughts'].map((option) => (
                        <button
                          key={option}
                          onClick={() => setRepostReason(option)}
                          className={clsx(
                            "w-full py-4 rounded-2xl font-bold transition-all border-2",
                            repostReason === option ? "bg-white text-black border-white" : "bg-zinc-800 text-white border-transparent hover:border-zinc-700"
                          )}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                    {repostReason === 'Add thoughts' && (
                      <textarea
                        value={customReason}
                        onChange={(e) => setCustomReason(e.target.value)}
                        placeholder="What are your thoughts?"
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-2xl p-4 text-sm focus:outline-none focus:border-white transition-colors h-24 resize-none"
                      />
                    )}
                    <button 
                      onClick={handleRepostConfirm}
                      disabled={!repostReason || (repostReason === 'Add thoughts' && !customReason)}
                      className="w-full py-4 rounded-2xl bg-white text-black font-bold hover:bg-zinc-200 transition-colors disabled:opacity-50"
                    >
                      REPOST NOW
                    </button>
                  </>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function CommentDrawer({ postId, posts, onClose }: { postId: string, posts: Post[], onClose: () => void }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const { user } = useAuth();

  useEffect(() => {
    const q = query(collection(db, 'posts', postId, 'comments'), orderBy('createdAt', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setComments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Comment)));
    });
    return unsubscribe;
  }, [postId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !user) return;

    try {
      await addDoc(collection(db, 'posts', postId, 'comments'), {
        authorId: user.uid,
        authorName: user.displayName || 'User',
        authorPhoto: user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`,
        text: newComment,
        createdAt: serverTimestamp(),
        postId
      });

      const post = posts.find(p => p.id === postId);
      if (post && post.authorId !== user.uid) {
        await sendNotification(
          post.authorId,
          'comment',
          user.displayName || 'Someone',
          user.photoURL || '',
          'commented on your flick'
        );
      }

      setNewComment('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `posts/${postId}/comments`);
    }
  };

  return (
    <motion.div
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      className="absolute inset-0 z-[70] bg-zinc-900 flex flex-col rounded-t-[2.5rem] overflow-hidden"
    >
      <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
        <h3 className="text-xl font-black italic uppercase tracking-tighter">COMMENTS</h3>
        <button onClick={onClose} className="p-2 bg-zinc-800 rounded-full">
          <X size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {comments.map(comment => (
          <div key={comment.id} className="flex gap-4">
            <img 
              src={comment.authorPhoto} 
              className="w-10 h-10 rounded-full border border-white/10 object-cover" 
              alt={comment.authorName}
              referrerPolicy="no-referrer"
            />
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-black text-xs uppercase tracking-widest italic">{comment.authorName}</span>
                <span className="text-[10px] text-zinc-500 font-bold">JUST NOW</span>
              </div>
              <p className="text-sm text-zinc-300 leading-relaxed">{comment.text}</p>
            </div>
          </div>
        ))}
        {comments.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-zinc-600 space-y-4">
            <MessageCircle size={48} className="opacity-10" />
            <p className="text-sm font-bold uppercase tracking-widest">No comments yet</p>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-6 bg-black border-t border-zinc-800 flex gap-3">
        <input 
          type="text"
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          placeholder="Add a comment..."
          className="flex-1 bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3 focus:outline-none focus:border-white transition-colors"
        />
        <button 
          type="submit"
          className="bg-white text-black p-3 rounded-2xl hover:bg-zinc-200 transition-colors"
        >
          <Send size={20} />
        </button>
      </form>
    </motion.div>
  );
}

function X({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 6 6 18" /><path d="m6 6 12 12" />
    </svg>
  );
}

function clsx(...classes: string[]) {
  return classes.filter(Boolean).join(' ');
}
