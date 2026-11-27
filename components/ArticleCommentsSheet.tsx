/**
 * ArticleCommentsSheet
 * Slide-up bottom sheet with threaded comment list + reply input for articles.
 */

import React, { useCallback } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { CommentsModal } from "@/components/comments/CommentsModal";
import type { CommentRecord } from "@/components/comments/ThreadedComments";

interface ArticleCommentsSheetProps {
  articleId: Id<"articles"> | null;
  visible: boolean;
  onClose: () => void;
}

export function ArticleCommentsSheet({
  articleId,
  visible,
  onClose,
}: ArticleCommentsSheetProps) {
  const comments = useQuery(
    api.engagement.getArticleComments,
    articleId ? { articleId } : "skip"
  );
  const commentArticle = useMutation(api.engagement.commentArticle);

  const handleSubmitComment = useCallback(
    async (content: string, parentId?: Id<"comments">) => {
      if (!articleId) return;
      await commentArticle({ articleId, content, parentId });
    },
    [articleId, commentArticle]
  );

  if (!visible && !articleId) return null;

  return (
    <CommentsModal
      visible={visible}
      onClose={onClose}
      comments={comments as CommentRecord[] | undefined}
      onSubmitComment={handleSubmitComment}
    />
  );
}
