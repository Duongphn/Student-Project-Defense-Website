import { useEffect, useState } from 'react';
import QRCode from 'react-qr-code';
import { ExternalLink, RefreshCw, CheckCircle2, Clock, AlertTriangle, Zap } from 'lucide-react';
import { paymentAPI, type CheckoutResult, type PaymentOrderStatus } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  Dialog, DialogContent, DialogTitle, DialogDescription,
} from '@/app/components/ui/dialog';

const vnd = (n: number) => n.toLocaleString('vi-VN');
const POLL_INTERVAL_MS = 3000;

interface PaymentModalProps {
  packageId: string;
  packageName: string;
  onClose: () => void;
}

type ModalState =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'qr'; order: CheckoutResult; status: PaymentOrderStatus; syncing: boolean }
  | { phase: 'paid'; credits: number };

export function PaymentModal({ packageId, packageName, onClose }: PaymentModalProps) {
  const [state, setState] = useState<ModalState>({ phase: 'loading' });
  const [secondsLeft, setSecondsLeft] = useState(0);
  const { refreshUser } = useAuth();

  // Tạo đơn khi mở modal
  useEffect(() => {
    let cancelled = false;
    paymentAPI
      .checkout(packageId)
      .then((order) => {
        if (cancelled) return;
        setState({ phase: 'qr', order, status: 'pending', syncing: false });
      })
      .catch((err: any) => {
        if (!cancelled) setState({ phase: 'error', message: err?.message || 'Không tạo được đơn hàng' });
      });
    return () => { cancelled = true; };
  }, [packageId]);

  // Poll trạng thái + đếm ngược
  useEffect(() => {
    if (state.phase !== 'qr' || state.status !== 'pending') return;
    const order = state.order;

    const computeSecondsLeft = () =>
      Math.max(0, Math.floor((new Date(order.expiredAt).getTime() - Date.now()) / 1000));

    setSecondsLeft(computeSecondsLeft());
    const tick = setInterval(() => {
      setSecondsLeft(computeSecondsLeft());
    }, 1000);

    const poll = setInterval(async () => {
      try {
        const info = await paymentAPI.getOrder(order.orderCode);
        if (info.status === 'paid') {
          await refreshUser(); // cập nhật credits trên Header
          setState({ phase: 'paid', credits: order.credits });
        } else if (info.status !== 'pending') {
          setState((s) => (s.phase === 'qr' ? { ...s, status: info.status } : s));
        }
      } catch { /* poll lỗi tạm thời — thử lại lần sau */ }
    }, POLL_INTERVAL_MS);

    return () => { clearInterval(tick); clearInterval(poll); };
  }, [state.phase, state.phase === 'qr' ? state.status : '', state.phase === 'qr' ? state.order.orderCode : 0]);

  // Nút "Tôi đã chuyển khoản" — đối soát chủ động (fallback khi webhook chưa tới)
  const handleSync = async () => {
    if (state.phase !== 'qr') return;
    setState((s) => (s.phase === 'qr' ? { ...s, syncing: true } : s));
    try {
      const info = await paymentAPI.syncOrder(state.order.orderCode);
      if (info.status === 'paid') {
        await refreshUser();
        setState({ phase: 'paid', credits: state.order.credits });
      } else {
        setState((s) => (s.phase === 'qr' ? { ...s, status: info.status, syncing: false } : s));
      }
    } catch {
      setState((s) => (s.phase === 'qr' ? { ...s, syncing: false } : s));
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-md rounded-3xl bg-white p-6 gap-0 overflow-hidden">
          <DialogTitle className="sr-only">Thanh toán gói {packageName}</DialogTitle>
          <DialogDescription className="sr-only">
            Hộp thoại thanh toán gói {packageName} qua VietQR
          </DialogDescription>

          {state.phase === 'loading' && (
            <div className="py-16 text-center text-sm text-gray-500">Đang tạo đơn hàng…</div>
          )}

          {state.phase === 'error' && (
            <div className="py-10 text-center">
              <AlertTriangle className="mx-auto mb-3 text-amber-500" size={32} />
              <p className="text-sm text-gray-600">{state.message}</p>
            </div>
          )}

          {state.phase === 'qr' && state.status === 'pending' && (
            <div className="text-center">
              <h3 className="m-0 mb-1 text-[18px] font-bold text-gray-900">Thanh toán gói {packageName}</h3>
              <p className="m-0 mb-4 text-[13px] text-gray-500">
                Quét mã VietQR bằng app ngân hàng — <b className="text-gray-700">{vnd(state.order.amount)}đ</b>
              </p>
              <div className="mx-auto mb-4 w-fit rounded-xl border border-gray-200 bg-white p-3">
                <QRCode value={state.order.qrCode} size={200} />
              </div>
              <p className="mb-4 flex items-center justify-center gap-1.5 text-[12px] text-gray-400">
                <Clock size={12} /> Đơn hết hạn sau {mm}:{ss}
              </p>
              <div className="flex flex-col gap-2">
                <a
                  href={state.order.checkoutUrl} target="_blank" rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-3 text-[13.5px] font-semibold text-white shadow-lg shadow-blue-200/50 hover:shadow-xl hover:shadow-blue-300/50 transition-all tc-focus"
                >
                  Mở trang thanh toán PayOS <ExternalLink size={14} aria-hidden="true" />
                </a>
                <button
                  onClick={handleSync} disabled={state.syncing}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 py-3 text-[13.5px] font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors tc-focus"
                >
                  <RefreshCw size={14} aria-hidden="true" className={state.syncing ? 'animate-spin' : ''} />
                  Tôi đã chuyển khoản
                </button>
              </div>
            </div>
          )}

          {state.phase === 'qr' && (state.status === 'expired' || state.status === 'cancelled') && (
            <div className="py-10 text-center">
              <AlertTriangle className="mx-auto mb-3 text-amber-500" size={32} />
              <p className="mb-4 text-sm text-gray-600">
                Đơn hàng đã {state.status === 'expired' ? 'hết hạn' : 'bị huỷ'}. Vui lòng tạo đơn mới.
              </p>
              <button onClick={onClose} className="rounded-xl bg-gray-900 px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-gray-800 transition-colors tc-focus">
                Đóng
              </button>
            </div>
          )}

          {state.phase === 'paid' && (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto mb-3 text-emerald-500" size={40} />
              <h3 className="m-0 mb-1 text-[18px] font-bold text-gray-900">Thanh toán thành công!</h3>
              <p className="mb-5 inline-flex items-center gap-1.5 text-sm text-gray-600">
                <Zap size={14} className="text-amber-500" /> +{state.credits} credits đã vào tài khoản
              </p>
              <div>
                <button
                  onClick={onClose}
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-6 py-2.5 text-[13px] font-semibold text-white shadow-lg shadow-blue-200/50 hover:shadow-xl hover:shadow-blue-300/50 transition-all tc-focus"
                >
                  Bắt đầu luyện tập
                </button>
              </div>
            </div>
          )}
      </DialogContent>
    </Dialog>
  );
}
