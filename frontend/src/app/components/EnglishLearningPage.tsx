import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen, Volume2, Mic, CheckCircle, Star, TrendingUp,
  Brain, Target, Zap, Play, ChevronRight,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { englishAPI } from '@/services/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Badge } from '@/app/components/ui/badge';

interface EnglishLearningPageProps {
  onNavigate: (page: PageType) => void;
}

interface Vocabulary {
  word: string;
  phonetic: string;
  type: string;
  meaning: string;
  example: string;
  learned: boolean;
  level: 'basic' | 'intermediate' | 'advanced';
}

interface Phrase {
  phrase: string;
  usage: string;
  example: string;
  category: string;
}

const mockVocabulary: Vocabulary[] = [
  // ── General Trade ──────────────────────────────────────────────────────────
  { word: 'export', phonetic: '/ˈekspɔːt/', type: 'noun/verb', meaning: 'Xuất khẩu', example: 'Vietnam exports coffee to many countries.', learned: false, level: 'basic' },
  { word: 'import', phonetic: '/ˈɪmpɔːt/', type: 'noun/verb', meaning: 'Nhập khẩu', example: 'The company imports machinery from Japan.', learned: false, level: 'basic' },
  { word: 'importation', phonetic: '/ˌɪmpɔːrˈteɪʃn/', type: 'noun', meaning: 'Sự nhập khẩu', example: 'The importation of virgin resin is essential for Vietnam\'s plastic industry.', learned: false, level: 'intermediate' },
  { word: 'importer', phonetic: '/ɪmˈpɔːrtər/', type: 'noun', meaning: 'Nhà nhập khẩu', example: 'The importer must ensure accurate customs documentation.', learned: false, level: 'basic' },
  { word: 'exporter', phonetic: '/ɪkˈspɔːrtər/', type: 'noun', meaning: 'Nhà xuất khẩu', example: 'The exporter issued the certificate of origin.', learned: false, level: 'basic' },
  { word: 'supplier', phonetic: '/səˈplaɪər/', type: 'noun', meaning: 'Nhà cung cấp', example: 'The supplier delivers raw materials on time.', learned: false, level: 'basic' },
  { word: 'buyer', phonetic: '/ˈbaɪər/', type: 'noun', meaning: 'Người mua', example: 'The buyer placed a large order last week.', learned: false, level: 'basic' },
  { word: 'seller', phonetic: '/ˈselər/', type: 'noun', meaning: 'Người bán', example: 'The seller prepares the shipping documents.', learned: false, level: 'basic' },
  { word: 'goods', phonetic: '/ɡʊdz/', type: 'noun', meaning: 'Hàng hóa', example: 'The goods were shipped yesterday.', learned: false, level: 'basic' },
  { word: 'cargo', phonetic: '/ˈkɑːɡəʊ/', type: 'noun', meaning: 'Hàng hóa vận chuyển', example: 'The cargo arrived at the port on schedule.', learned: false, level: 'basic' },
  { word: 'shipment', phonetic: '/ˈʃɪpmənt/', type: 'noun', meaning: 'Lô hàng', example: 'The shipment will arrive next week.', learned: false, level: 'basic' },
  { word: 'order', phonetic: '/ˈɔːdər/', type: 'noun', meaning: 'Đơn hàng', example: 'The company received a large order from a new client.', learned: false, level: 'basic' },
  { word: 'carrier', phonetic: '/ˈkæriər/', type: 'noun', meaning: 'Hãng vận chuyển', example: 'The carrier transports goods by sea.', learned: false, level: 'basic' },
  { word: 'payment', phonetic: '/ˈpeɪmənt/', type: 'noun', meaning: 'Thanh toán', example: 'The buyer made the payment via bank transfer.', learned: false, level: 'basic' },
  { word: 'invoice', phonetic: '/ˈɪnvɔɪs/', type: 'noun', meaning: 'Hóa đơn', example: 'The exporter issued an invoice after shipment.', learned: false, level: 'basic' },
  { word: 'port', phonetic: '/pɔːt/', type: 'noun', meaning: 'Cảng', example: 'The port handles thousands of containers daily.', learned: false, level: 'basic' },
  { word: 'terminal', phonetic: '/ˈtɜːmɪnəl/', type: 'noun', meaning: 'Bến hàng', example: 'The terminal processes export cargo efficiently.', learned: false, level: 'basic' },
  { word: 'customs', phonetic: '/ˈkʌstəmz/', type: 'noun', meaning: 'Hải quan', example: 'The goods were inspected by customs upon arrival.', learned: false, level: 'basic' },
  { word: 'declaration', phonetic: '/ˌdekləˈreɪʃən/', type: 'noun', meaning: 'Tờ khai', example: 'The company submitted a customs declaration on time.', learned: false, level: 'basic' },
  { word: 'tariff', phonetic: '/ˈtærɪf/', type: 'noun', meaning: 'Thuế quan', example: 'Tariffs increase the price of imported goods.', learned: false, level: 'intermediate' },
  { word: 'procurement', phonetic: '/prəˈkjʊrmənt/', type: 'noun', meaning: 'Hoạt động thu mua', example: 'Strategic procurement helps firms manage supply risks.', learned: false, level: 'advanced' },
  { word: 'transaction', phonetic: '/trænˈzækʃn/', type: 'noun', meaning: 'Giao dịch', example: 'International transactions require accurate documentation.', learned: false, level: 'intermediate' },
  { word: 'international trade', phonetic: '/ˌɪntərˈnæʃnəl treɪd/', type: 'noun', meaning: 'Thương mại quốc tế', example: 'International trade enables firms to access global suppliers.', learned: false, level: 'intermediate' },
  { word: 'trade agreement', phonetic: '/treɪd əˈɡriːmənt/', type: 'noun', meaning: 'Hiệp định thương mại', example: 'Free trade agreements reduce import duties.', learned: false, level: 'intermediate' },
  { word: 'trade balance', phonetic: '/treɪd ˈbæləns/', type: 'noun', meaning: 'Cán cân thương mại', example: 'The country has a trade surplus this year.', learned: false, level: 'advanced' },
  { word: 'trade finance', phonetic: '/treɪd ˈfaɪnæns/', type: 'noun', meaning: 'Tài trợ thương mại', example: 'Trade finance helps companies manage cash flow.', learned: false, level: 'advanced' },
  { word: 'trade compliance', phonetic: '/treɪd kəmˈplaɪəns/', type: 'noun', meaning: 'Tuân thủ thương mại', example: 'Companies must follow trade compliance regulations strictly.', learned: false, level: 'advanced' },
  { word: 'trade operations', phonetic: '/treɪd ˌɒpəˈreɪʃənz/', type: 'noun', meaning: 'Hoạt động thương mại', example: 'Trade operations involve managing international transactions.', learned: false, level: 'advanced' },
  { word: 'non-tariff barrier', phonetic: '/nɒn ˈtærɪf ˈbæriə/', type: 'noun', meaning: 'Rào cản phi thuế quan', example: 'Non-tariff barriers restrict market access.', learned: false, level: 'advanced' },
  { word: 'commercial contract', phonetic: '/kəˈmɜːrʃl ˈkɑːntrækt/', type: 'noun', meaning: 'Hợp đồng thương mại', example: 'The commercial contract specifies delivery terms clearly.', learned: false, level: 'advanced' },
  { word: 'compliance', phonetic: '/kəmˈplaɪəns/', type: 'noun', meaning: 'Tuân thủ', example: 'Compliance with regulations is mandatory.', learned: false, level: 'intermediate' },
  { word: 'settlement', phonetic: '/ˈsetlmənt/', type: 'noun', meaning: 'Thanh toán', example: 'Payment settlement occurs after document verification.', learned: false, level: 'intermediate' },
  { word: 'uncertainty', phonetic: '/ʌnˈsɜːrtnti/', type: 'noun', meaning: 'Sự bất định', example: 'Global markets create high uncertainty for traders.', learned: false, level: 'intermediate' },

  // ── Shipping & Logistics ───────────────────────────────────────────────────
  { word: 'sea freight', phonetic: '/siː freɪt/', type: 'noun', meaning: 'Vận tải biển', example: 'Sea freight is cheaper but slower than air freight.', learned: false, level: 'basic' },
  { word: 'air freight', phonetic: '/eə freɪt/', type: 'noun', meaning: 'Vận tải hàng không', example: 'Air freight is faster but more expensive.', learned: false, level: 'basic' },
  { word: 'land transport', phonetic: '/lænd ˈtrænspɔːt/', type: 'noun', meaning: 'Vận tải đường bộ', example: 'Land transport delivers goods to inland areas.', learned: false, level: 'basic' },
  { word: 'bulk cargo', phonetic: '/bʌlk ˈkɑːɡəʊ/', type: 'noun', meaning: 'Hàng rời', example: 'Coal is commonly transported as bulk cargo.', learned: false, level: 'intermediate' },
  { word: 'container cargo', phonetic: '/kənˈteɪnər ˈkɑːɡəʊ/', type: 'noun', meaning: 'Hàng container', example: 'Container cargo dominates global trade volumes.', learned: false, level: 'intermediate' },
  { word: 'fragile goods', phonetic: '/ˈfrædʒaɪl ɡʊdz/', type: 'noun', meaning: 'Hàng dễ vỡ', example: 'Fragile goods require special protective packaging.', learned: false, level: 'basic' },
  { word: 'freight forwarder', phonetic: '/freɪt ˈfɔːwədər/', type: 'noun', meaning: 'Công ty giao nhận', example: 'The freight forwarder arranged all transportation details.', learned: false, level: 'intermediate' },
  { word: 'vessel', phonetic: '/ˈvesl/', type: 'noun', meaning: 'Tàu biển', example: 'The vessel arrived at Hai Phong port yesterday.', learned: false, level: 'intermediate' },
  { word: 'shipping line', phonetic: '/ˈʃɪpɪŋ laɪn/', type: 'noun', meaning: 'Hãng tàu', example: 'The shipping line announced a freight surcharge.', learned: false, level: 'intermediate' },
  { word: 'transit time', phonetic: '/ˈtrænzɪt taɪm/', type: 'noun', meaning: 'Thời gian vận chuyển', example: 'The transit time from Korea is about seven days.', learned: false, level: 'intermediate' },
  { word: 'sailing schedule', phonetic: '/ˈseɪlɪŋ ˈskedʒuːl/', type: 'noun', meaning: 'Lịch tàu chạy', example: 'Importers must monitor the sailing schedule carefully.', learned: false, level: 'intermediate' },
  { word: 'cargo handling', phonetic: '/ˈkɑːrɡoʊ ˈhændlɪŋ/', type: 'noun', meaning: 'Bốc xếp hàng', example: 'Improper cargo handling may damage the goods.', learned: false, level: 'intermediate' },
  { word: 'maritime transport', phonetic: '/ˈmærɪtaɪm ˈtrænspɔːrt/', type: 'noun', meaning: 'Vận tải hàng hải', example: 'Maritime transport dominates global trade flows.', learned: false, level: 'advanced' },
  { word: 'maritime logistics', phonetic: '/ˈmærɪtaɪm ləˈdʒɪstɪks/', type: 'noun', meaning: 'Logistics hàng hải', example: 'Maritime logistics requires coordination between many actors.', learned: false, level: 'advanced' },
  { word: 'maritime freight rate', phonetic: '/ˈmærɪtaɪm freɪt reɪt/', type: 'noun', meaning: 'Giá cước vận tải biển', example: 'Maritime freight rates fluctuated sharply during the pandemic.', learned: false, level: 'advanced' },
  { word: 'shipping instruction', phonetic: '/ˈʃɪpɪŋ ɪnˈstrʌkʃn/', type: 'noun', meaning: 'Hướng dẫn vận chuyển', example: 'The exporter sent shipping instructions to the carrier.', learned: false, level: 'advanced' },

  // ── Port & Container ───────────────────────────────────────────────────────
  { word: 'container', phonetic: '/kənˈteɪnər/', type: 'noun', meaning: 'Container', example: 'The container was sealed at the loading port.', learned: false, level: 'basic' },
  { word: 'port congestion', phonetic: '/pɔːrt kənˈdʒestʃən/', type: 'noun', meaning: 'Tắc nghẽn cảng', example: 'Port congestion delayed the shipment by three days.', learned: false, level: 'advanced' },
  { word: 'port authority', phonetic: '/pɔːrt ɔːˈθɔːrəti/', type: 'noun', meaning: 'Cơ quan quản lý cảng', example: 'The port authority regulates all port operations.', learned: false, level: 'intermediate' },
  { word: 'port infrastructure', phonetic: '/pɔːrt ˈɪnfrəstrʌktʃə/', type: 'noun', meaning: 'Hạ tầng cảng', example: 'Port infrastructure investment improves shipping efficiency.', learned: false, level: 'advanced' },
  { word: 'port productivity', phonetic: '/pɔːrt ˌprɒdʌkˈtɪvɪti/', type: 'noun', meaning: 'Năng suất cảng', example: 'Automation can significantly enhance port productivity.', learned: false, level: 'advanced' },
  { word: 'anchorage', phonetic: '/ˈæŋkərɪdʒ/', type: 'noun', meaning: 'Khu neo đậu tàu', example: 'The vessel waited at anchorage due to congestion.', learned: false, level: 'advanced' },
  { word: 'container terminal', phonetic: '/kənˈteɪnə ˈtɜːmɪnəl/', type: 'noun', meaning: 'Bến container', example: 'The container terminal handles millions of TEUs annually.', learned: false, level: 'intermediate' },
  { word: 'container throughput', phonetic: '/kənˈteɪnə ˈθruːpʊt/', type: 'noun', meaning: 'Lưu lượng container', example: 'Container throughput increased by 12% last year.', learned: false, level: 'advanced' },
  { word: 'berth allocation', phonetic: '/bɜːθ ˌæləˈkeɪʃən/', type: 'noun', meaning: 'Phân bổ cầu cảng', example: 'Berth allocation optimization reduces waiting time for vessels.', learned: false, level: 'advanced' },
  { word: 'vessel turnaround time', phonetic: '/ˈvesəl ˈtɜːnəraʊnd taɪm/', type: 'noun', meaning: 'Thời gian quay vòng tàu', example: 'Reducing vessel turnaround time improves port productivity.', learned: false, level: 'advanced' },
  { word: 'Full Container Load (FCL)', phonetic: '/fʊl kənˈteɪnər loʊd/', type: 'noun', meaning: 'Hàng nguyên container', example: 'The company imports resin via FCL shipments.', learned: false, level: 'advanced' },
  { word: 'Less than Container Load (LCL)', phonetic: '/les ðæn kənˈteɪnər loʊd/', type: 'noun', meaning: 'Hàng lẻ container', example: 'LCL shipments involve multiple shippers sharing one container.', learned: false, level: 'advanced' },
  { word: 'container seal', phonetic: '/kənˈteɪnər siːl/', type: 'noun', meaning: 'Niêm phong container', example: 'The container seal must remain intact during transit.', learned: false, level: 'intermediate' },
  { word: 'container stuffing', phonetic: '/ˈstʌfɪŋ/', type: 'noun', meaning: 'Đóng hàng vào container', example: 'Stuffing must be supervised carefully by the forwarder.', learned: false, level: 'advanced' },
  { word: 'container inspection', phonetic: '/ɪnˈspekʃən/', type: 'noun', meaning: 'Kiểm tra container', example: 'The forwarder conducted container inspection before loading.', learned: false, level: 'advanced' },
  { word: 'container shortage', phonetic: '/ˈʃɔːrtɪdʒ/', type: 'noun', meaning: 'Thiếu container', example: 'Container shortages commonly occur during peak seasons.', learned: false, level: 'advanced' },
  { word: 'reefer container', phonetic: '/ˈriːfər kənˈteɪnər/', type: 'noun', meaning: 'Container lạnh', example: 'A reefer container maintains temperature-sensitive cargo.', learned: false, level: 'advanced' },
  { word: 'demurrage', phonetic: '/dɪˈmɜːrɪdʒ/', type: 'noun', meaning: 'Phí lưu container tại cảng', example: 'Delays may lead to significant demurrage charges.', learned: false, level: 'advanced' },
  { word: 'detention', phonetic: '/dɪˈtenʃn/', type: 'noun', meaning: 'Phí giữ container ngoài cảng', example: 'The importer was charged detention fees for late return.', learned: false, level: 'advanced' },

  // ── Trade Documents ────────────────────────────────────────────────────────
  { word: 'Bill of Lading (B/L)', phonetic: '/bɪl əv ˈleɪdɪŋ/', type: 'noun', meaning: 'Vận đơn', example: 'The Bill of Lading confirms shipment ownership.', learned: false, level: 'intermediate' },
  { word: 'Packing List', phonetic: '/ˈpækɪŋ lɪst/', type: 'noun', meaning: 'Phiếu đóng gói', example: 'The packing list shows the exact quantity of goods.', learned: false, level: 'basic' },
  { word: 'Certificate of Origin (C/O)', phonetic: '/sərˈtɪfɪkət əv ˈɔːrɪdʒɪn/', type: 'noun', meaning: 'Chứng nhận xuất xứ', example: 'The C/O allows buyers to claim preferential tariffs.', learned: false, level: 'intermediate' },
  { word: 'Certificate of Analysis (COA)', phonetic: '/əˈnæləsɪs/', type: 'noun', meaning: 'Chứng nhận phân tích', example: 'The COA verifies resin quality before shipment.', learned: false, level: 'advanced' },
  { word: 'Material Safety Data Sheet (MSDS)', phonetic: '/ˈdeɪtə ʃiːt/', type: 'noun', meaning: 'Bảng dữ liệu an toàn hóa chất', example: 'MSDS is required for all chemical product imports.', learned: false, level: 'advanced' },
  { word: 'delivery order', phonetic: '/dɪˈlɪvəri ˈɔːrdər/', type: 'noun', meaning: 'Lệnh giao hàng', example: 'The importer needs a delivery order to pick up cargo.', learned: false, level: 'intermediate' },
  { word: 'insurance certificate', phonetic: '/ɪnˈʃʊərəns səˈtɪfɪkət/', type: 'noun', meaning: 'Chứng nhận bảo hiểm', example: 'The insurance certificate covers damage during transit.', learned: false, level: 'intermediate' },

  // ── Customs & Regulations ──────────────────────────────────────────────────
  { word: 'customs clearance', phonetic: '/ˈkʌstəmz ˈklɪərəns/', type: 'noun', meaning: 'Thông quan', example: 'Customs clearance was completed within one business day.', learned: false, level: 'intermediate' },
  { word: 'customs declaration', phonetic: '/ˈkʌstəmz ˌdekləˈreɪʃn/', type: 'noun', meaning: 'Tờ khai hải quan', example: 'The customs declaration must include the correct HS code.', learned: false, level: 'intermediate' },
  { word: 'customs broker', phonetic: '/ˈkʌstəmz ˈbrəʊkə/', type: 'noun', meaning: 'Môi giới hải quan / Đại lý hải quan', example: 'A customs broker handles all import documentation.', learned: false, level: 'intermediate' },
  { word: 'HS code', phonetic: '/eɪtʃ es koʊd/', type: 'noun', meaning: 'Mã HS', example: 'The HS code determines the applicable tariff rate.', learned: false, level: 'intermediate' },
  { word: 'import license', phonetic: '/ˈɪmpɔːrt ˈlaɪsns/', type: 'noun', meaning: 'Giấy phép nhập khẩu', example: 'Certain chemicals require a valid import license.', learned: false, level: 'intermediate' },
  { word: 'export license', phonetic: '/ˈekspɔːt ˈlaɪsəns/', type: 'noun', meaning: 'Giấy phép xuất khẩu', example: 'Some restricted goods require an export license.', learned: false, level: 'intermediate' },
  { word: 'import quota', phonetic: '/ˈɪmpɔːt ˈkwəʊtə/', type: 'noun', meaning: 'Hạn ngạch nhập khẩu', example: 'The government imposed an import quota on steel.', learned: false, level: 'intermediate' },
  { word: 'import duty', phonetic: '/ˈɪmpɔːt ˈdjuːti/', type: 'noun', meaning: 'Thuế nhập khẩu', example: 'The importer must pay the applicable import duty.', learned: false, level: 'basic' },
  { word: 'duty drawback', phonetic: '/ˈdjuːti ˈdrɔːbæk/', type: 'noun', meaning: 'Hoàn thuế nhập khẩu', example: 'Exporters may claim duty drawback on re-exported goods.', learned: false, level: 'advanced' },

  // ── Payment Methods ────────────────────────────────────────────────────────
  { word: 'letter of credit (L/C)', phonetic: '/ˈletə əv ˈkredɪt/', type: 'noun', meaning: 'Thư tín dụng', example: 'The buyer opened a letter of credit through the bank.', learned: false, level: 'intermediate' },
  { word: 'documentary collection', phonetic: '/ˌdɒkjʊˈmentəri kəˈlekʃən/', type: 'noun', meaning: 'Nhờ thu chứng từ', example: 'Documentary collection is a cheaper alternative to L/C.', learned: false, level: 'advanced' },
  { word: 'advance payment', phonetic: '/ədˈvɑːns ˈpeɪmənt/', type: 'noun', meaning: 'Thanh toán trước', example: 'The supplier requested 30% advance payment.', learned: false, level: 'intermediate' },
  { word: 'open account', phonetic: '/ˈəʊpən əˈkaʊnt/', type: 'noun', meaning: 'Thanh toán ghi sổ', example: 'Open account terms are common between trusted partners.', learned: false, level: 'advanced' },
  { word: 'bank transfer', phonetic: '/bæŋk ˈtrænsfɜːr/', type: 'noun', meaning: 'Chuyển khoản ngân hàng', example: 'Payment was made via bank transfer.', learned: false, level: 'basic' },
  { word: 'foreign exchange (FX)', phonetic: '/ˈfɒrɪn ɪksˈtʃeɪndʒ/', type: 'noun', meaning: 'Ngoại hối', example: 'Currency fluctuations directly affect foreign exchange rates.', learned: false, level: 'intermediate' },

  // ── Incoterms ──────────────────────────────────────────────────────────────
  { word: 'ex works (EXW)', phonetic: '/ˌeks ˈwɜːks/', type: 'noun', meaning: 'Giao tại xưởng', example: 'Under EXW, the buyer is responsible for all transportation costs.', learned: false, level: 'intermediate' },
  { word: 'free on board (FOB)', phonetic: '/friː ɒn bɔːd/', type: 'noun', meaning: 'Giao hàng lên tàu', example: 'The risk transfers to the buyer once goods are loaded on board.', learned: false, level: 'intermediate' },
  { word: 'cost and freight (CFR)', phonetic: '/kɒst ænd freɪt/', type: 'noun', meaning: 'Tiền hàng và cước phí', example: 'Under CFR, the seller pays freight but not insurance.', learned: false, level: 'intermediate' },
  { word: 'cost insurance and freight (CIF)', phonetic: '/kɒst ɪnˈʃʊərəns ænd freɪt/', type: 'noun', meaning: 'Giá CIF', example: 'CIF includes both insurance and freight costs.', learned: false, level: 'intermediate' },
  { word: 'delivered at place (DAP)', phonetic: '/dɪˈlɪvəd æt pleɪs/', type: 'noun', meaning: 'Giao tại địa điểm', example: 'The seller delivers goods ready for unloading under DAP.', learned: false, level: 'intermediate' },
  { word: 'delivered duty paid (DDP)', phonetic: '/dɪˈlɪvəd ˈdjuːti peɪd/', type: 'noun', meaning: 'Giao hàng đã nộp thuế', example: 'Under DDP, the seller bears all import duties.', learned: false, level: 'advanced' },
  { word: 'free carrier (FCA)', phonetic: '/friː ˈkæriə/', type: 'noun', meaning: 'Giao cho người chuyên chở', example: 'FCA allows delivery to a carrier at a specified place.', learned: false, level: 'advanced' },
  { word: 'carriage paid to (CPT)', phonetic: '/ˈkærɪdʒ peɪd tuː/', type: 'noun', meaning: 'Cước phí trả tới', example: 'The seller pays all transport costs under CPT.', learned: false, level: 'advanced' },
  { word: 'carriage and insurance paid to (CIP)', phonetic: '/ˈkærɪdʒ ænd ɪnˈʃʊərəns peɪd tuː/', type: 'noun', meaning: 'Cước phí và bảo hiểm trả tới', example: 'CIP requires the seller to provide cargo insurance.', learned: false, level: 'advanced' },
  { word: 'free alongside ship (FAS)', phonetic: '/friː əˈlɒŋsaɪd ʃɪp/', type: 'noun', meaning: 'Giao dọc mạn tàu', example: 'Under FAS, the seller delivers goods alongside the ship.', learned: false, level: 'advanced' },
  { word: 'delivered at place unloaded (DPU)', phonetic: '/dɪˈlɪvəd æt pleɪs ʌnˈləʊdɪd/', type: 'noun', meaning: 'Giao tại địa điểm đã dỡ hàng', example: 'DPU requires the seller to unload goods at the destination.', learned: false, level: 'advanced' },

  // ── Plastic Resin & Materials ──────────────────────────────────────────────
  { word: 'plastic resin', phonetic: '/ˈplæstɪk ˈrezɪn/', type: 'noun', meaning: 'Nhựa nguyên sinh', example: 'Plastic resin is the main raw material for plastic production.', learned: false, level: 'advanced' },
  { word: 'polymer', phonetic: '/ˈpɒlɪmər/', type: 'noun', meaning: 'Polymer', example: 'A polymer consists of long repeating molecular chains.', learned: false, level: 'intermediate' },
  { word: 'polyethylene (PE)', phonetic: '/ˌpɒliˈeθɪliːn/', type: 'noun', meaning: 'Nhựa PE', example: 'Polyethylene is widely used in packaging films.', learned: false, level: 'advanced' },
  { word: 'polypropylene (PP)', phonetic: '/ˌpɒliˈproʊpɪliːn/', type: 'noun', meaning: 'Nhựa PP', example: 'Polypropylene is resistant to many chemicals.', learned: false, level: 'advanced' },
  { word: 'polystyrene (PS)', phonetic: '/ˌpɒliˈstaɪriːn/', type: 'noun', meaning: 'Nhựa PS', example: 'Polystyrene is commonly used in disposable food containers.', learned: false, level: 'advanced' },
  { word: 'PVC', phonetic: '/ˌpiː viː ˈsiː/', type: 'noun', meaning: 'Nhựa PVC', example: 'PVC pipes are widely used in construction projects.', learned: false, level: 'intermediate' },
  { word: 'PET', phonetic: '/piː iː ˈtiː/', type: 'noun', meaning: 'Nhựa PET', example: 'PET bottles are recyclable and lightweight.', learned: false, level: 'intermediate' },
  { word: 'melt flow index (MFI)', phonetic: '/melt floʊ ˈɪndeks/', type: 'noun', meaning: 'Chỉ số chảy', example: 'MFI significantly affects processing performance.', learned: false, level: 'advanced' },
  { word: 'moisture content', phonetic: '/ˈmɔɪstʃər ˈkɑːntent/', type: 'noun', meaning: 'Độ ẩm', example: 'Excess moisture content damages resin quality.', learned: false, level: 'advanced' },
  { word: 'density', phonetic: '/ˈdensəti/', type: 'noun', meaning: 'Mật độ / Tỷ trọng', example: 'Resin density directly influences final product strength.', learned: false, level: 'intermediate' },

  // ── Risk Management ────────────────────────────────────────────────────────
  { word: 'risk management', phonetic: '/rɪsk ˈmænɪdʒmənt/', type: 'noun', meaning: 'Quản trị rủi ro', example: 'Risk management is crucial in international trade.', learned: false, level: 'advanced' },
  { word: 'risk assessment', phonetic: '/rɪsk əˈsesmənt/', type: 'noun', meaning: 'Đánh giá rủi ro', example: 'The company conducted a thorough risk assessment.', learned: false, level: 'advanced' },
  { word: 'supply disruption', phonetic: '/ˈsʌplaɪ dɪsˈrʌpʃn/', type: 'noun', meaning: 'Gián đoạn nguồn cung', example: 'Supply disruption can completely halt production.', learned: false, level: 'advanced' },
  { word: 'volatility', phonetic: '/ˌvɒləˈtɪləti/', type: 'noun', meaning: 'Biến động', example: 'Price volatility greatly affects procurement planning.', learned: false, level: 'advanced' },
  { word: 'hedging', phonetic: '/ˈhedʒɪŋ/', type: 'noun', meaning: 'Phòng ngừa rủi ro tài chính', example: 'Firms use hedging strategies to manage currency risk.', learned: false, level: 'advanced' },
  { word: 'contingency plan', phonetic: '/kənˈtɪndʒənsi plæn/', type: 'noun', meaning: 'Kế hoạch dự phòng', example: 'A contingency plan helps reduce operational risk.', learned: false, level: 'advanced' },
  { word: 'mitigation', phonetic: '/ˌmɪtɪˈɡeɪʃn/', type: 'noun', meaning: 'Giảm thiểu rủi ro', example: 'Risk mitigation strategies are essential for global trade.', learned: false, level: 'advanced' },
  { word: 'exposure', phonetic: '/ɪkˈspoʊʒər/', type: 'noun', meaning: 'Mức độ phơi nhiễm rủi ro', example: 'Currency exposure increases overall financial risk.', learned: false, level: 'advanced' },
];

