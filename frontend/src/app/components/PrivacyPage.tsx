import { PageType } from '@/app/App';
import { LegalPage, type LegalSection } from '@/app/components/legal/LegalPage';
import { P, Bullets } from '@/app/components/legal/prose';

interface PrivacyPageProps {
  onNavigate: (page: PageType) => void;
}

const SECTIONS: LegalSection[] = [
  {
    id: 'collect',
    heading: 'Thông tin chúng tôi thu thập',
    body: (
      <>
        <P>Để cung cấp Dịch vụ, chúng tôi có thể thu thập:</P>
        <Bullets
          items={[
            'Thông tin tài khoản: họ tên, email và mật khẩu đã được mã hóa.',
            'Nội dung bạn cung cấp: tài liệu, slide, báo cáo, ghi âm/ghi hình buổi luyện tập.',
            'Dữ liệu sử dụng: các buổi luyện, điểm số, lịch sử tương tác với tính năng AI.',
            'Dữ liệu kỹ thuật: loại thiết bị, trình duyệt và nhật ký phục vụ vận hành, bảo mật.',
          ]}
        />
      </>
    ),
  },
  {
    id: 'use',
    heading: 'Mục đích sử dụng',
    body: (
      <>
        <P>Chúng tôi sử dụng thông tin để:</P>
        <Bullets
          items={[
            'Cung cấp, duy trì và cải thiện các tính năng luyện tập và chấm điểm.',
            'Cá nhân hóa trải nghiệm và theo dõi tiến bộ của bạn.',
            'Xử lý giao dịch credits và hỗ trợ khách hàng.',
            'Bảo đảm an toàn hệ thống và phòng chống gian lận, lạm dụng.',
          ]}
        />
      </>
    ),
  },
  {
    id: 'legal-basis',
    heading: 'Cơ sở xử lý dữ liệu',
    body: (
      <P>
        Chúng tôi xử lý dữ liệu trên cơ sở sự đồng ý của bạn, để thực hiện hợp đồng cung cấp Dịch vụ, và vì các
        lợi ích hợp pháp như bảo mật và cải thiện sản phẩm. Bạn có thể rút lại sự đồng ý bất cứ lúc nào.
      </P>
    ),
  },
  {
    id: 'sharing',
    heading: 'Chia sẻ với bên thứ ba',
    body: (
      <>
        <P>Chúng tôi không bán dữ liệu cá nhân của bạn. Dữ liệu chỉ được chia sẻ trong các trường hợp:</P>
        <Bullets
          items={[
            'Nhà cung cấp AI và hạ tầng đám mây để vận hành tính năng phân tích, chấm điểm.',
            'Đối tác thanh toán để xử lý giao dịch nạp credits.',
            'Khi pháp luật yêu cầu hoặc để bảo vệ quyền lợi hợp pháp của các bên.',
          ]}
        />
        <P>Các bên thứ ba này chỉ được truy cập dữ liệu ở mức cần thiết và theo cam kết bảo mật tương ứng.</P>
      </>
    ),
  },
  {
    id: 'cookies',
    heading: 'Cookie & công nghệ tương tự',
    body: (
      <P>
        Chúng tôi sử dụng cookie và bộ nhớ trình duyệt để duy trì phiên đăng nhập, ghi nhớ tùy chọn và đo lường
        hiệu quả sử dụng. Bạn có thể quản lý cookie trong cài đặt trình duyệt; tuy nhiên việc tắt một số cookie có
        thể ảnh hưởng đến trải nghiệm.
      </P>
    ),
  },
  {
    id: 'storage',
    heading: 'Lưu trữ & bảo mật',
    body: (
      <P>
        Dữ liệu được lưu trữ trong thời gian cần thiết để cung cấp Dịch vụ hoặc theo yêu cầu của pháp luật. Chúng
        tôi áp dụng các biện pháp kỹ thuật và tổ chức hợp lý (mã hóa, kiểm soát truy cập) để bảo vệ dữ liệu, dù
        không có hệ thống nào an toàn tuyệt đối.
      </P>
    ),
  },
  {
    id: 'rights',
    heading: 'Quyền của bạn',
    body: (
      <>
        <P>Tùy theo quy định áp dụng, bạn có quyền:</P>
        <Bullets
          items={[
            'Truy cập, chỉnh sửa hoặc cập nhật thông tin cá nhân.',
            'Yêu cầu xóa tài khoản và dữ liệu liên quan.',
            'Rút lại sự đồng ý hoặc phản đối một số hoạt động xử lý dữ liệu.',
          ]}
        />
        <P>Để thực hiện các quyền này, vui lòng liên hệ qua trang Liên hệ hoặc email hỗ trợ.</P>
      </>
    ),
  },
  {
    id: 'children',
    heading: 'Trẻ em',
    body: (
      <P>
        Dịch vụ hướng đến sinh viên và người dùng đủ tuổi theo quy định. Chúng tôi không cố ý thu thập dữ liệu của
        trẻ em dưới độ tuổi cho phép; nếu phát hiện, chúng tôi sẽ xóa dữ liệu đó.
      </P>
    ),
  },
  {
    id: 'changes',
    heading: 'Thay đổi chính sách',
    body: (
      <P>
        Chúng tôi có thể cập nhật Chính sách bảo mật theo thời gian. Khi có thay đổi quan trọng, chúng tôi sẽ thông
        báo và cập nhật ngày hiệu lực ở đầu trang này.
      </P>
    ),
  },
  {
    id: 'contact',
    heading: 'Liên hệ',
    body: (
      <P>
        Nếu có câu hỏi về cách chúng tôi xử lý dữ liệu, vui lòng liên hệ qua email{' '}
        <a href="mailto:support@thesiscore.vn" style={{ color: 'var(--tc-brand-1)', fontWeight: 600 }}>support@thesiscore.vn</a>{' '}
        hoặc trang Liên hệ.
      </P>
    ),
  },
];

export function PrivacyPage({ onNavigate }: PrivacyPageProps) {
  return (
    <LegalPage
      title="Chính sách bảo mật"
      updatedAt="21/06/2026"
      intro="Chính sách bảo mật này giải thích cách ThesisCore thu thập, sử dụng và bảo vệ thông tin của bạn khi sử dụng nền tảng."
      sections={SECTIONS}
      onNavigate={onNavigate}
    />
  );
}

export default PrivacyPage;
