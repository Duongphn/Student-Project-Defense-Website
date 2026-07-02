/**
 * A Q&A session is "completed" when every question has a non-empty userAnswer.
 * Mongo $expr compares the answered count against totalQuestions in the same doc.
 *
 * Pass `documentId` to scope to sessions practiced on a specific document
 * (used for the per-document "Phản biện" score).
 */
export const completedQAFilter = (userId: any, documentId?: any) => {
  const filter: Record<string, any> = {
    userId,
    // Chỉ tính phiên Q&A gõ tay. Phiên NÓI (mock_defense/english_speaking) có báo cáo
    // riêng — không được trộn vào điểm/đếm "Phản biện" của Q&A trên dashboard & analysis.
    sessionKind: { $nin: ['mock_defense', 'english_speaking'] },
    $expr: {
      $eq: [
        {
          $size: {
            $filter: {
              input: '$questions',
              as: 'q',
              cond: { $and: [{ $ne: ['$$q.userAnswer', ''] }, { $ne: ['$$q.userAnswer', null] }] },
            },
          },
        },
        '$totalQuestions',
      ],
    },
  };
  if (documentId) filter.documentId = documentId;
  return filter;
};
