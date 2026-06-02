import { useEffect, useState } from 'react';
import { subjectsAPI, MajorOption } from '@/services/api';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/app/components/ui/select';

export type SubjectSelection = { majorId?: string; subjectId?: string };

type Props = {
  value: SubjectSelection;
  onChange: (value: SubjectSelection) => void;
  disabled?: boolean;
};

const NONE = '__none__';

export function SubjectSelector({ value, onChange, disabled }: Props) {
  const [majors, setMajors] = useState<MajorOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    subjectsAPI
      .getAll()
      .then((data) => { if (active) setMajors(data); })
      .catch(() => { if (active) setMajors([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const selectedMajor = majors.find((m) => m.id === value.majorId);

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="flex-1">
        <label className="mb-1 block text-sm font-medium text-muted-foreground">Ngành</label>
        <Select
          disabled={disabled || loading}
          value={value.majorId ?? NONE}
          onValueChange={(v) =>
            onChange(v === NONE ? {} : { majorId: v, subjectId: undefined })
          }
        >
          <SelectTrigger><SelectValue placeholder="Chọn ngành (tùy chọn)" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Chung / Không xác định</SelectItem>
            {majors.map((m) => (
              <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex-1">
        <label className="mb-1 block text-sm font-medium text-muted-foreground">Môn học</label>
        <Select
          disabled={disabled || loading || !selectedMajor}
          value={value.subjectId ?? NONE}
          onValueChange={(v) =>
            onChange(v === NONE ? { majorId: value.majorId } : { majorId: value.majorId, subjectId: v })
          }
        >
          <SelectTrigger><SelectValue placeholder="Chọn môn (tùy chọn)" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Chung / Không xác định</SelectItem>
            {selectedMajor?.subjects.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
