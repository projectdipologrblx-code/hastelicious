/** Shared UI constants. Keys mirror CHECK constraints in migrations/0001_initial_schema.sql. */
export const REACTIONS = [
  { key: 'love', emoji: '❤️', label: 'Love' }, { key: 'like', emoji: '👍', label: 'Like' },
  { key: 'haha', emoji: '😂', label: 'Haha' }, { key: 'care', emoji: '🥰', label: 'Care' },
  { key: 'sad', emoji: '😢', label: 'Sad' }, { key: 'wow', emoji: '😮', label: 'Wow' }
];
export const reactionEmoji = (k) => REACTIONS.find((r) => r.key === k)?.emoji ?? '';
export const REPORT_CATEGORIES = [
  { key: 'harassment', label: 'Harassment', hint: 'Targeted, unwelcome or hurtful behavior toward someone.' },
  { key: 'spam', label: 'Spam', hint: 'Repeated promotion, copy-pasted or unwanted content.' },
  { key: 'inappropriate_language', label: 'Inappropriate language', hint: 'Language that seems out of place in this community.' },
  { key: 'impersonation', label: 'Impersonation', hint: 'Pretending to be another person or the official account.' },
  { key: 'other', label: 'Something else', hint: 'Anything that doesn’t fit the options above.' }
];
export const categoryLabel = (k) => REPORT_CATEGORIES.find((c) => c.key === k)?.label ?? k;
export const REPORT_STATUSES = { new: 'New', reviewing: 'Reviewing', resolved: 'Resolved', dismissed: 'Dismissed' };
export const TARGET_LABELS = { post: 'Post', comment: 'Comment', user: 'Member', chat_behavior: 'Chat behavior' };
export const MODES = [{ key: 'light', label: 'Light', icon: 'sun' }, { key: 'dark', label: 'Dark', icon: 'moon' }, { key: 'system', label: 'System', icon: 'monitor' }];
/** Optional background art behind the page margins. Content surfaces stay solid, so text never sits on artwork. */
export const BACKDROPS = [{ key: 'plain', label: 'Plain' }, { key: 'wash', label: 'Soft glow' }, { key: 'dusk', label: 'Evening sky' }];
export const THEMES = [
  { key: 'universal', name: 'Universal (default)', letter: '', swatch: '#2B6E6A,#9AD6CC' },
  { key: 'cherry-blossom', name: 'Cherry Blossom', letter: 'C', swatch: '#B8366A,#F4B0C8' },
  { key: 'golden-hour', name: 'Golden Hour', letter: 'J', swatch: '#8A5A00,#F0C25A' },
  { key: 'sunset-glow', name: 'Sunset Glow', letter: 'E', swatch: '#C2461A,#9A2F5F' },
  { key: 'lavender-dream', name: 'Lavender Dream', letter: 'B', swatch: '#6A4FC0,#C2B3F5' },
  { key: 'royal-rose', name: 'Royal Rose', letter: 'L', swatch: '#9B1F4A,#E27A9C' }
];
export const TIME_ZONES = ['Asia/Manila', 'UTC', 'Asia/Singapore', 'Asia/Tokyo', 'Asia/Dubai', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney'];
export const LIMITS = { post: 5000, comment: 3000, bio: 280, displayName: 50, usernameMin: 3, usernameMax: 32, explanation: 2000, ownerNote: 2000 };
