import { db } from './firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

export type NotificationType = 'reaction' | 'repost' | 'message' | 'follow' | 'comment';

export async function sendNotification(
  userId: string,
  type: NotificationType,
  fromName: string,
  fromPhoto: string,
  content: string
) {
  try {
    await addDoc(collection(db, 'notifications'), {
      userId,
      type,
      fromName,
      fromPhoto,
      content,
      read: false,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    console.error("Error sending notification:", error);
  }
}
