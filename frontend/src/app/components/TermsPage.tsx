import { PageType } from '@/app/App';
import { LegalPage, type LegalSection } from '@/app/components/legal/LegalPage';
import { P, Bullets } from '@/app/components/legal/prose';

interface TermsPageProps {
  onNavigate: (page: PageType) => void;
}

const SECTIONS: LegalSection[] = [
  {
    id: 'acceptance',
    heading: 'Chấp nhận điều khoản',
    body: (
      <>
        <P>
          Bằng việc truy cập hoặc sử dụng nền tảng ThesisCore (“Dịch vụ”), bạn đồng ý chịu sự ràng buộc của
          Điều khoản sử dụng này. Nếu bạn không đồng ý với bất kỳ phần nào, vui lòng ngừng sử dụng Dịch vụ.
        </P>
        <P>
          Bạn xác nhận rằng mình đủ năng lực hành vi để giao kết thỏa thuận này, hoặc đã được sự cho phép của
          người giám hộ hợp pháp nếu chưa đủ tuổi thành niên.
        </P>
      </>
    ),
  },
  {
    id: 'accounts',
    heading: 'Tài khoản người dùng',
    body: (
      <>
        <P>Khi tạo tài khoản, bạn có trách nhiệm:</P>
        <Bullets
          items={[
            'Cung cấp thông tin chính xác, đầy đủ và cập nhật khi được yêu cầu.',
            'Bảo mật thông tin đăng nhập và chịu trách nhiệm cho mọi hoạt động dưới tài khoản của mình.',
            'Thông báo ngay cho chúng tôi nếu phát hiện việc sử dụng trái phép tài khoản.',
          ]}
        />
        <P>Mỗi người dùng chỉ nên sở hữu một tài khoản, trừ khi được chúng tôi cho phép.</P>
      </>
    ),
  },
  {
    id: 'usage',
    heading: 'Sử dụng dịch vụ & hành vi bị cấm',
    body: (
      <>
        <P>Bạn đồng ý không sử dụng Dịch vụ để:</P>
        <Bullets
          items={[
            'Tải lên nội dung vi phạm pháp luật, bản quyền hoặc quyền riêng tư của người khác.',
            'Phát tán mã độc, spam, hoặc cố gắng truy cập trái phép vào hệ thống.',
            'Sao chép, bán lại hoặc khai thác Dịch vụ cho mục đích thương mại khi chưa được phép.',
            'Lạm dụng tài nguyên AI theo cách gây ảnh hưởng đến người dùng khác.',
          ]}
        />
        <P>
          ThesisCore là công cụ hỗ trợ luyện tập. Bạn chịu trách nhiệm về tính trung thực học thuật khi sử dụng
          kết quả của Dịch vụ trong bài làm hoặc buổi bảo vệ thực tế.
        </P>
      </>
    ),
  },
  {
    id: 'payments',
    heading: 'Thanh toán & credits',
    body: (
      <>
        <P>
          Một số tính năng AI tiêu thụ “credits”. Bạn có thể nhận credits miễn phí khi đăng ký hoặc nạp thêm
          thông qua các gói được niêm yết tại trang Bảng giá.
        </P>
        <Bullets
          items={[
            'Credits được trừ khi bạn thực hiện thao tác sử dụng AI tương ứng.',
            'Giá và nội dung các gói có thể thay đổi; thay đổi không áp dụng hồi tố cho giao dịch đã hoàn tất.',
            'Trừ khi luật áp dụng quy định khác, credits đã sử dụng không được hoàn lại.',
          ]}
        />
      </>
    ),
  },
  {
    id: 'ip',
    heading: 'Sở hữu trí tuệ',
    body: (
      <>
        <P>
          Giao diện, mã nguồn, thương hiệu và các tài sản của ThesisCore thuộc quyền sở hữu của chúng tôi và được
          pháp luật bảo hộ. Bạn giữ toàn bộ quyền đối với tài liệu mà bạn tải lên.
        </P>
        <P>
          Bằng việc tải lên, bạn cấp cho chúng tôi quyền hạn chế để xử lý nội dung đó nhằm cung cấp Dịch vụ cho
          chính bạn (ví dụ: phân tích, chấm điểm).
        </P>
      </>
    ),
  },
  {
    id: 'ai-content',
    heading: 'Nội dung do AI tạo',
    body: (
      <>
        <P>
          Điểm số, nhận xét và câu hỏi phản biện do AI tạo ra mang tính tham khảo, có thể chứa sai sót hoặc không
          phản ánh đầy đủ tiêu chí của hội đồng thực tế.
        </P>
        <P>
          Bạn nên dùng kết quả như một công cụ luyện tập và tự đánh giá lại trước khi áp dụng. ThesisCore không
          bảo đảm bất kỳ kết quả học tập cụ thể nào.
        </P>
      </>
    ),
  },
  {
    id: 'liability',
    heading: 'Giới hạn trách nhiệm',
    body: (
      <P>
        Trong phạm vi pháp luật cho phép, ThesisCore cung cấp Dịch vụ “nguyên trạng” và không chịu trách nhiệm
        cho các thiệt hại gián tiếp, ngẫu nhiên hoặc hệ quả phát sinh từ việc sử dụng hoặc không thể sử dụng
        Dịch vụ.
      </P>
    ),
  },
  {
    id: 'termination',
    heading: 'Tạm ngừng & chấm dứt',
    body: (
      <P>
        Chúng tôi có thể tạm ngừng hoặc chấm dứt quyền truy cập của bạn nếu bạn vi phạm Điều khoản này hoặc gây
        rủi ro cho hệ thống và người dùng khác. Bạn có thể ngừng sử dụng và yêu cầu xóa tài khoản bất cứ lúc nào.
      </P>
    ),
  },
  {
    id: 'changes',
    heading: 'Thay đổi điều khoản',
    body: (
      <P>
        Chúng tôi có thể cập nhật Điều khoản theo thời gian. Khi có thay đổi quan trọng, chúng tôi sẽ thông báo
        phù hợp. Việc bạn tiếp tục sử dụng Dịch vụ sau khi thay đổi có hiệu lực đồng nghĩa với việc chấp nhận
        điều khoản mới.
      </P>
    ),
  },
  {
    id: 'contact',
    heading: 'Liên hệ',
    body: (
      <P>
        Mọi thắc mắc về Điều khoản sử dụng, vui lòng liên hệ qua email{' '}
        <a href="mailto:support@thesiscore.vn" style={{ color: 'var(--tc-brand-1)', fontWeight: 600 }}>support@thesiscore.vn</a>{' '}
        hoặc trang Liên hệ.
      </P>
    ),
  },
];

export function TermsPage({ onNavigate }: TermsPageProps) {
  return (
    <LegalPage
      title="Điều khoản sử dụng"
      updatedAt="21/06/2026"
      intro="Điều khoản sử dụng này quy định các quyền và nghĩa vụ giữa bạn và ThesisCore khi sử dụng nền tảng. Vui lòng đọc kỹ trước khi sử dụng Dịch vụ."
      sections={SECTIONS}
      onNavigate={onNavigate}
    />
  );
}

export default TermsPage;
