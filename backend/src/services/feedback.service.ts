import { Feedback, FeedbackType, FeedbackStatus } from '../models/Feedback';

interface ListOpts {
  page: number;
  limit: number;
  status?: 'all' | FeedbackStatus;
  type?: 'all' | FeedbackType;
  sort?: 'newest' | 'oldest';
}

export class FeedbackService {
  static async create(input: {
    userId: string;
    userName: string;
    userEmail: string;
    type: FeedbackType;
    content: string;
  }) {
    return Feedback.create({
      userId: input.userId,
      userName: input.userName,
      userEmail: input.userEmail,
      type: input.type,
      content: input.content,
    });
  }

  static async list(opts: ListOpts) {
    const { page = 1, limit = 10, status = 'all', type = 'all', sort = 'newest' } = opts;
    const filter: Record<string, unknown> = {};
    if (status !== 'all') filter.status = status;
    if (type !== 'all') filter.type = type;

    const sortOrder = sort === 'oldest' ? 1 : -1;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Feedback.find(filter)
        .sort({ createdAt: sortOrder })
        .skip(skip)
        .limit(limit)
        .select('userName userEmail type content status createdAt'),
      Feedback.countDocuments(filter),
    ]);

    return { items, total, page, limit };
  }

  static async setStatus(id: string, status: FeedbackStatus) {
    return Feedback.findByIdAndUpdate(id, { status }, { new: true }).select(
      'userName userEmail type content status createdAt'
    );
  }
}
