/**
 * ReelCommentsSheet
 * Slide-up bottom sheet with threaded comment list + reply input for Pulse reels.
 */

import React, { useCallback } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { CommentsModal } from "@/components/comments/CommentsModal";
import type { CommentRecord } from "@/components/comments/ThreadedComments";

interface ReelCommentsSheetProps {
  reelId: Id<"reels"> | null;
  visible: boolean;
  onClose: () => void;
}

export function ReelCommentsSheet({
  reelId,
  visible,
  onClose,
}: ReelCommentsSheetProps) {
  const comments = useQuery(
    api.engagement.getReelComments,
    reelId ? { reelId } : "skip"
  );
  const commentReel = useMutation(api.engagement.commentReel);

  const handleSubmitComment = useCallback(
    async (content: string, parentId?: Id<"comments">) => {
      if (!reelId) return;
      await commentReel({ reelId, content, parentId });
    },
    [reelId, commentReel]
  );

  if (!visible && !reelId) return null;

  return (
    <CommentsModal
      visible={visible}
      onClose={onClose}
      comments={comments as CommentRecord[] | undefined}
      onSubmitComment={handleSubmitComment}
    />
  );
}
