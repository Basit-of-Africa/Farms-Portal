import React, { useState } from 'react';
import { ChevronDown, MessageChatSquare } from '@untitledui/icons';
import { Avatar } from '@/components/base/avatar/avatar';
import { User, FarmUpdateComment } from '../types';
import { useConfirm } from './ui/confirm';

interface CommentsSectionProps {
  updateId: string;
  comments?: FarmUpdateComment[];
  currentUser: User;
  token: string;
  onCommentAdded: () => void;
}

export default function CommentsSection({
  updateId,
  comments = [],
  currentUser,
  token,
  onCommentAdded
}: CommentsSectionProps) {
  const confirmDialog = useConfirm();
  const [rootCommentText, setRootCommentText] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  // Group comments by parentId
  const rootComments = comments.filter(c => !c.parentId);
  const repliesByParent = comments.reduce((acc, c) => {
    if (c.parentId) {
      if (!acc[c.parentId]) acc[c.parentId] = [];
      acc[c.parentId].push(c);
    }
    return acc;
  }, {} as Record<string, FarmUpdateComment[]>);

  // Sort comments by date ascending to keep reading order natural
  const sortComments = (list: FarmUpdateComment[]) => {
    return [...list].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  };

  const handlePostComment = async (content: string, parentId: string | null = null) => {
    if (!content.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/updates/${updateId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          content,
          parentId
        })
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to post comment');
      }

      // Success
      if (parentId) {
        setReplyText('');
        setReplyingToId(null);
      } else {
        setRootCommentText('');
      }
      onCommentAdded();
    } catch (err: any) {
      setError(err.message || 'Error posting comment');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!(await confirmDialog({ title: 'Delete this comment?', description: 'Its replies will be deleted too.', confirmText: 'Delete', destructive: true }))) {
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/updates/${updateId}/comments/${commentId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete comment');
      }

      onCommentAdded();
    } catch (err: any) {
      setError(err.message || 'Error deleting comment');
    } finally {
      setLoading(false);
    }
  };

  const roleName = (role: string) => (role === 'admin' ? 'Admin' : role === 'farm_manager' ? 'Farm manager' : null);
  const initials = (name: string) => (name ? name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : '?');
  const when = (iso: string) =>
    new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const inputCls =
    'min-h-10 w-full resize-none rounded-lg bg-primary px-3 py-2 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand';
  const sendCls =
    'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover disabled:opacity-50 cursor-pointer';

  // Rendered as a plain function (not a nested component) so text boxes keep focus while typing
  const renderComment = (comment: FarmUpdateComment, depth = 0): React.ReactNode => {
    const childReplies = repliesByParent[comment.id] ? sortComments(repliesByParent[comment.id]) : [];
    const isReplying = replyingToId === comment.id;
    const canDelete = comment.userId === currentUser.id || currentUser.role === 'admin';
    const role = roleName(comment.userRole);

    return (
      <div key={comment.id} className={depth > 0 ? 'mt-3 ml-3 border-l border-secondary pl-4' : ''} id={`comment-node-${comment.id}`}>
        <div className="flex gap-3">
          <Avatar size="xs" initials={initials(comment.userName)} alt="" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold text-primary">{comment.userName}</span>
              {role && <span className="text-xs text-brand-secondary">{role}</span>}
              <span className="text-xs text-tertiary">{when(comment.createdAt)}</span>
            </div>
            <p className="mt-0.5 whitespace-pre-wrap text-sm text-secondary">{comment.content}</p>
            <div className="mt-1 flex gap-3 text-xs font-semibold text-tertiary">
              <button
                type="button"
                className="hover:text-secondary cursor-pointer"
                onClick={() => { setReplyingToId(isReplying ? null : comment.id); setReplyText(''); }}
              >
                {isReplying ? 'Cancel' : 'Reply'}
              </button>
              {canDelete && (
                <button type="button" className="hover:text-error-primary cursor-pointer" onClick={() => handleDeleteComment(comment.id)}>
                  Delete
                </button>
              )}
            </div>
          </div>
        </div>

        {isReplying && (
          <form
            onSubmit={e => { e.preventDefault(); handlePostComment(replyText, comment.id); }}
            className="mt-2 ml-9 flex items-end gap-2"
          >
            <textarea
              value={replyText}
              onChange={e => setReplyText(e.target.value)}
              placeholder={`Reply to ${comment.userName}`}
              aria-label={`Reply to ${comment.userName}`}
              rows={1}
              autoFocus
              className={inputCls}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handlePostComment(replyText, comment.id); }
              }}
            />
            <button type="submit" disabled={loading || !replyText.trim()} className={sendCls}>Reply</button>
          </form>
        )}

        {childReplies.length > 0 && <div>{childReplies.map(reply => renderComment(reply, depth + 1))}</div>}
      </div>
    );
  };

  return (
    <div className="border-t border-secondary pt-3">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-tertiary hover:text-secondary cursor-pointer"
      >
        <MessageChatSquare className="size-4" />
        {comments.length === 0 ? 'Comment' : `${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}`}
        <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mt-3 flex flex-col gap-4">
          {error && <p role="alert" className="text-sm text-error-primary">{error}</p>}
          {rootComments.length > 0 && (
            <div className="flex max-h-[360px] flex-col gap-4 overflow-y-auto pr-1">
              {sortComments(rootComments).map(comment => renderComment(comment, 0))}
            </div>
          )}
          <form
            onSubmit={e => { e.preventDefault(); handlePostComment(rootCommentText, null); }}
            className="flex items-end gap-2"
          >
            <textarea
              value={rootCommentText}
              onChange={e => setRootCommentText(e.target.value)}
              placeholder={comments.length === 0 ? 'Ask a question or leave a note' : 'Write a comment'}
              aria-label="Write a comment"
              rows={1}
              className={inputCls}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handlePostComment(rootCommentText, null); }
              }}
            />
            <button type="submit" disabled={loading || !rootCommentText.trim()} className={sendCls}>Post</button>
          </form>
        </div>
      )}
    </div>
  );
}