const mockPhrases: Phrase[] = [
  {
    phrase: 'As shown in Figure X...',
    usage: 'Giới thiệu biểu đồ, hình ảnh',
    example: 'As shown in Figure 3, the accuracy increased significantly after epoch 10.',
    category: 'Trình bày số liệu',
  },
  {
    phrase: 'The main objective of this project is to...',
    usage: 'Nêu mục tiêu đề tài',
    example: 'The main objective of this project is to improve the efficiency of library management.',
    category: 'Giới thiệu',
  },
  {
    phrase: 'Compared to existing solutions...',
    usage: 'So sánh với giải pháp khác',
    example: 'Compared to existing solutions, our approach reduces processing time by 30%.',
    category: 'So sánh',
  },
  {
    phrase: 'Our findings suggest that...',
    usage: 'Trình bày kết quả nghiên cứu',
    example: 'Our findings suggest that the proposed method outperforms the baseline by 15%.',
    category: 'Kết quả',
  },
  {
    phrase: 'That\'s an excellent question...',
    usage: 'Mở đầu khi trả lời hội đồng',
    example: 'That\'s an excellent question. To address this, we conducted several experiments...',
    category: 'Q&A',
  },
];

const situationPhrases = [
  {
    title: 'Giới thiệu đề tài',
    icon: '🎯',
    phrases: [
      'Today, I will present my thesis on...',
      'The purpose of this project is to...',
      'My research focuses on the development of...',
      'This study addresses the problem of...',
    ],
  },
  {
    title: 'Trình bày kết quả',
    icon: '📊',
    phrases: [
      'The results demonstrate that...',
      'As we can observe from the graph...',
      'The data indicates a significant improvement...',
      'This chart illustrates the comparison between...',
    ],
  },
  {
    title: 'Trả lời phản biện',
    icon: '💬',
    phrases: [
      'Thank you for the insightful question...',
      'Based on our experimental results...',
      'To clarify, the approach we adopted...',
      'Your concern is valid. We addressed this by...',
    ],
  },
  {
    title: 'Kết luận',
    icon: '✅',
    phrases: [
      'In conclusion, this project has...',
      'To summarize the key contributions...',
      'The limitations of this work include...',
      'Future work could explore...',
    ],
  },
];

