import { useState } from 'react';
import { MessageSquarePlus, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { feedbackAPI } from '@/services/api';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/app/components/ui/dialog';
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/app/components/ui/select';
import { Textarea } from '@/app/components/ui/textarea';
import { Button } from '@/app/components/ui/button';
import { Label } from '@/app/components/ui/label';

type FeedbackType = 'suggestion' | 'bug' | 'other';

const TYPE_LABELS: { value: FeedbackType; label: string }[] = [
  { value: 'suggestion', label: 'Góp ý' },
  { value: 'bug', label: 'Báo lỗi' },
  { value: 'other', label: 'Khác' },
];

export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<FeedbackType>('suggestion');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reset = () => { setType('suggestion'); setContent(''); };

  const handleSubmit = async () => {
    if (!content.trim()) {
      toast.error('Vui lòng nhập nội dung phản hồi');
      return;
    }
    setSubmitting(true);
    try {
      await feedbackAPI.submit(type, content.trim());
      toast.success('Cảm ơn bạn! Phản hồi đã được gửi tới quản trị viên.');
      setOpen(false);
      reset();
    } catch (err: any) {
      toast.error(err?.message || 'Không thể gửi phản hồi. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-20 right-6 z-40 flex items-center gap-2 rounded-full bg-blue-600 px-4 py-3 text-sm font-medium text-white shadow-lg transition-colors hover:bg-blue-700"
        aria-label="Gửi góp ý"
      >
        <MessageSquarePlus className="h-4 w-4" />
        Góp ý
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Gửi phản hồi</DialogTitle>
            <DialogDescription>
              Góp ý hoặc báo lỗi sẽ được gửi tới quản trị viên. Chúng tôi rất trân trọng phản hồi của bạn.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="feedback-type">Loại phản hồi</Label>
              <Select value={type} onValueChange={(v) => setType(v as FeedbackType)}>
                <SelectTrigger id="feedback-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TYPE_LABELS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="feedback-content">Nội dung</Label>
              <Textarea
                id="feedback-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Mô tả góp ý hoặc lỗi bạn gặp..."
                rows={5}
                maxLength={2000}
              />
              <p className="text-right text-xs text-gray-400">{content.length}/2000</p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
              Huỷ
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Gửi phản hồi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
