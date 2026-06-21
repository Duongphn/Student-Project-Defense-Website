import { type ReactNode } from 'react';

/** Đoạn văn trong trang pháp lý — kế thừa cỡ chữ & màu từ khung LegalPage. */
export function P({ children }: { children: ReactNode }) {
  return <p style={{ margin: '0 0 12px', lineHeight: 1.7 }}>{children}</p>;
}

/** Danh sách gạch đầu dòng cho trang pháp lý. */
export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul style={{ margin: '0 0 12px', paddingLeft: 22, lineHeight: 1.7 }}>
      {items.map((it, i) => (
        <li key={i} style={{ marginBottom: 6 }}>{it}</li>
      ))}
    </ul>
  );
}
