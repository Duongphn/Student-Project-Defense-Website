import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

// Chặn lỗi render ở tầng nội dung trang: thay vì màn hình trắng, hiện thông báo
// thân thiện và nút tải lại. Header/nav phía ngoài vẫn sống.
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary đã bắt lỗi render:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 px-4 text-center">
          <div className="w-14 h-14 rounded-full bg-red-50 text-red-600 flex items-center justify-center text-2xl font-bold">
            !
          </div>
          <h2 className="text-xl font-bold text-gray-900">Đã xảy ra lỗi</h2>
          <p className="text-gray-500 max-w-md">
            Trang gặp sự cố ngoài ý muốn. Bạn vui lòng tải lại trang để tiếp tục.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold shadow hover:opacity-90 transition-opacity"
          >
            Tải lại trang
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
