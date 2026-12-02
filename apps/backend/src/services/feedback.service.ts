import type { AdminFeedbackItem, AdminFeedbackResponse, ClientKind, FeedbackCategory, FeedbackStatus } from '@verba/shared';
import { notFound } from '../utils/errors';
import type { Storage } from '../storage/types';

/** Stores product feedback. It costs no credits and never touches an AI provider. */
export class FeedbackService {
  constructor(
    private readonly storage: Storage,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** The newest messages with the name and email of whoever wrote them. For the admin's Feedback tab. */
  async list(limit: number): Promise<AdminFeedbackResponse> {
    const records = await this.storage.listFeedback(limit);
    const users = new Map<string, { name: string; email: string } | null>();
    const items = [];
    for (const record of records) {
      if (!users.has(record.userId)) {
        const user = await this.storage.getUser(record.userId);
        users.set(record.userId, user ? { name: user.name, email: user.email } : null);
      }
      const author = users.get(record.userId) ?? null;
      items.push({
        id: record.id,
        category: record.category,
        status: record.status ?? 'open',
        message: record.message,
        client: record.client,
        createdAt: record.createdAt,
        userName: author?.name ?? null,
        userEmail: author?.email ?? null,
      });
    }
    return { items };
  }

  /** Moves a message to open / in progress / resolved and returns it as the admin list shows it. */
  async setStatus(id: string, status: FeedbackStatus): Promise<AdminFeedbackItem> {
    if (!(await this.storage.setFeedbackStatus(id, status))) throw notFound('That feedback message was not found.');
    // Reads just this message and its author, not the whole list.
    const record = await this.storage.getFeedback(id);
    if (!record) throw notFound('That feedback message was not found.');
    const author = await this.storage.getUser(record.userId);
    return {
      id: record.id,
      category: record.category,
      status: record.status ?? 'open',
      message: record.message,
      client: record.client,
      createdAt: record.createdAt,
      userName: author?.name ?? null,
      userEmail: author?.email ?? null,
    };
  }

  async add(args: { id: string; userId: string; category: FeedbackCategory; message: string; client: ClientKind }): Promise<void> {
    await this.storage.insertFeedback({
      id: args.id,
      userId: args.userId,
      category: args.category,
      message: args.message,
      client: args.client,
      version: null,
      createdAt: this.now().toISOString(),
    });
  }
}
