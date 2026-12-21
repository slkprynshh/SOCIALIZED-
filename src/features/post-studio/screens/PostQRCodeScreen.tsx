import { useEffect, useRef, useState } from 'react';
import { Copy, Download, Lock, Share2 } from 'lucide-react';
import type { PostItem } from '@/contracts';
import { useAppStore } from '@/stores/appStore';

export default function PostQRCodeScreen({ post }: { post: PostItem }) {
  const pushToast = useAppStore((s) => s.pushToast);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [qrReady, setQrReady] = useState(false);

  const canonicalUrl =
    post.kind === 'motion'
      ? `${window.location.origin}/motion#${post.id}`
      : `${window.location.origin}/u/${post.author.username}#${post.id}`;

  useEffect(() => {
    let active = true;
    async function renderQr() {
      const { default: QRCode } = await import('qrcode');
      if (!active || !canvasRef.current) return;
      await QRCode.toCanvas(canvasRef.current, canonicalUrl, {
        width: 220,
        margin: 2,
        color: { dark: '#111111', light: '#ffffff' },
      });
      if (active) setQrReady(true);
    }
    void renderQr();
    return () => {
      active = false;
    };
  }, [canonicalUrl]);

  async function handleCopy() {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(canonicalUrl);
      pushToast('success', 'Post link copied');
    }
  }

  function handleSaveImage() {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `styliq-post-${post.id}.png`;
    a.click();
    pushToast('success', 'QR code saved');
  }

  async function handleShare() {
    if (navigator.share) {
      try {
        await navigator.share({ title: `@${post.author.username}`, url: canonicalUrl });
      } catch {
        // User cancelled share sheet
      }
    } else {
      await handleCopy();
    }
  }

  return (
    <div className="space-y-4">
      <div
        className="flex flex-col items-center rounded-[18px] border p-6"
        style={{
          backgroundColor: 'var(--studio-card)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="rounded-[16px] bg-white p-3 shadow-sm">
          <canvas ref={canvasRef} aria-label="QR code for post link" className="block h-[220px] w-[220px]" />
        </div>
        {!qrReady ? (
          <p className="mt-2 text-[12px]" style={{ color: 'var(--studio-ink-muted)' }}>
            Generating QR code…
          </p>
        ) : null}
        <p
          className="mt-3 max-w-full truncate text-[12px]"
          style={{ color: 'var(--studio-ink-secondary)' }}
        >
          {canonicalUrl}
        </p>
        {post.visibility !== 'public' ? (
          <p
            className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium"
            style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink-secondary)' }}
          >
            <Lock className="h-3 w-3" />
            Respects {post.visibility} access rules
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[14px] text-[12px] font-medium transition active:scale-[0.98]"
          style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
        >
          <Copy className="h-5 w-5" />
          Copy link
        </button>
        <button
          type="button"
          disabled={!qrReady}
          onClick={handleSaveImage}
          className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[14px] text-[12px] font-medium transition active:scale-[0.98] disabled:opacity-50"
          style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
        >
          <Download className="h-5 w-5" />
          Save QR
        </button>
        <button
          type="button"
          onClick={() => void handleShare()}
          className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[14px] text-[12px] font-semibold transition active:scale-[0.98]"
          style={{ backgroundColor: 'var(--studio-accent)', color: 'var(--studio-accent-ink)' }}
        >
          <Share2 className="h-5 w-5" />
          Share
        </button>
      </div>
    </div>
  );
}
