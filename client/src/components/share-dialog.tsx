import { useEffect, useState } from 'react';
import { api } from '@/lib/endpoints';
import { ApiError } from '@/lib/api';
import type { ShareAccessDTO } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { Modal } from '@/components/modal';

/**
 * The owner's view of who can see one account: people with access (removable),
 * pending invite links (cancellable), and a button to create a new single-use
 * link. A new link is shown once, because the server keeps only its hash.
 */
export function ShareDialog({ accountId, accountName, onClose, onChanged }: {
  accountId: string;
  accountName: string;
  onClose: () => void;
  /** Called after any change, so the page can refresh its "Shared" badges. */
  onChanged: () => void;
}) {
  const [access, setAccess] = useState<ShareAccessDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  async function load() {
    try {
      setAccess(await api.shares.access(accountId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Couldn’t load who can see this account.');
    }
  }

  useEffect(() => { void load(); }, [accountId]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    setPending(true);
    try {
      await action();
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setPending(false);
    }
  }

  function createLink() {
    void run(async () => {
      const created = await api.shares.invite(accountId);
      setLink(created.url);
      setCopied(false);
    });
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError('Couldn’t copy. Select the link and copy it yourself.');
    }
  }

  async function shareLink() {
    if (!link) return;
    try {
      await navigator.share({ title: 'EntraSave shared account', text: `View my “${accountName}” account on EntraSave`, url: link });
    } catch {
      // Dismissed share sheet: nothing to do.
    }
  }

  const used = access ? access.viewers.length + access.invites.length : 0;
  const full = access ? used >= access.limit : false;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <Modal title={`Share “${accountName}”`} subtitle="View only: they see the balance and transactions but can’t change anything." size="lg" onClose={onClose}>
      <div className="space-y-6">
        {error && <p role="alert" className="rounded-xl border border-down/20 bg-down/[.06] px-3 py-2 text-[13px] text-ink">{error}</p>}

        <section>
          <h3 className="text-[13px] font-semibold text-ink">Invite someone</h3>
          <p className="mt-1 text-[13px] text-muted">Create a link and send it to them. It works for one person, once, and expires after 7 days. They need an EntraSave login to accept.</p>
          {link ? (
            <div className="mt-3 rounded-xl border border-line bg-soft p-3">
              <label className="block text-[12px] font-medium text-muted" htmlFor="share-link">Invite link (shown only now)</label>
              <input id="share-link" readOnly value={link} onFocus={(event) => event.currentTarget.select()} className="mt-1.5 min-h-11 w-full min-w-0 rounded-lg border border-line bg-card px-3 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-money/40" />
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => void copyLink()} className="min-h-11 rounded-full bg-forest px-5 text-sm font-semibold text-on-forest hover:bg-forest/90">{copied ? 'Copied' : 'Copy link'}</button>
                {canNativeShare && <button type="button" onClick={() => void shareLink()} className="min-h-11 rounded-full border border-line px-5 text-sm font-semibold text-ink hover:bg-card">Share…</button>}
                <button type="button" onClick={() => setLink(null)} className="min-h-11 rounded-full px-4 text-sm font-medium text-muted hover:text-ink">Done</button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={pending || !access || full} onClick={createLink} className="mt-3 min-h-11 rounded-full bg-forest px-5 text-sm font-semibold text-on-forest hover:bg-forest/90 disabled:opacity-50">
              {pending ? 'Working…' : 'Create invite link'}
            </button>
          )}
          {full && <p className="mt-2 text-[12px] text-muted">This account is shared with the most people allowed ({access?.limit}), counting pending links.</p>}
        </section>

        <section>
          <h3 className="text-[13px] font-semibold text-ink">People with access</h3>
          {!access ? (
            <p className="mt-2 text-[13px] text-muted">Loading…</p>
          ) : access.viewers.length === 0 ? (
            <p className="mt-2 text-[13px] text-muted">Nobody yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
              {access.viewers.map((v) => (
                <li key={v.shareId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] text-ink">{v.viewer.name}</span>
                    <span className="block truncate text-[12px] text-muted">{v.viewer.email} · since {formatDate(v.sharedAt)}</span>
                  </span>
                  {confirmRemove === v.shareId ? (
                    <span className="flex gap-1">
                      <button type="button" disabled={pending} onClick={() => void run(() => api.shares.remove(v.shareId)).then(() => setConfirmRemove(null))} className="min-h-11 rounded-lg px-3 text-[13px] font-semibold text-down hover:bg-down/10">Remove access</button>
                      <button type="button" onClick={() => setConfirmRemove(null)} className="min-h-11 rounded-lg px-3 text-[13px] text-muted hover:text-ink">Keep</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirmRemove(v.shareId)} className="min-h-11 rounded-lg px-3 text-[13px] font-medium text-muted hover:bg-soft hover:text-ink">Remove</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {access && access.invites.length > 0 && (
          <section>
            <h3 className="text-[13px] font-semibold text-ink">Pending invite links</h3>
            <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
              {access.invites.map((invite) => (
                <li key={invite.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ink-2">Created {formatDate(invite.createdAt)} · expires {formatDate(invite.expiresAt)}</span>
                  <button type="button" disabled={pending} onClick={() => void run(() => api.shares.cancelInvite(invite.id))} className="min-h-11 shrink-0 rounded-lg px-3 text-[13px] font-medium text-muted hover:bg-soft hover:text-ink">Cancel link</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
}