const levelColors = { basic: 'bg-green-100 text-green-700', intermediate: 'bg-blue-100 text-blue-700', advanced: 'bg-purple-100 text-purple-700' };
const levelLabels = { basic: 'Cơ bản', intermediate: 'Trung cấp', advanced: 'Nâng cao' };

export function EnglishLearningPage({ onNavigate }: EnglishLearningPageProps) {
  const { user } = useAuth();
  const [vocabulary, setVocabulary] = useState<Vocabulary[]>([]);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [learnedWords, setLearnedWords] = useState<Set<string>>(new Set());
  const [activeFlashcard, setActiveFlashcard] = useState<string | null>(null);
  const [playingWord, setPlayingWord] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'learned' | 'unlearned'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [vocabData, phraseData, progressData] = await Promise.all([
          englishAPI.getVocabulary(),
          englishAPI.getPhrases(),
          englishAPI.getProgress().catch(() => ({ learnedWords: [] })),
        ]);
        setVocabulary(vocabData);
        setPhrases(phraseData);
        setLearnedWords(new Set(progressData.learnedWords || []));
      } catch { /* ignore */ }
      setLoading(false);
    };
    load();
  }, []);

  const toggleLearned = async (word: string) => {
    setLearnedWords((prev) => {
      const next = new Set(prev);
      if (next.has(word)) next.delete(word);
      else next.add(word);
      return next;
    });
    try { await englishAPI.learnWord(word); } catch { /* ignore */ }
  };

  const playAudio = (word: string) => {
    setPlayingWord(word);
    setTimeout(() => setPlayingWord(null), 1000);
  };

  const filtered = vocabulary.filter((v) => {
    if (filter === 'learned') return learnedWords.has(v.word);
    if (filter === 'unlearned') return !learnedWords.has(v.word);
    return true;
  });

  const learnedCount = learnedWords.size;
  const pct = vocabulary.length > 0 ? Math.round((learnedCount / vocabulary.length) * 100) : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-1">Tiếng Anh học thuật</h1>
        <p className="text-gray-500">
          Học từ vựng và mẫu câu theo đề tài:{' '}
          <span className="font-semibold text-blue-600">{user?.projectTitle || 'Chưa cập nhật'}</span>
        </p>
      </div>

      {/* Stats cards */}
      <div className="grid sm:grid-cols-3 gap-4 mb-8">
        <motion.div whileHover={{ y: -3 }} className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <BookOpen className="w-6 h-6 text-blue-600" />
            <span className="text-2xl font-bold text-gray-800">{learnedCount}<span className="text-base text-gray-400">/{vocabulary.length}</span></span>
          </div>
          <p className="text-sm text-gray-500 mb-2">Từ đã học</p>
          <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full"
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.8 }}
            />
          </div>
          <p className="text-xs text-blue-600 font-medium mt-1">{pct}% hoàn thành</p>
        </motion.div>

        <motion.div whileHover={{ y: -3 }} className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <Star className="w-6 h-6 text-purple-600" />
            <span className="text-2xl font-bold text-gray-800">{phrases.length}</span>
          </div>
          <p className="text-sm text-gray-500 mb-2">Mẫu câu học thuật</p>
          <p className="text-xs text-purple-600 font-medium">Dùng được ngay trong bảo vệ</p>
        </motion.div>

        <motion.div whileHover={{ y: -3 }} className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <TrendingUp className="w-6 h-6 text-green-600" />
            <span className="text-2xl font-bold text-gray-800 capitalize">
            {user?.englishLevel === 'basic' ? 'Cơ bản' : user?.englishLevel === 'intermediate' ? 'Trung cấp' : 'Nâng cao'}
            </span>
          </div>
          <p className="text-sm text-gray-500 mb-2">Trình độ hiện tại</p>
          <p className="text-xs text-green-600 font-medium">Cập nhật trong hồ sơ</p>
        </motion.div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="vocabulary" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 h-11">
          <TabsTrigger value="vocabulary" className="text-sm">📚 Từ vựng</TabsTrigger>
          <TabsTrigger value="phrases" className="text-sm">💬 Mẫu câu</TabsTrigger>
          <TabsTrigger value="practice" className="text-sm">🎤 Luyện nói</TabsTrigger>
        </TabsList>

        {/* ── VOCABULARY ────────────────────────────────────────────── */}
        <TabsContent value="vocabulary" className="space-y-5">
          {/* Filter bar */}
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500">Lọc:</span>
            {(['all', 'learned', 'unlearned'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`text-xs px-3 py-1.5 rounded-full border transition-all ${
                  filter === f
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }`}
              >
                {f === 'all' ? 'Tất cả' : f === 'learned' ? '✓ Đã học' : '○ Chưa học'}
              </button>
            ))}
            <span className="ml-auto text-xs text-gray-400">{filtered.length} từ</span>
          </div>

          <div className="grid gap-3">
            <AnimatePresence>
              {filtered.map((vocab, i) => (
                <motion.div
                  key={vocab.word}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: i * 0.04 }}
                  className={`bg-white rounded-xl border-2 transition-all p-5 ${
                    learnedWords.has(vocab.word)
                      ? 'border-green-200'
                      : activeFlashcard === vocab.word
                      ? 'border-blue-400 shadow-md'
                      : 'border-gray-100 hover:border-blue-200'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center flex-wrap gap-2 mb-2">
                        <h3 className="text-xl font-bold text-gray-800">{vocab.word}</h3>
                        <span className="text-sm text-gray-400 italic">{vocab.phonetic}</span>
                        <Badge variant="secondary" className="text-xs">{vocab.type}</Badge>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${levelColors[vocab.level]}`}>
                          {levelLabels[vocab.level]}
                        </span>
                      </div>
                      <p className="text-gray-700 mb-2 font-medium">{vocab.meaning}</p>
                      <div
                        className={`text-sm text-gray-500 italic bg-gray-50 px-3 py-2 rounded-lg border-l-2 border-blue-300 cursor-pointer transition-all ${
                          activeFlashcard === vocab.word ? '' : 'hover:bg-blue-50/50'
                        }`}
                        onClick={() => setActiveFlashcard(activeFlashcard === vocab.word ? null : vocab.word)}
                      >
                        <span className="font-medium not-italic text-xs text-gray-400 block mb-0.5">Ví dụ:</span>
                        {vocab.example}
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-2 ml-4">
                      <motion.button
                        onClick={() => playAudio(vocab.word)}
                        className={`p-2 rounded-lg transition-colors ${playingWord === vocab.word ? 'bg-blue-100 text-blue-600' : 'bg-gray-50 text-gray-500 hover:bg-blue-50 hover:text-blue-600'}`}
                        whileTap={{ scale: 0.9 }}
                      >
                        <motion.div
                          animate={playingWord === vocab.word ? { scale: [1, 1.2, 1] } : {}}
                          transition={{ duration: 0.5 }}
                        >
                          <Volume2 className="w-5 h-5" />
                        </motion.div>
                      </motion.button>
                      <motion.button
                        onClick={() => toggleLearned(vocab.word)}
                        className={`p-2 rounded-lg transition-colors ${
                          learnedWords.has(vocab.word)
                            ? 'bg-green-100 text-green-600'
                            : 'bg-gray-50 text-gray-400 hover:bg-gray-100'
                        }`}
                        whileTap={{ scale: 0.85 }}
                      >
                        <CheckCircle className="w-5 h-5" />
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </TabsContent>

        {/* ── PHRASES ──────────────────────────────────────────────── */}
        <TabsContent value="phrases" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Mẫu câu học thuật khi bảo vệ</CardTitle>
              <CardDescription>Những cấu trúc câu thường dùng trong bài thuyết trình học thuật</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
              {phrases.map((phrase, i) => (
                  <motion.div
                    key={i}
                    className="p-4 bg-gradient-to-r from-blue-50/80 to-indigo-50/50 rounded-xl border border-blue-100 group hover:shadow-sm transition-all"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.07 }}
                    whileHover={{ x: 3 }}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h3 className="text-base font-bold text-gray-800 mb-0.5">"{phrase.phrase}"</h3>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-500">Dùng khi:</span>
                          <span className="text-xs font-medium text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">{phrase.usage}</span>
                          <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{phrase.category}</span>
                        </div>
                      </div>
                      <button
                        className="p-2 bg-white rounded-lg shadow-sm hover:shadow-md transition-all text-blue-600 opacity-0 group-hover:opacity-100"
                        onClick={() => {}}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-sm text-gray-600 italic bg-white/80 px-3 py-2 rounded-lg">
                      <span className="text-xs text-gray-400 not-italic font-medium block mb-0.5">Ví dụ:</span>
                      {phrase.example}
                    </p>
                  </motion.div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Situation phrase cards */}
          <div>
            <h3 className="text-lg font-bold text-gray-800 mb-4">Theo tình huống cụ thể</h3>
            <div className="grid md:grid-cols-2 gap-4">
              {situationPhrases.map((sit, i) => (
                <motion.div
                  key={sit.title}
                  className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  whileHover={{ y: -3 }}
                >
                  <div className="px-5 pt-5 pb-3 border-b border-gray-50">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{sit.icon}</span>
                      <h4 className="font-bold text-gray-800">{sit.title}</h4>
                    </div>
                  </div>
                  <div className="p-5 space-y-2.5">
                    {sit.phrases.map((p, j) => (
                      <div key={j} className="flex items-center gap-2 group cursor-pointer">
                        <button className="p-1 bg-gray-50 rounded-md hover:bg-blue-50 transition-colors group-hover:text-blue-600 text-gray-400">
                          <Volume2 size={13} />
                        </button>
                        <span className="text-sm text-gray-700 group-hover:text-blue-700 transition-colors italic">"{p}"</span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* ── PRACTICE ─────────────────────────────────────────────── */}
        <TabsContent value="practice" className="space-y-6">
          {/* Hero CTA */}
          <div className="relative overflow-hidden bg-gradient-to-br from-blue-600 to-purple-700 rounded-2xl p-8 text-center">
            <div className="absolute inset-0 opacity-10">
              {[40, 80, 120, 160].map((size) => (
                <div key={size} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white" style={{ width: size, height: size }} />
              ))}
            </div>
            <div className="relative">
              <motion.div
                className="w-20 h-20 bg-white/20 rounded-full mx-auto mb-4 flex items-center justify-center"
                animate={{ scale: [1, 1.05, 1] }}
                transition={{ duration: 3, repeat: Infinity }}
              >
                <Mic className="w-10 h-10 text-white" />
              </motion.div>
              <h3 className="text-2xl font-bold text-white mb-2">Luyện nói với AI Giám khảo</h3>
              <p className="text-blue-100 mb-6 max-w-md mx-auto">
                AI sẽ lắng nghe, đánh giá phát âm, ngữ pháp và đưa ra nhận xét chi tiết về bài thuyết trình của bạn.
              </p>
              <motion.button
                className="inline-flex items-center gap-2 px-7 py-3.5 bg-white text-blue-700 font-bold rounded-xl shadow-lg"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
              >
                <Play className="w-5 h-5" />
                Bắt đầu luyện nói
              </motion.button>
            </div>
          </div>

          {/* Practice topics */}
          <div>
            <h3 className="text-lg font-bold text-gray-800 mb-4">Chủ đề luyện tập</h3>
            <div className="grid md:grid-cols-2 gap-4">
              {[
                { title: 'Giới thiệu đề tài', duration: '3 phút', level: 'Cơ bản', icon: <Brain size={20} />, color: 'from-blue-500 to-blue-600', locked: false },
                { title: 'Giải thích kiến trúc hệ thống', duration: '5 phút', level: 'Trung cấp', icon: <Target size={20} />, color: 'from-purple-500 to-purple-600', locked: false },
                { title: 'Trình bày kết quả thực nghiệm', duration: '4 phút', level: 'Trung cấp', icon: <TrendingUp size={20} />, color: 'from-indigo-500 to-indigo-600', locked: false },
                { title: 'Trả lời phản biện bằng tiếng Anh', duration: '10 phút', level: 'Nâng cao', icon: <Zap size={20} />, color: 'from-violet-500 to-purple-600', locked: false },
              ].map((topic, i) => (
                <motion.button
                  key={topic.title}
                  className="text-left bg-white p-5 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all group"
                  whileHover={{ y: -3, scale: 1.01 }}
                  whileTap={{ scale: 0.97 }}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className={`w-11 h-11 bg-gradient-to-br ${topic.color} text-white rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform`}>
                      {topic.icon}
                    </div>
                    <ChevronRight size={18} className="text-gray-300 group-hover:text-blue-500 group-hover:translate-x-1 transition-all" />
                  </div>
                  <h4 className="font-bold text-gray-800 mb-1.5">{topic.title}</h4>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-500 bg-gray-50 px-2 py-1 rounded-full">⏱ {topic.duration}</span>
                    <span className="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded-full">{topic.level}</span>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>

          {/* Tips */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Star className="w-5 h-5 text-yellow-500" />
                Mẹo thuyết trình bằng tiếng Anh
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-3 gap-4">
                {[
                  { emoji: '🗣️', title: 'Nói chậm & rõ', desc: 'Không cần nói nhanh. Tốc độ 120-140 từ/phút là lý tưởng cho thuyết trình học thuật.' },
                  { emoji: '⭐', title: 'Nhấn từ khóa', desc: 'Nhấn mạnh các từ kỹ thuật, tên công nghệ và số liệu quan trọng khi trình bày.' },
                  { emoji: '⏸️', title: 'Dừng đúng lúc', desc: 'Dừng 1-2 giây giữa các ý chính giúp hội đồng dễ theo dõi và đặt câu hỏi.' },
                ].map((tip, i) => (
                  <motion.div
                    key={tip.title}
                    className="p-4 bg-gradient-to-br from-blue-50 to-white rounded-xl border border-blue-100"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 + i * 0.1 }}
                  >
                    <div className="text-3xl mb-2">{tip.emoji}</div>
                    <h4 className="font-bold text-gray-800 mb-1 text-sm">{tip.title}</h4>
                    <p className="text-xs text-gray-500 leading-relaxed">{tip.desc}</p>
                  </motion.div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <div className="flex justify-between mt-8">
        <Button variant="outline" onClick={() => onNavigate('qa')}>← Luyện Q&A</Button>
        <Button variant="outline" onClick={() => onNavigate('dashboard')}>Về Dashboard</Button>
      </div>
    </div>
  );
}